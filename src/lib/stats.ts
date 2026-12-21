import { DateTime } from "luxon";
import type { CalendarEvent, FocusSession, Task } from "@/data/types";
import { expandEvents } from "./schedule";

export interface DayStats {
  totalToday: number;
  completedToday: number;
  pendingToday: number;
  overdue: number;
  focusMsToday: number;
  completionRate: number;
}

/** "Today's tasks" = due today, or completed today, or in progress. */
export function isTodayTask(t: Task, start: number, end: number): boolean {
  if (t.deletedAt) return false;
  if (t.completedAt != null && t.completedAt >= start && t.completedAt < end) return true;
  if (t.status === "done" || t.archivedAt) return false;
  if (t.dueAt != null && t.dueAt >= start && t.dueAt < end) return true;
  return t.status === "in_progress";
}

/** Start and end of the day `now` falls on, in `zone`. */
export function dayBounds(now: number, zone: string): { start: number; end: number } {
  const d = DateTime.fromMillis(now, { zone }).startOf("day");
  return { start: d.toMillis(), end: d.plus({ days: 1 }).toMillis() };
}

/**
 * Today's tasks: due today, completed today, in progress, or with time
 * reserved for them on today's calendar.
 */
export function todayTasks(tasks: Task[], events: CalendarEvent[], now: number, zone: string): Task[] {
  const { start, end } = dayBounds(now, zone);
  const planned = new Set(events.filter((e) => !e.deletedAt && e.taskId && !e.recurrence && e.startAt < end && e.endAt > start).map((e) => e.taskId));
  return tasks.filter((t) => isTodayTask(t, start, end) || (planned.has(t.id) && !t.deletedAt && !t.archivedAt && t.status !== "done"));
}

/** Open tasks whose deadline has passed, oldest first. */
export function overdueTasks(tasks: Task[], now: number): Task[] {
  return tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== "done" && t.dueAt != null && t.dueAt < now).sort((a, b) => a.dueAt! - b.dueAt!);
}

/** Tasks completed on the day `now` falls on, most recent first. */
export function completedToday(tasks: Task[], now: number, zone: string): Task[] {
  const { start, end } = dayBounds(now, zone);
  return tasks.filter((t) => !t.deletedAt && t.status === "done" && t.completedAt != null && t.completedAt >= start && t.completedAt < end).sort((a, b) => b.completedAt! - a.completedAt!);
}

/** Focus sessions that touch the day `now` falls on, most recent first. */
export function focusToday(focus: FocusSession[], now: number, zone: string): FocusSession[] {
  const { start, end } = dayBounds(now, zone);
  return focus.filter((f) => f.endedAt >= start && f.startedAt < end).sort((a, b) => b.startedAt - a.startedAt);
}

export function dayStats(tasks: Task[], focus: FocusSession[], now: number, zone: string, events: CalendarEvent[] = []): DayStats {
  const start = DateTime.fromMillis(now, { zone }).startOf("day").toMillis();
  const end = DateTime.fromMillis(now, { zone }).endOf("day").toMillis() + 1;
  const today = todayTasks(tasks, events, now, zone);
  const completedToday = today.filter((t) => t.status === "done").length;
  const overdue = tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== "done" && t.dueAt != null && t.dueAt < now).length;
  const focusMsToday = focus.filter((f) => f.endedAt >= start && f.startedAt < end).reduce((a, f) => a + f.durationMs, 0);
  return {
    totalToday: today.length,
    completedToday,
    pendingToday: today.length - completedToday,
    overdue,
    focusMsToday,
    completionRate: today.length ? completedToday / today.length : 0,
  };
}

export interface DayBucket {
  day: number;
  label: string;
  completed: number;
  created: number;
  focusMin: number;
}

/** Last `days` days (oldest first) of completions / focus minutes. */
export function history(tasks: Task[], focus: FocusSession[], now: number, zone: string, days = 7): DayBucket[] {
  const out: DayBucket[] = [];
  const today = DateTime.fromMillis(now, { zone }).startOf("day");
  for (let i = days - 1; i >= 0; i--) {
    const d = today.minus({ days: i });
    const s = d.toMillis();
    const e = d.plus({ days: 1 }).toMillis();
    out.push({
      day: s,
      label: d.toFormat("ccc"),
      completed: tasks.filter((t) => t.completedAt != null && t.completedAt >= s && t.completedAt < e).length,
      created: tasks.filter((t) => t.createdAt >= s && t.createdAt < e).length,
      focusMin: Math.round(focus.filter((f) => f.startedAt >= s && f.startedAt < e).reduce((a, f) => a + f.durationMs, 0) / 60_000),
    });
  }
  return out;
}

/**
 * Important appointments only count from the day this arrived (1.1.54), so the ones that were
 * already in the past then do not all come back at once.
 */
export const IMPORTANT_KEPT_FROM = Date.UTC(2026, 11, 20, 21); // 21 December 2026, 00:00 in Nairobi

/** Whether an appointment has been marked done: its task is done, or it was marked done itself. */
export function appointmentDone(e: CalendarEvent, tasks: Task[]): boolean {
  if (e.sched?.doneAt) return true;
  if (!e.taskId) return false;
  const t = tasks.find((x) => x.id === e.taskId);
  return !t || !!t.deletedAt || t.status === "done";
}

/**
 * Important appointments whose time is over but that have not been marked done, oldest first.
 * NEXUS stays on these (the dashboard keeps showing them) until the user marks them done.
 * A repeating appointment is not held, since each occurrence would pile up.
 */
export function importantWaiting(events: CalendarEvent[], tasks: Task[], now: number): CalendarEvent[] {
  return events
    .filter((e) => e.important && !e.deletedAt && !e.recurrence && !e.sched?.removed && e.endAt <= now && e.endAt >= IMPORTANT_KEPT_FROM && !appointmentDone(e, tasks))
    .sort((a, b) => a.startAt - b.startAt);
}

export function nextAppointment(events: CalendarEvent[], now: number) {
  return expandEvents(events, now - 12 * 3600_000, now + 60 * 86_400_000).find((o) => o.end > now) ?? null;
}
