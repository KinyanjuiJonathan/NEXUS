import type { SuggestSettings } from "./types";

/**
 * When NEXUS may offer a practice session. It only ever offers: a note with
 * a Play button. Nothing is opened, nothing takes the keyboard, and nothing
 * is offered while work is plainly going on.
 */

export type SuggestReason =
  /** Back at the computer after being away. */
  | "back"
  /** A break has started (a Pomodoro break, or the work clock was paused by hand). */
  | "break"
  /** A task was finished and there is time before the next thing. */
  | "task";

export interface SuggestLog {
  /** Day the count belongs to (YYYY-MM-DD). */
  day: string;
  count: number;
  /** When the last offer was made. */
  lastAt: number;
}

export interface SuggestInput {
  now: number;
  /** Today in the user's home time zone. */
  day: string;
  reason: SuggestReason;
  settings: SuggestSettings;
  log: SuggestLog;
  /** How long the user was away, for "back". */
  awayMs: number;
  /** Minutes until the next planned block or meeting; null when nothing is planned soon. */
  freeMin: number | null;
  /** A focus timer is running: work is in progress. */
  focusRunning: boolean;
  /** The game window is already on screen. */
  gameOpen: boolean;
  /** Today's practice goal is reached. */
  goalDone: boolean;
}

export interface Suggestion {
  /** How long the offered session is, in minutes. */
  minutes: number;
  title: string;
  body: string;
}

export const EMPTY_LOG: SuggestLog = { day: "", count: 0, lastAt: 0 };

export function suggest(i: SuggestInput): Suggestion | null {
  const s = i.settings;
  if (!s.enabled || s.quietDay === i.day) return null;
  // never on top of work, and never when the game is already there
  if (i.focusRunning || i.gameOpen) return null;
  const used = i.log.day === i.day ? i.log.count : 0;
  if (used >= s.maxPerDay) return null;
  if (i.log.lastAt > 0 && i.now - i.log.lastAt < s.cooldownMin * 60_000) return null;
  // something planned is about to start
  if (i.freeMin != null && i.freeMin < 2) return null;

  if (i.reason === "back") {
    if (i.awayMs < s.idleMinutes * 60_000 || i.goalDone) return null;
    const minutes = Math.max(1, Math.min(2, Math.floor(i.freeMin ?? 2)));
    return { minutes, title: "Warm up your fingers?", body: `Welcome back. ${minutes === 1 ? "A minute" : "Two minutes"} of typing practice gets the hands going again.` };
  }
  if (i.reason === "break") {
    if (!s.onBreak) return null;
    const minutes = Math.max(1, Math.min(5, Math.floor(i.freeMin ?? 5)));
    return { minutes, title: "A typing game for your break?", body: `A ${minutes}-minute round of TypeQuest fits into this break.` };
  }
  if (!s.afterTask || i.goalDone) return null;
  if (i.freeMin != null && i.freeMin < 3) return null;
  const minutes = Math.max(1, Math.min(5, Math.floor(i.freeMin ?? 3)));
  return { minutes, title: "Task done. Time for a quick round?", body: i.freeMin != null ? `About ${Math.floor(i.freeMin)} minutes are free before your next block: ${minutes} of typing practice would fit.` : `${minutes} minutes of typing practice before the next task?` };
}

/** The log after an offer was made. */
export function noteOffer(log: SuggestLog, now: number, day: string): SuggestLog {
  return { day, count: (log.day === day ? log.count : 0) + 1, lastAt: now };
}
