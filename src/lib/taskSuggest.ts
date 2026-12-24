import { DateTime } from "luxon";
import { atMinutes } from "@/lib/time";
import type { CalendarEvent, Priority, Task } from "@/data/types";

/**
 * Suggestions while a new task is typed, drawn from the tasks already in NEXUS.
 *
 * Tasks with the same name (ignoring case, punctuation and numbers) form a "family": "Week 3 report"
 * and "Week 4 report" are one family. For each family the suggestion carries what the history says:
 * the category and priority used most, how long it really took, the time of day it is usually done,
 * the checklist used last time, and, for numbered series, the next number.
 */

export interface TaskSuggestion {
  /** The title to use: the latest title, or the next one in a numbered series. */
  title: string;
  /** The family's latest title, when `title` is the next in a series. */
  previous: string | null;
  categoryId: string;
  priority: Priority;
  /** How long it really took (median of past runs), else the estimate used before. */
  estimateMin: number | null;
  /** True when `estimateMin` comes from time actually spent. */
  measured: boolean;
  /** Minutes after midnight (home zone) at which it is usually started, when seen at least twice. */
  usualStart: number | null;
  /** Checklist of the latest run (titles only). */
  subtasks: string[];
  /** How many times it was added before. */
  count: number;
  lastAt: number;
  /** Still open: suggesting it again would be a duplicate. */
  open: boolean;
  /** Why it is offered when nothing is typed ("Often on Saturdays", "Recent"). */
  reason: string | null;
}

const words = (s: string): string[] => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]+/g) ?? [];

/** The family a title belongs to: its words, with numbers set aside. */
export function familyKey(title: string): string {
  return words(title).filter((w) => !/^\d+$/.test(w)).join(" ");
}

const mostCommon = <T,>(xs: T[]): T => {
  const n = new Map<T, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0][0];
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** "Week 3 report", "Week 4 report" → "Week 5 report": the last number, one higher, when the series counts up. */
export function nextInSeries(titles: string[]): string | null {
  const latest = titles[titles.length - 1];
  const pick = (t: string) => {
    const all = [...t.matchAll(/\d+/g)];
    const last = all[all.length - 1];
    return last ? { n: Number(last[0]), at: last.index!, len: last[0].length } : null;
  };
  const cur = pick(latest);
  if (!cur || cur.len > 3) return null; // years, ids and amounts are not counters
  const nums = titles.map(pick).filter((x): x is NonNullable<typeof x> => !!x).map((x) => x.n);
  const max = Math.max(...nums);
  // a series counts up: more than one number seen, or a single "Part 1" / "Day 1" style start
  if (new Set(nums).size < 2 && !(nums.length === 1 && cur.n === 1)) return null;
  return latest.slice(0, cur.at) + String(max + 1) + latest.slice(cur.at + cur.len);
}

/** Minutes really spent on a task: tracked time, else time clocked on its blocks, else its blocks' length once done. */
function actualMinutes(t: Task, blocks: CalendarEvent[]): number | null {
  if (t.spentMs >= 60_000) return t.spentMs / 60_000;
  const worked = blocks.reduce((a, e) => a + (e.sched?.workedMs ?? 0), 0);
  if (worked >= 60_000) return worked / 60_000;
  if (t.status === "done" && blocks.length) return blocks.reduce((a, e) => a + (e.endAt - e.startAt), 0) / 60_000;
  return null;
}

const round5 = (m: number) => Math.max(5, Math.round(m / 5) * 5);

interface Family {
  key: string;
  tasks: Task[];
}

function families(tasks: Task[]): Family[] {
  const by = new Map<string, Task[]>();
  for (const t of tasks) {
    if (t.deletedAt) continue;
    const k = familyKey(t.title);
    if (!k) continue;
    const l = by.get(k);
    if (l) l.push(t);
    else by.set(k, [t]);
  }
  return [...by.entries()].map(([key, l]) => ({ key, tasks: l.sort((a, b) => a.createdAt - b.createdAt) }));
}

function describe(f: Family, blocksOf: Map<string, CalendarEvent[]>, zone: string): TaskSuggestion {
  const l = f.tasks;
  const latest = l[l.length - 1];
  const recent = l.slice(-5);
  const spent = l.map((t) => actualMinutes(t, blocksOf.get(t.id) ?? [])).filter((m): m is number => m != null).slice(-5);
  const estimates = recent.map((t) => t.estimateMin).filter((m): m is number => m != null && m > 0);
  const starts = l
    .map((t) => (blocksOf.get(t.id) ?? []).map((e) => e.startAt).sort((a, b) => a - b)[0])
    .filter((x): x is number => x != null)
    .map((ms) => {
      const d = DateTime.fromMillis(ms, { zone });
      return d.hour * 60 + d.minute;
    });
  const next = l.length >= 1 ? nextInSeries(l.map((t) => t.title)) : null;
  const withList = [...l].reverse().find((t) => t.subtasks.length > 0);
  const open = !next && l.some((t) => t.status !== "done" && !t.archivedAt);
  return {
    title: next ?? latest.title,
    previous: next ? latest.title : null,
    categoryId: mostCommon(recent.map((t) => t.categoryId)),
    priority: mostCommon(recent.map((t) => t.priority)),
    estimateMin: spent.length ? round5(median(spent)) : estimates.length ? round5(median(estimates)) : null,
    measured: spent.length > 0,
    // the usual time only when it is steady: two runs or more, within two hours of each other
    usualStart: starts.length >= 2 && Math.max(...starts) - Math.min(...starts) <= 120 ? Math.round(median(starts) / 5) * 5 : null,
    subtasks: withList ? withList.subtasks.map((s) => s.title) : [],
    count: l.length,
    lastAt: latest.createdAt,
    open,
    reason: null,
  };
}

/** Does every typed word start a word of the title (the last one may still be half typed)? */
function matches(typed: string[], key: string, title: string): number {
  const have = words(title);
  if (!typed.every((w) => have.some((h) => h.startsWith(w)))) return 0;
  // starting the same way counts most, then whole words
  const startsSame = key.startsWith(typed.filter((w) => !/^\d+$/.test(w)).join(" ")) ? 2 : 0;
  const whole = typed.filter((w) => have.includes(w)).length;
  return 1 + startsSame + whole;
}

export interface SuggestOptions {
  zone: string;
  now: number;
  limit?: number;
}

/**
 * Up to `limit` suggestions for what has been typed so far. With nothing typed: tasks done often,
 * those usually done on this day of the week first, then recent ones.
 */
export function suggestTasks(typed: string, tasks: Task[], events: CalendarEvent[], { zone, now, limit = 5 }: SuggestOptions): TaskSuggestion[] {
  const blocksOf = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    if (e.deletedAt || !e.taskId || e.recurrence) continue;
    const l = blocksOf.get(e.taskId);
    if (l) l.push(e);
    else blocksOf.set(e.taskId, [e]);
  }
  const fams = families(tasks);
  const q = words(typed);
  const DAY = 86_400_000;

  if (q.length) {
    const scored = fams
      .map((f) => ({ f, m: matches(q, f.key, f.tasks[f.tasks.length - 1].title) }))
      .filter((x) => x.m > 0)
      .map((x) => ({ s: describe(x.f, blocksOf, zone), m: x.m }))
      // the very title already typed in full is not worth suggesting, unless the history adds to it
      .filter(({ s }) => s.title.toLowerCase() !== typed.trim().toLowerCase() || s.count > 1 || s.estimateMin != null || s.subtasks.length > 0)
      .map(({ s, m }) => ({ s, score: m * 10 + Math.min(s.count, 10) * 2 + Math.max(0, 10 - (now - s.lastAt) / (3 * DAY)) - (s.open ? 6 : 0) }));
    return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.s);
  }

  // Nothing typed yet: what is done again and again, and what is usually done on this weekday.
  const today = DateTime.fromMillis(now, { zone }).weekday;
  const scored = fams
    .filter((f) => f.tasks.length >= 2 || now - f.tasks[f.tasks.length - 1].createdAt < 7 * DAY)
    .map((f) => {
      const s = describe(f, blocksOf, zone);
      const sameDay = f.tasks.filter((t) => DateTime.fromMillis(t.createdAt, { zone }).weekday === today).length;
      const name = DateTime.fromMillis(now, { zone }).toFormat("cccc");
      s.reason = sameDay >= 2 ? `Often on ${name}s` : s.previous ? "Next in the series" : f.tasks.length >= 3 ? `Done ${f.tasks.length} times` : "Recent";
      return { s, score: sameDay * 6 + Math.min(f.tasks.length, 10) * 2 + (s.previous ? 8 : 0) + Math.max(0, 10 - (now - s.lastAt) / DAY) - (s.open ? 30 : 0) };
    })
    .filter((x) => !x.s.open);
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.s);
}

/** "2:30 PM" / "14:30" for minutes after midnight. */
export function clockOf(min: number, hour12: boolean): string {
  const h = Math.floor(min / 60);
  const m = String(min % 60).padStart(2, "0");
  if (!hour12) return `${String(h).padStart(2, "0")}:${m}`;
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}

/** The next moment at the usual start time: later today if it is still ahead, else tomorrow. */
export function nextAtUsual(min: number, now: number, zone: string): number {
  const base = atMinutes(DateTime.fromMillis(now, { zone }), min);
  return (base.toMillis() > now ? base : base.plus({ days: 1 })).toMillis();
}
