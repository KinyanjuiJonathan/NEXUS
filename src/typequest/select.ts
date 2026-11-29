import { achievementById, type AchievementDef } from "./core/achievements";
import { addDays } from "./core/progression";
import type { Best, DayTotals, Inventory, ModeId, Records, Session } from "./types";
import { MODE_IDS } from "./types";

/**
 * Figures the screens show, worked out from the saved state. Kept apart from
 * the components so they can be tested.
 */

export const SPEED_SECONDS = [15, 30, 60, 180, 300] as const;

/** The best counted speed test of this length, whatever the kind of text. */
export function bestSpeed(records: Records, seconds: number): Best | null {
  let best: Best | null = null;
  for (const [key, b] of Object.entries(records.best)) {
    if (!key.startsWith(`speed:${seconds}:`)) continue;
    if (!best || b.wpm > best.wpm) best = b;
  }
  return best;
}

/** The newest achievements, newest first. */
export function recentAchievements(inventory: Inventory, count = 4): { def: AchievementDef; at: number }[] {
  return Object.entries(inventory.achievements)
    .sort((a, b) => b[1] - a[1])
    .map(([id, at]) => ({ def: achievementById(id), at }))
    .filter((x): x is { def: AchievementDef; at: number } => !!x.def)
    .slice(0, count);
}

export interface ModeTotals {
  mode: ModeId;
  rounds: number;
  timeMs: number;
  avgWpm: number;
  bestWpm: number;
  accuracy: number;
  lastAt: number;
}

/** How each mode has gone, from the rounds given (counted rounds only). */
export function modeTotals(sessions: Session[]): ModeTotals[] {
  return MODE_IDS.map((mode) => {
    const mine = sessions.filter((s) => s.mode === mode && s.counted);
    const keys = mine.reduce((n, s) => n + s.keystrokes, 0);
    const errors = mine.reduce((n, s) => n + s.errors, 0);
    const timeMs = mine.reduce((n, s) => n + s.durationMs, 0);
    const chars = mine.reduce((n, s) => n + s.chars, 0);
    return {
      mode,
      rounds: mine.length,
      timeMs,
      avgWpm: timeMs > 0 ? chars / 5 / (timeMs / 60_000) : 0,
      bestWpm: mine.reduce((n, s) => Math.max(n, s.durationMs >= 15_000 ? s.wpm : 0), 0),
      accuracy: keys > 0 ? ((keys - errors) / keys) * 100 : 0,
      lastAt: mine.reduce((n, s) => Math.max(n, s.endedAt), 0),
    };
  }).filter((m) => m.rounds > 0);
}

/** One entry per day from `from` to `to` (both YYYY-MM-DD), with zeros where nothing was played. */
export function fillDays(days: DayTotals[], from: string, to: string): DayTotals[] {
  const by = new Map(days.map((d) => [d.day, d]));
  const out: DayTotals[] = [];
  for (let day = from, guard = 0; day <= to && guard < 800; day = addDays(day, 1), guard++) {
    out.push(by.get(day) ?? { day, sessions: 0, durationMs: 0, chars: 0, keystrokes: 0, errors: 0, words: 0, bestWpm: 0, avgWpm: 0, accuracy: 0, xp: 0 });
  }
  return out;
}

export interface Span {
  days: number;
  minutes: number;
  /** Speed and accuracy over everything typed in the span (0 when nothing was). */
  wpm: number;
  accuracy: number;
  bestWpm: number;
  words: number;
}

/** Totals of the days from `from` to `to`, both included. */
export function spanOf(days: DayTotals[], from: string, to: string): Span {
  const mine = days.filter((d) => d.day >= from && d.day <= to && d.sessions > 0);
  const ms = mine.reduce((n, d) => n + d.durationMs, 0);
  const chars = mine.reduce((n, d) => n + d.chars, 0);
  const keys = mine.reduce((n, d) => n + d.keystrokes, 0);
  const errors = mine.reduce((n, d) => n + d.errors, 0);
  return {
    days: mine.length,
    minutes: ms / 60_000,
    wpm: ms > 0 ? chars / 5 / (ms / 60_000) : 0,
    accuracy: keys > 0 ? ((keys - errors) / keys) * 100 : 0,
    bestWpm: mine.reduce((n, d) => Math.max(n, d.bestWpm), 0),
    words: mine.reduce((n, d) => n + d.words, 0),
  };
}

/** Change from one span to the next, as a signed figure (null when either has nothing to compare). */
export function change(now: number, before: number): number | null {
  if (!(now > 0) || !(before > 0)) return null;
  return now - before;
}

/** "+3.2" / "-1.0" / "–". */
export function signed(v: number | null, decimals = 1): string {
  if (v == null) return "–";
  const r = Math.abs(v) < 0.05 ? 0 : v;
  return `${r > 0 ? "+" : ""}${r.toFixed(decimals)}`;
}
