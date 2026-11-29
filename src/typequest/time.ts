import { DateTime } from "luxon";
import { weekOf } from "./core/progression";

/**
 * Days in the game follow the user's home time zone in NEXUS, so "today's
 * missions" turn over at the same midnight as the rest of the app.
 */

export interface Moment {
  now: number;
  /** YYYY-MM-DD in the home zone. */
  day: string;
  /** ISO week, YYYY-Www. */
  week: string;
  /** Hour of the day there, 0 to 23. */
  hour: number;
}

export function momentAt(now: number, zone: string): Moment {
  let t = DateTime.fromMillis(now, { zone });
  if (!t.isValid) t = DateTime.fromMillis(now);
  const day = t.toISODate() ?? new Date(now).toISOString().slice(0, 10);
  return { now, day, week: weekOf(day), hour: t.hour };
}

/** "Sat 28 Nov" for a stored day. */
export function dayLabel(day: string, style: "short" | "long" = "short"): string {
  const t = DateTime.fromISO(day, { zone: "utc" });
  if (!t.isValid) return day;
  return t.toFormat(style === "short" ? "ccc d LLL" : "cccc d LLLL yyyy");
}

/** "14:05" or "2:05 PM" in the home zone. */
export function timeLabel(ms: number, zone: string, hour12: boolean): string {
  const t = DateTime.fromMillis(ms, { zone });
  return (t.isValid ? t : DateTime.fromMillis(ms)).toFormat(hour12 ? "h:mm a" : "HH:mm");
}

export function dayOfMs(ms: number, zone: string): string {
  return momentAt(ms, zone).day;
}

/** "45 s", "3 min", "1 h 20 min". */
export function durationLabel(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

/** "1:05" for a clock. */
export function clockLabel(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
