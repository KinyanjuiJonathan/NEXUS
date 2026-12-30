import { DateTime } from "luxon";
import type { CalendarEvent, Task, WorkSession } from "@/data/types";
import { blockClock } from "@/lib/taskClock";
import { anchored, freeFrom, nextFree, type RescheduleSettings } from "./reschedule";
import type { Interval } from "@/lib/schedule";

/** Putting one task off, from the Today list (1.1.68). */
export type PostponeTo = { mode: "later" } | { mode: "tomorrow" } | { mode: "week" } | { mode: "at"; at: number };

export interface PostponePlan {
  /** Its time on the calendar today (or missed), joined into the first one. Empty when it has none to move. */
  blocks: CalendarEvent[];
  /** Whether it gets time on the calendar; otherwise only its due time changes. */
  reserve: boolean;
  to: Interval;
  /** The day that was asked for had no room, so `to` is on a later one. */
  dayFull: boolean;
  /** Its due time comes before the new time ends, so it moves along. */
  dueAt: number | null;
  /** When it was planned until now. */
  from: number;
  /** Time already worked on it: that stays on the calendar as a record, and only the rest is moved. */
  worked: { event: CalendarEvent; span: Interval; ms: number } | null;
}

const MIN = 60_000;

/** What has been worked on a task in its present time, and where that goes on the calendar. Less than a minute is not worth a record. */
function workedPart(blocks: CalendarEvent[], sessions: WorkSession[], now: number): PostponePlan["worked"] {
  const parts = blocks.map((event) => ({ event, ms: blockClock(event, sessions, now).workedMs })).filter((p) => p.ms >= MIN);
  const begun = parts.find((p) => p.event.startAt < now);
  if (begun) return { ...begun, span: { start: begun.event.startAt, end: Math.min(now, begun.event.endAt) } };
  // worked on earlier and put behind another task: the record goes where it was then
  for (const p of parts) {
    const was = [...(p.event.sched?.history ?? [])].reverse().find((h) => h.from[0] < h.at && h.at <= now);
    if (was) return { ...p, span: { start: was.from[0], end: Math.min(was.at, was.from[1]) } };
  }
  return null;
}

/** A fixed or important appointment of the task that is not over: NEXUS never moves those. */
export function heldBlock(taskId: string, events: CalendarEvent[], now: number): CalendarEvent | null {
  return events.find((e) => e.taskId === taskId && !e.deletedAt && !e.sched?.record && anchored(e) && (e.endAt > now || !!e.recurrence)) ?? null;
}

/** Where the task would go; null when there is no such time ("later today" with no room left today). */
export function planPostpone(task: Task, events: CalendarEvent[], sessions: WorkSession[], now: number, s: RescheduleSettings, zone: string, target: PostponeTo, autoPlace: boolean, needMs?: number): PostponePlan | null {
  const day = (ms: number) => DateTime.fromMillis(ms, { zone }).toISODate()!;
  const today = DateTime.fromMillis(now, { zone });
  const eod = today.endOf("day").toMillis();
  const mine = events.filter((e) => e.taskId === task.id && !e.deletedAt && !e.recurrence && !anchored(e)).sort((a, b) => a.startAt - b.startAt);
  const ahead = mine.filter((e) => e.endAt > now);
  const todays = ahead.filter((e) => e.startAt <= eod);
  // the parts planned for coming days stay there; only when nothing is left for today do they all move
  const blocks = todays.length ? todays : ahead;
  const missed = mine[mine.length - 1];
  const reserve = mine.length > 0 || autoPlace;
  const left = blocks.reduce((n, e) => {
    const c = blockClock(e, sessions, now);
    return n + Math.max(0, c.targetMs - c.workedMs);
  }, 0);
  // its time today is over but the task is not finished: that time was worked as well
  const ended = !blocks.length && missed && day(missed.endAt) === day(now) ? missed : null;
  const worked = workedPart(ended ? [ended] : blocks, sessions, now);
  const rest = blocks.length ? left : ended && worked ? blockClock(ended, sessions, now).remainingMs : missed ? missed.endAt - missed.startAt : (task.estimateMin ?? 30) * MIN;
  // everything planned was worked, and yet it goes on: half an hour, unless the user says how much
  const dur = Math.max(15 * MIN, needMs ?? (worked && rest < MIN ? 30 * MIN : Math.ceil(rest / MIN) * MIN));
  const from = blocks[0]?.startAt ?? task.dueAt ?? missed?.startAt ?? now;
  const own = new Set(blocks.map((e) => e.id));
  const others = events.filter((e) => !own.has(e.id));
  const next5 = (ms: number) => Math.ceil(ms / (5 * MIN)) * 5 * MIN;
  const dayStart = (target.mode === "week" ? today.startOf("week").plus({ weeks: 1 }) : today.startOf("day").plus({ days: 1 })).toMillis();

  let to: Interval | null;
  if (!reserve) {
    // only a due time: the same hour on the new day
    const clock = DateTime.fromMillis(task.dueAt ?? now, { zone });
    const at =
      target.mode === "at" ? target.at
      : target.mode === "later" ? next5(Math.max(now, task.dueAt ?? 0) + 120 * MIN)
      : DateTime.fromMillis(dayStart, { zone }).set({ hour: clock.hour, minute: clock.minute }).toMillis();
    to = target.mode === "later" && at > eod ? null : { start: at, end: at };
  } else if (target.mode === "at") {
    // exactly then; only what never moves is stepped over, flexible tasks make room
    to = freeFrom(others, now, s, target.at, dur, new Set(others.filter((e) => !anchored(e) && !e.recurrence && e.taskId).map((e) => e.id)));
  } else if (target.mode === "later") {
    const at = next5(Math.max(now + 60 * MIN, ...todays.map((e) => e.endAt)));
    to = nextFree(others, at, s, dur);
    if (to && to.start > eod) to = null;
  } else {
    to = nextFree(others, dayStart, s, dur) ?? freeFrom(others, now, s, DateTime.fromMillis(dayStart, { zone }).set({ hour: 9 }).toMillis(), dur, new Set());
  }
  if (!to) return null;
  const dueAt = !reserve ? to.end : task.dueAt != null && task.dueAt < to.end ? to.end : task.dueAt;
  return { blocks, reserve, to, dayFull: (target.mode === "tomorrow" || target.mode === "week") && day(to.start) !== day(dayStart), dueAt, from, worked };
}
