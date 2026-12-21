import { describe, expect, it } from "vitest";
import type { CalendarEvent, Task } from "@/data/types";
import { IMPORTANT_KEPT_FROM, importantWaiting } from "@/lib/stats";
import { planUnfinished, planDisplaced, queueOf, type RescheduleSettings } from "@/lib/smart/reschedule";

const H = 3600_000;
const now = IMPORTANT_KEPT_FROM + 2 * 86_400_000 + 10 * H;
const ev = (id: string, p: Partial<CalendarEvent>): CalendarEvent => ({
  id, title: id, notes: "", startAt: now - 2 * H, endAt: now - H, tz: "Africa/Nairobi", taskId: null, recurrence: null,
  important: false, reminders: [], color: null, fixed: true, sched: null, createdAt: 0, updatedAt: 0, deletedAt: null, ...p,
});
const task = (id: string, p: Partial<Task> = {}) => ({ id, title: id, status: "todo", priority: "medium", deletedAt: null, archivedAt: null, createdAt: 0, dueAt: null, ...p }) as unknown as Task;

describe("important appointments are held until marked done", () => {
  it("keeps one that ended until it is marked done", () => {
    expect(importantWaiting([ev("a", { important: true })], [], now).map((e) => e.id)).toEqual(["a"]);
    expect(importantWaiting([ev("a", { important: true, sched: { doneAt: now } })], [], now)).toEqual([]);
  });
  it("lets go when its task is completed", () => {
    const e = ev("a", { important: true, taskId: "t", fixed: false });
    expect(importantWaiting([e], [task("t")], now)).toHaveLength(1);
    expect(importantWaiting([e], [task("t", { status: "done" })], now)).toHaveLength(0);
  });
  it("ignores ordinary, future, repeating and old ones", () => {
    const events = [
      ev("plain", {}),
      ev("future", { important: true, startAt: now + H, endAt: now + 2 * H }),
      ev("repeat", { important: true, recurrence: { freq: "daily", interval: 1 } as never }),
      ev("old", { important: true, startAt: IMPORTANT_KEPT_FROM - 3 * H, endAt: IMPORTANT_KEPT_FROM - 2 * H }),
    ];
    expect(importantWaiting(events, [], now)).toEqual([]);
  });
});

describe("the scheduler never moves an important appointment", () => {
  const s: RescheduleSettings = {
    homeZone: "Africa/Nairobi", workStartHour: 9, workEndHour: 17, workDays: [1, 2, 3, 4, 5], bufferMin: 10,
    periods: { morning: [6, 12], afternoon: [12, 17], evening: [17, 22] }, protectFixed: false,
  };
  it("does not push an unfinished important block forward (an ordinary one is)", () => {
    const e = ev("a", { fixed: false, taskId: "t" });
    expect(planUnfinished([task("t")], [e], now, s).filter((m) => m.eventId === "a")).toHaveLength(1);
    expect(planUnfinished([task("t")], [{ ...e, important: true }], now, s)).toEqual([]);
  });
  it("does not move one out of the way of a fixed appointment, or put it in the queue", () => {
    const imp = ev("imp", { important: true, fixed: false, taskId: "t", startAt: now + H, endAt: now + 2 * H });
    const meeting = ev("m", { fixed: true, startAt: now + H, endAt: now + 2 * H });
    expect(planDisplaced(meeting, [task("t")], [{ ...imp, important: false }, meeting], now, s)).toHaveLength(1);
    expect(planDisplaced(meeting, [task("t")], [imp, meeting], now, s)).toEqual([]);
    expect(queueOf([task("t")], [{ ...imp, important: false }], now)).toHaveLength(1);
    expect(queueOf([task("t")], [imp], now)).toEqual([]);
  });
});
