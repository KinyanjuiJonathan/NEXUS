import type { Occurrence } from "@/data/types";
import type { Interval } from "./schedule";

/** The Card board week of the calendar: each day a pile of cards, with the free time between them. 1.1.72. */
const MIN = 60_000;
/** Free time shorter than this is not worth a slot. */
export const GAP_MIN = 15 * MIN;
const STEP = 5 * MIN;

export type BoardItem =
  | { kind: "card"; start: number; end: number; occ: Occurrence }
  | { kind: "free"; start: number; end: number }
  | { kind: "now"; start: number; end: number };

/** `spans` without the parts covered by `busy`. */
export function without(spans: Interval[], busy: Interval[]): Interval[] {
  const sorted = [...busy].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const s of spans) {
    let at = s.start;
    for (const b of sorted) {
      if (b.end <= at || b.start >= s.end) continue;
      if (b.start > at) out.push({ start: at, end: b.start });
      at = Math.max(at, b.end);
    }
    if (at < s.end) out.push({ start: at, end: s.end });
  }
  return out;
}

/** The free working time of a day that is still ahead. `taken` is time for lunch, the gym and the like. */
export function freeTime(o: { from: number; to: number; occ: Occurrence[]; work: Interval[]; taken: Interval[]; now: number }): Interval[] {
  const from = Math.max(o.from, Math.ceil(o.now / STEP) * STEP);
  const spans = o.work.map((w) => ({ start: Math.max(w.start, from), end: Math.min(w.end, o.to) })).filter((w) => w.end > w.start);
  return without(spans, [...o.occ, ...o.taken]).filter((g) => g.end - g.start >= GAP_MIN);
}

/**
 * One day's cards in order of time, with its free slots, and the marker of the present moment on today:
 * after everything that has started, before everything still to come.
 */
export function boardDay(o: { from: number; to: number; occ: Occurrence[]; work: Interval[]; taken: Interval[]; now: number }): { items: BoardItem[]; free: Interval[]; freeMs: number } {
  const occ = o.occ.filter((x) => x.end > o.from && x.start < o.to);
  const free = freeTime({ ...o, occ });
  const rank = { card: 0, now: 1, free: 2 };
  const items: BoardItem[] = [
    ...occ.map((x): BoardItem => ({ kind: "card", start: x.start, end: x.end, occ: x })),
    ...free.map((g): BoardItem => ({ kind: "free", ...g })),
    ...(o.now >= o.from && o.now < o.to ? [{ kind: "now", start: o.now, end: o.now } as BoardItem] : []),
  ].sort((a, b) => a.start - b.start || rank[a.kind] - rank[b.kind] || a.end - b.end);
  return { items, free, freeMs: free.reduce((n, g) => n + g.end - g.start, 0) };
}

/**
 * When a card dropped on a day starts: at its own time of day when that is free, or else in the first
 * free slot it fits in. With neither, its own time is kept and the calendar asks about the clash.
 */
export function dropTime(o: { sameTime: number; durationMs: number; others: Occurrence[]; free: Interval[]; now: number }): number {
  const end = o.sameTime + o.durationMs;
  if (o.sameTime >= o.now && !o.others.some((x) => x.start < end && x.end > o.sameTime)) return o.sameTime;
  return o.free.find((g) => g.end - g.start >= o.durationMs)?.start ?? o.sameTime;
}
