import { prepareText, type TyperOptions } from "./engine";

/**
 * Small, pure helpers for the Auto Typer in the floating overlay: one-tap presets for the
 * settings it shares with the Auto Typer screen, the list of recently typed texts, and the
 * time left while typing. Kept free of React and storage so they can be unit-tested.
 */

export interface Preset<T> {
  label: string;
  value: T;
  title: string;
}

export const SPEED_PRESETS: Preset<number>[] = [
  { label: "Calm", value: 35, title: "35 words a minute: an unhurried typist" },
  { label: "Natural", value: 60, title: "60 words a minute: an everyday typist" },
  { label: "Quick", value: 90, title: "90 words a minute: a fast typist" },
  { label: "Turbo", value: 140, title: "140 words a minute: as fast as people type" },
];

export const MISTAKE_PRESETS: Preset<number>[] = [
  { label: "Clean", value: 0, title: "No typos at all" },
  { label: "Human", value: 2.5, title: "A few typos, each corrected (2.5% of keys)" },
  { label: "Sloppy", value: 6, title: "Plenty of typos, each corrected (6% of keys)" },
];

export const COUNTDOWN_PRESETS: Preset<number>[] = [
  { label: "0s", value: 0, title: "Start straight away (it still waits until you are in another app)" },
  { label: "3s", value: 3, title: "Three seconds to click into the text box" },
  { label: "5s", value: 5, title: "Five seconds to click into the text box" },
  { label: "10s", value: 10, title: "Ten seconds to click into the text box" },
];

/** The preset a value belongs to, so the matching chip lights up; null when it was set by hand. */
export function presetFor<T>(presets: Preset<T>[], value: T): Preset<T> | null {
  return presets.find((p) => p.value === value) ?? null;
}

/** Speed slider bounds, the same as the Auto Typer screen's number field. */
export const WPM_MIN = 5;
export const WPM_MAX = 250;

export function clampWpm(v: number): number {
  if (!Number.isFinite(v)) return 60;
  return Math.round(Math.min(WPM_MAX, Math.max(WPM_MIN, v)));
}

/** Apply a change to the shared typer options without dropping the others. */
export function withOption<K extends keyof TyperOptions>(o: TyperOptions, key: K, value: TyperOptions[K]): TyperOptions {
  return { ...o, [key]: value };
}

// ------------------------------------------------------------------ recent texts

export interface RecentText {
  text: string;
  at: number;
}

export const RECENT_MAX = 6;
/** Longer texts are still typed, but not kept in the recent list (it lives in local storage). */
export const RECENT_MAX_CHARS = 20_000;

/** Add a text that was just typed to the front of the list: no blanks, no duplicates, newest first. */
export function addRecent(list: RecentText[], text: string, at: number): RecentText[] {
  const key = text.trim();
  if (!key || text.length > RECENT_MAX_CHARS) return list;
  return [{ text, at }, ...list.filter((r) => r.text.trim() !== key)].slice(0, RECENT_MAX);
}

/** Read a stored list defensively: anything malformed is dropped rather than breaking the overlay. */
export function parseRecent(raw: string | null): RecentText[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v
      .filter((r): r is RecentText => !!r && typeof r === "object" && typeof (r as RecentText).text === "string" && Number.isFinite((r as RecentText).at) && (r as RecentText).text.trim() !== "")
      .slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

/** One line to recognise a text by: its first line with words, formatting markers removed. */
export function previewOf(text: string, max = 46): string {
  const plain = prepareText(text, "strip").text;
  const line = plain.split(/\r?\n/).map((l) => l.trim()).find((l) => l !== "") ?? "";
  const flat = line.replace(/\s+/g, " ");
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

// ------------------------------------------------------------------ while typing

/** Seconds left in a run, from the planned length and the share already typed. */
export function secondsLeft(plannedSeconds: number, progress: number): number {
  if (!Number.isFinite(plannedSeconds) || plannedSeconds <= 0) return 0;
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  return Math.max(0, Math.round(plannedSeconds * (1 - p)));
}

/** "0:42", "12:05", "1:02:10". */
export function shortClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** Stroke offset for a progress ring of circumference `c`: full ring at 1, empty at 0. */
export function ringOffset(progress: number, c: number): number {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  return c * (1 - p);
}
