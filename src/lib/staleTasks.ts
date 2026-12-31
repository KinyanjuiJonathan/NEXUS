import { DateTime } from "luxon";
import type { CalendarEvent, Task } from "@/data/types";
import { expandEvents } from "./schedule";

/**
 * Tasks that keep being put off, or that have waited too long, leave the lists for the Archive
 * by themselves (1.1.63). Nothing is deleted: the Archive keeps them, with the reason, and
 * bringing one back starts its count afresh.
 */
export interface ArchiveRules {
  enabled: boolean;
  /** Archive after this many postponements to a later day, counted only when its turn had come. */
  postponed: number;
  /** Archive this many days after the due date. */
  overdueDays: number;
  /** Archive after this many untouched days, for a task with no due date and no work on it. */
  idleDays: number;
}
export const DEFAULT_ARCHIVE_RULES: ArchiveRules = { enabled: true, postponed: 2, overdueDays: 14, idleDays: 30 };

export function normalizeArchiveRules(raw: Partial<ArchiveRules> | undefined): ArchiveRules {
  const n = (v: unknown, d: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(1, Math.round(v))) : d);
  const d = DEFAULT_ARCHIVE_RULES;
  return { enabled: raw?.enabled !== false, postponed: n(raw?.postponed, d.postponed, 20), overdueDays: n(raw?.overdueDays, d.overdueDays, 365), idleDays: n(raw?.idleDays, d.idleDays, 365) };
}

/** What NEXUS remembers about one task's delays. */
export interface TaskDelay {
  /** The days (ISO, home zone) on which it was put off to a later day; one a day at most. */
  days: string[];
  /** The user brought it back or chose to keep it: its age counts from here. */
  keptAt?: number;
  /** Why it was archived. */
  reason?: string;
}
export type TaskDelays = Record<string, TaskDelay>;

const DAY = 86_400_000;
const dayOf = (ms: number, zone: string) => DateTime.fromMillis(ms, { zone }).toISODate()!;

/**
 * The delay after something planned for `from` was given the time `to`. Putting off means: its day
 * was today or earlier, and it now has a later day. Work planned for a coming day that shifts along
 * is not a postponement, nor is starting it now. Moving it back the same day takes it back.
 */
export function noteMove(cur: TaskDelay | undefined, from: number, to: number, now: number, zone: string): TaskDelay | null {
  const [a, b, today] = [dayOf(from, zone), dayOf(to, zone), dayOf(now, zone)];
  const days = cur?.days ?? [];
  if (b > a && a <= today && to > now + 5 * 60_000) return days.includes(today) ? null : { ...cur, days: [...days, today].slice(-20) };
  if (b < a && b <= today && days.includes(today)) return { ...cur, days: days.filter((d) => d !== today) };
  return null;
}

/**
 * Whether the task's turn has come, so that moving it to a later day counts as putting it off (1.1.75).
 * Its time has begun or run out, or the user moves it (`chosen`) while it is the next thing up. A task further
 * down that is pushed back because something before it ran late never had its turn: that is not its fault.
 */
export function hadItsTurn(taskId: string, from: number, o: { chosen: boolean; tasks: Task[]; events: CalendarEvent[]; now: number }): boolean {
  if (from <= o.now) return true;
  if (!o.chosen) return false;
  const closed = new Set(o.tasks.filter((t) => t.status === "done" || t.deletedAt || t.archivedAt).map((t) => t.id));
  return !expandEvents(o.events, o.now, from).some((x) => x.start > o.now && x.start < from && x.event.taskId !== taskId && !x.event.sched?.record && !(x.event.taskId && closed.has(x.event.taskId)));
}

/** Whether putting this task off to a later day now would reach the limit and send it to the Archive. */
export function willArchive(delay: TaskDelay | undefined, rules: ArchiveRules, now: number, zone: string): boolean {
  const days = delay?.days ?? [];
  return rules.enabled && days.length + (days.includes(dayOf(now, zone)) ? 0 : 1) >= rules.postponed;
}

/** Why a task should be archived now, or null to leave it. */
export function staleReason(t: Task, blocks: CalendarEvent[], delay: TaskDelay | undefined, rules: ArchiveRules, now: number, activeTaskId: string | null): string | null {
  if (!rules.enabled || t.deletedAt || t.archivedAt || t.status === "done" || t.recurrence || t.id === activeTaskId) return null;
  const live = blocks.filter((e) => e.taskId === t.id && !e.deletedAt);
  // important work is the user's to decide about, and so is something under way
  if (live.some((e) => e.important || !!e.recurrence || (e.startAt <= now && e.endAt > now))) return null;
  const times = delay?.days.length ?? 0;
  if (times >= rules.postponed) return `Postponed ${times} times`;
  const kept = delay?.keptAt ?? 0;
  if (t.dueAt != null) {
    const days = Math.floor((now - Math.max(t.dueAt, kept)) / DAY);
    return days >= rules.overdueDays ? `Overdue for ${days} days` : null;
  }
  if (t.spentMs > 0 || live.some((e) => e.endAt > now)) return null;
  const days = Math.floor((now - Math.max(t.createdAt, t.updatedAt, kept)) / DAY);
  return days >= rules.idleDays ? `Untouched for ${days} days` : null;
}
