import { DateTime } from "luxon";
import type { Interval } from "./work";

/** How long the PC was on, and idle (on, but no keyboard or mouse input). Recorded by the Windows part (1.1.70). */
export interface PcDay {
  id: string;
  on: [number, number][];
  idle: [number, number][];
  /** Asleep while NEXUS was running. Recorded from 1.1.74. */
  sleep?: [number, number][];
}
export interface PcTotals {
  onMs: number;
  idleMs: number;
  sleepMs: number;
  /** Idle spells, earliest first. */
  spells: Interval[];
}

/** Spans inside [from, to), joined where they touch or overlap, so no minute counts twice. */
function clip(spans: [number, number][], from: number, to: number): Interval[] {
  const out: Interval[] = [];
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    const start = Math.max(a, from);
    const end = Math.min(b, to);
    if (end <= start) continue;
    const last = out[out.length - 1];
    if (last && start <= last.end + 2000) last.end = Math.max(last.end, end);
    else out.push({ start, end });
  }
  return out;
}
const sum = (x: Interval[]) => x.reduce((n, i) => n + i.end - i.start, 0);

export function pcTotals(days: PcDay[], from: number, to: number): PcTotals {
  const spells = clip(days.flatMap((d) => d.idle), from, to);
  const idleMs = sum(spells);
  return { onMs: Math.max(idleMs, sum(clip(days.flatMap((d) => d.on), from, to))), idleMs, sleepMs: sum(clip(days.flatMap((d) => d.sleep ?? []), from, to)), spells };
}

/** The last `n` days in the user's zone, oldest first. */
export function pcDaily(days: PcDay[], n: number, now: number, zone: string): (PcTotals & { day: number })[] {
  const today = DateTime.fromMillis(now, { zone }).startOf("day");
  return Array.from({ length: n }, (_, i) => {
    const d = today.minus({ days: n - 1 - i });
    return { day: d.toMillis(), ...pcTotals(days, d.toMillis(), d.plus({ days: 1 }).toMillis()) };
  });
}
