import type { CalendarEvent, Occurrence, ReminderItem, Task, Timer } from "@/data/types";

/** When NEXUS may let the PC sleep. Off until the user turns it on. 1.1.72. */
export interface SleepRule {
  enabled: boolean;
  /** Minutes without keyboard or mouse. */
  minutes: number;
  /** Also when another program asks Windows to stay awake. 1.1.73. */
  always: boolean;
}
export const DEFAULT_SLEEP: SleepRule = { enabled: false, minutes: 30, always: false };
export const SLEEP_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120];
export function normalizeSleep(raw: Partial<SleepRule> | undefined): SleepRule {
  const m = raw?.minutes;
  return { enabled: raw?.enabled === true, minutes: typeof m === "number" && Number.isFinite(m) ? Math.min(240, Math.max(5, Math.round(m))) : DEFAULT_SLEEP.minutes, always: raw?.always === true };
}

const MIN = 60_000;
/** The notice before sleeping. */
export const WARN_MS = MIN;
/** A sleeping PC cannot remind, so it stays awake this long before anything planned. */
export const AHEAD_MS = 15 * MIN;

/** Entries that keep the PC awake: appointments. Task time is moved by NEXUS itself, and moves on while nobody is there. */
export const holdsAwake = (e: CalendarEvent) => !e.deletedAt && (e.fixed || e.important) && !e.sched?.doneAt;

/** Tasks whose own deadline is worth staying awake for: a task with time booked is due when that time ends, which moves on too. */
export function deadlineTasks(tasks: Task[], events: CalendarEvent[], now: number): Task[] {
  const booked = new Set(events.filter((e) => e.taskId && !e.deletedAt && !e.fixed && !e.important && e.endAt > now).map((e) => e.taskId));
  return tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== "done" && !booked.has(t.id));
}

/** What speaks against sleeping now, in words; null when nothing does. `appointments` are those from now on. */
export function sleepBlocker(o: { typing: boolean; timers: Timer[]; appointments: Pick<Occurrence, "start" | "end">[]; reminders: Pick<ReminderItem, "fireAt">[]; keptAwake: boolean; now: number }): string | null {
  if (o.typing) return "the Auto Typer was typing";
  if (o.timers.some((t) => t.state === "running" && t.kind !== "stopwatch")) return "a timer was running";
  const soon = (ms: number) => ms > o.now && ms <= o.now + AHEAD_MS;
  if (o.appointments.some((x) => x.start <= o.now && x.end > o.now)) return "an appointment was under way";
  if (o.appointments.some((x) => soon(x.start)) || o.reminders.some((r) => soon(r.fireAt))) return "an appointment or reminder was due within 15 minutes";
  if (o.keptAwake) return "another program asked Windows to stay awake";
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

/** What happened the last time nobody was there, for the line in Settings. */
export interface SleepNote {
  at: number;
  what: "slept" | "awake" | "failed";
  why?: string;
}
