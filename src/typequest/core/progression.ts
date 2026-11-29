import type { ModeId, StreakState } from "../types";
import type { RoundStats } from "./stats";

/**
 * Experience, levels, coins, combos and the practice streak.
 *
 * Experience follows the quality of the typing, not the time spent: it is
 * built from the words typed correctly, scaled steeply by accuracy, and
 * raised for typing faster than one's own recent pace. Hammering keys at low
 * accuracy earns next to nothing, and replaying the same piece of content
 * over and over on one day earns less each time.
 */

export const MAX_LEVEL = 99;

/** Experience needed to go from `level` to the next. */
export function xpToNext(level: number): number {
  const l = Math.max(1, level) - 1;
  return Math.round(80 + 40 * l + 6 * l * l);
}

export interface LevelInfo {
  level: number;
  /** Experience gathered within this level, and what the level takes. */
  into: number;
  need: number;
  /** 0 to 1. */
  progress: number;
}

export function levelInfo(xp: number): LevelInfo {
  let level = 1;
  let left = Math.max(0, Math.floor(xp));
  while (level < MAX_LEVEL && left >= xpToNext(level)) {
    left -= xpToNext(level);
    level++;
  }
  const need = xpToNext(level);
  return level >= MAX_LEVEL ? { level, into: need, need, progress: 1 } : { level, into: left, need, progress: left / need };
}

/** Coins given on reaching `level`. */
export function levelCoins(level: number): number {
  return 40 + level * 10;
}

/** How much the words of a round are worth at this accuracy: next to nothing below 80%, full at 96%, a bonus towards 100%. */
export function accuracyFactor(accuracy: number): number {
  const a = Math.max(0, Math.min(100, accuracy));
  if (a < 80) return 0.1;
  if (a < 90) return 0.1 + ((a - 80) / 10) * 0.4;
  if (a < 96) return 0.5 + ((a - 90) / 6) * 0.45;
  return 0.95 + ((a - 96) / 4) * 0.3;
}

/** Deliberate practice and demanding material earn a little more; the untimed mode a little less. */
export const MODE_FACTOR: Record<ModeId, number> = {
  campaign: 1.1,
  race: 1.05,
  defender: 1.05,
  adventure: 1,
  speed: 1,
  code: 1.3,
  knowledge: 1.05,
  zen: 0.65,
  trainer: 1.2,
  cert: 1.3,
};

/** Share of the experience kept when the same content is played for the nth time on one day (0 = first time). */
export function repeatFactor(repeats: number): number {
  return [1, 0.85, 0.65, 0.5, 0.4][Math.min(4, Math.max(0, repeats))];
}

export interface XpContext {
  mode: ModeId;
  completed: boolean;
  /** False when the round does not count (typed with help): no experience at all. */
  counted: boolean;
  /** The player's recent average speed in comparable rounds (0 when there is none yet). */
  baselineWpm: number;
  /** Times this exact content was already played today. */
  repeats: number;
  /** A personal best was set: repeats are not held against it. */
  improved: boolean;
}

export interface XpPart {
  label: string;
  xp: number;
}

export interface XpResult {
  xp: number;
  parts: XpPart[];
}

/** Experience for a round, with what it is made of (shown on the results screen). */
export function roundXp(stats: RoundStats, ctx: XpContext): XpResult {
  if (!ctx.counted || stats.chars < 10) return { xp: 0, parts: [] };
  const words = stats.chars / 5;
  const parts: XpPart[] = [];
  const base = words * accuracyFactor(stats.accuracy) * MODE_FACTOR[ctx.mode];
  parts.push({ label: `${Math.round(words)} words at ${stats.accuracy.toFixed(1)}% accuracy`, xp: base });
  let total = base;
  if (ctx.baselineWpm > 0 && stats.accuracy >= 92 && stats.durationMs >= 15_000) {
    const pace = Math.max(0, Math.min(1, (stats.wpm / ctx.baselineWpm - 0.95) / 0.25)) * 0.25 * base;
    if (pace >= 0.5) {
      parts.push({ label: "Faster than your recent pace", xp: pace });
      total += pace;
    }
  }
  if (stats.consistency >= 70 && stats.durationMs >= 15_000) {
    const steady = Math.min(0.1, ((stats.consistency - 70) / 30) * 0.1) * base;
    if (steady >= 0.5) {
      parts.push({ label: "Steady rhythm", xp: steady });
      total += steady;
    }
  }
  if (stats.errors === 0 && stats.chars >= 100) {
    parts.push({ label: "Flawless", xp: 10 });
    total += 10;
  }
  if (!ctx.completed) {
    parts.push({ label: "Round not finished", xp: -total * 0.5 });
    total *= 0.5;
  }
  const keep = ctx.improved ? 1 : repeatFactor(ctx.repeats);
  if (keep < 1) {
    parts.push({ label: "Played before today", xp: -total * (1 - keep) });
    total *= keep;
  }
  // a few seconds of typing cannot be worth much, however it went
  if (stats.durationMs < 6000 && total > 6) {
    parts.push({ label: "A very short round", xp: 6 - total });
    total = 6;
  }
  const xp = Math.max(stats.accuracy >= 85 && stats.chars >= 20 ? 1 : 0, Math.round(total));
  return { xp, parts: parts.map((p) => ({ label: p.label, xp: Math.round(p.xp) })).filter((p) => p.xp !== 0) };
}

/** Coins that come with a round's experience. Most coins come from missions, stars, bosses and achievements. */
export function roundCoins(xp: number): number {
  return Math.round(xp * 0.08);
}

// ------------------------------------------------------------------ combo

export const COMBO_STEPS = [0, 20, 50, 100, 200, 350] as const;
export const COMBO_MULT = [1, 1.5, 2, 3, 4, 5] as const;

export interface ComboInfo {
  /** 0 to 5. */
  tier: number;
  mult: number;
  /** Combo at which the next multiplier starts (null at the top), and progress towards it, 0 to 1. */
  next: number | null;
  progress: number;
}

export function comboInfo(combo: number): ComboInfo {
  let tier = 0;
  for (let i = 0; i < COMBO_STEPS.length; i++) if (combo >= COMBO_STEPS[i]) tier = i;
  const next = tier < COMBO_STEPS.length - 1 ? COMBO_STEPS[tier + 1] : null;
  const from = COMBO_STEPS[tier];
  return { tier, mult: COMBO_MULT[tier], next, progress: next == null ? 1 : (combo - from) / (next - from) };
}

// ------------------------------------------------------------------ days

const DAY_MS = 86_400_000;

/** A day (YYYY-MM-DD) as a count of days, for arithmetic that no time zone or clock change can upset. */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / DAY_MS);
}

export function dayFromNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  return dayFromNumber(dayNumber(day) + n);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function weekdayOf(day: string): number {
  return ((new Date(dayNumber(day) * DAY_MS).getUTCDay() + 6) % 7) + 1;
}

/** ISO week of a day, as "YYYY-Www". */
export function weekOf(day: string): string {
  const n = dayNumber(day);
  // the Thursday of this week decides the year
  const thursday = n - (weekdayOf(day) - 1) + 3;
  const year = new Date(thursday * DAY_MS).getUTCFullYear();
  const jan4 = dayNumber(`${year}-01-04`);
  const week1Monday = jan4 - (weekdayOf(dayFromNumber(jan4)) - 1);
  const week = Math.floor((thursday - week1Monday) / 7) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

// ------------------------------------------------------------------ streak

export const MAX_REST = 3;
/** Practice days that earn one rest day. */
export const REST_EVERY = 5;

export function emptyStreak(): StreakState {
  return { count: 0, best: 0, lastDay: "", rest: 0, toRest: 0 };
}

/** Planned practice days strictly between two days (all days are planned when none are chosen). */
export function plannedBetween(from: string, to: string, practiceDays: number[]): number {
  let n = 0;
  for (let d = dayNumber(from) + 1; d < dayNumber(to); d++) {
    if (!practiceDays.length || practiceDays.includes(weekdayOf(dayFromNumber(d)))) n++;
  }
  return n;
}

export type StreakEvent = "same" | "started" | "continued" | "rested" | "eased";

/**
 * The streak after practising on `day`.
 *
 * It is kind on purpose. Days that are not practice days never count against
 * it. A missed practice day is covered by a rest day when one is in hand
 * (one is earned for every five days practised, up to three). When rest days
 * run out the streak is halved once, however long the gap: it is never wiped
 * to nothing, and the best streak is kept for good.
 */
export function practiced(s: StreakState, day: string, practiceDays: number[]): { streak: StreakState; event: StreakEvent; restUsed: number } {
  if (s.lastDay === day) return { streak: s, event: "same", restUsed: 0 };
  let { count, rest, toRest } = s;
  let event: StreakEvent = "continued";
  let restUsed = 0;
  if (!s.lastDay || count <= 0 || dayNumber(day) < dayNumber(s.lastDay)) {
    count = 1;
    event = "started";
  } else {
    const missed = plannedBetween(s.lastDay, day, practiceDays);
    if (missed === 0) count += 1;
    else if (missed <= rest) {
      rest -= missed;
      restUsed = missed;
      count += 1;
      event = "rested";
    } else {
      restUsed = rest;
      rest = 0;
      count = Math.max(1, Math.floor(count / 2));
      event = "eased";
    }
  }
  toRest += 1;
  if (toRest >= REST_EVERY) {
    toRest = 0;
    rest = Math.min(MAX_REST, rest + 1);
  }
  return { streak: { count, best: Math.max(s.best, count), lastDay: day, rest, toRest }, event, restUsed };
}

export interface StreakView {
  count: number;
  /** Practised today already. */
  today: boolean;
  /** Missed practice days since the last practice, and whether the rest days in hand cover them. */
  missed: number;
  covered: boolean;
  /** What the streak will be after practising today. */
  after: number;
}

/** How the streak stands on `today`, without changing it. */
export function streakView(s: StreakState, today: string, practiceDays: number[]): StreakView {
  if (!s.lastDay || s.count <= 0) return { count: 0, today: false, missed: 0, covered: true, after: 1 };
  if (s.lastDay === today) return { count: s.count, today: true, missed: 0, covered: true, after: s.count };
  const missed = plannedBetween(s.lastDay, today, practiceDays);
  const covered = missed <= s.rest;
  return { count: s.count, today: false, missed, covered, after: practiced(s, today, practiceDays).streak.count };
}
