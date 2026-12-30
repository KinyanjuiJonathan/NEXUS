import type { CalendarEvent, ReminderItem, Timer } from "@/data/types";

/** When NEXUS may let the PC sleep. Off until the user turns it on. 1.1.72. */
export interface SleepRule {
  enabled: boolean;
  /** Minutes without keyboard or mouse. */
  minutes: number;
}
export const DEFAULT_SLEEP: SleepRule = { enabled: false, minutes: 30 };
export const SLEEP_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120];
export function normalizeSleep(raw: Partial<SleepRule> | undefined): SleepRule {
  const m = raw?.minutes;
  return { enabled: raw?.enabled === true, minutes: typeof m === "number" && Number.isFinite(m) ? Math.min(240, Math.max(5, Math.round(m))) : DEFAULT_SLEEP.minutes };
}

const MIN = 60_000;
/** The notice before sleeping. */
export const WARN_MS = MIN;
/** A sleeping PC cannot remind, so it stays awake this long before anything planned. */
export const AHEAD_MS = 15 * MIN;

/** What speaks against sleeping now, in words; null when nothing does. */
export function sleepBlocker(o: { typing: boolean; timers: Timer[]; events: CalendarEvent[]; reminders: Pick<ReminderItem, "fireAt">[]; keptAwake: boolean; now: number }): string | null {
  if (o.typing) return "the Auto Typer is typing";
  if (o.timers.some((t) => t.state === "running" && t.kind !== "stopwatch")) return "a timer is running";
  const soon = (ms: number) => ms > o.now && ms <= o.now + AHEAD_MS;
  if (o.events.some((e) => !e.deletedAt && !e.recurrence && (e.fixed || e.important) && e.startAt <= o.now && e.endAt > o.now)) return "an appointment is under way";
  if (o.events.some((e) => !e.deletedAt && !e.recurrence && soon(e.startAt)) || o.reminders.some((r) => soon(r.fireAt))) return "something is planned soon";
  if (o.keptAwake) return "another program keeps the computer awake";
  return null;
}

export type SleepStep = "wait" | "warn" | "sleep" | "cancel";

/**
 * What to do now. `awaySince` is the last input, or the moment the PC woke up if nobody has touched it since:
 * a PC that wakes by itself gets the whole time again. The notice always comes a full minute before.
 */
export function sleepStep(o: { rule: SleepRule; awaySince: number; warnedAt: number | null; blocked: boolean; now: number }): SleepStep {
  const away = o.now - o.awaySince;
  if (!o.rule.enabled || o.blocked || away < o.rule.minutes * MIN - WARN_MS) return o.warnedAt != null ? "cancel" : "wait";
  if (o.warnedAt == null) return "warn";
  return away >= o.rule.minutes * MIN && o.now - o.warnedAt >= WARN_MS ? "sleep" : "wait";
}
