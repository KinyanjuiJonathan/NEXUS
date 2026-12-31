import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { createLocalBackend, memoryKV } from "@/data/backend";
import type { Occurrence, Task } from "@/data/types";
import { createNexusStore } from "@/store/store";
import { dueOnDay, isHighPriority, scheduledTasks, taskCalendarState, tasksForDay, tasksWithoutCard, unscheduledOpenTasks } from "./calendarTasks";

const NBO = "Africa/Nairobi";
const at = (iso: string, zone = NBO) => DateTime.fromISO(iso, { zone }).toMillis();
const day = (iso: string) => [at(`${iso}T00:00`), at(`${iso}T00:00`) + 86_400_000] as const;

async function setup() {
  let seq = 0;
  const clock = { now: at("2026-11-18T10:00") };
  const store = createNexusStore({ backend: createLocalBackend(memoryKV()), now: () => clock.now, id: () => `id${++seq}` });
  await store.getState().init();
  await store.getState().setSetting("homeZone", NBO);
  const add = (title: string, due: string | null, extra: Record<string, unknown> = {}) =>
    store.getState().addTask({ title, dueAt: due ? at(due) : null, dueTz: due ? NBO : null, ...extra }, { autoPlace: false });
  const on = (iso: string) => tasksForDay(store.getState().tasks, ...day(iso)).map((t) => t.title);
  return { store, clock, add, on };
}

describe("To-Do tasks on the calendar", () => {
  it("shows every scheduled task on the day it is due, in time order", async () => {
    const { add, on, store } = await setup();
    await add("Afternoon", "2026-11-18T15:00");
    await add("Morning", "2026-11-18T08:30");
    await add("Tomorrow", "2026-11-19T09:00");
    await add("Last minute of the day", "2026-11-18T23:59");
    await add("Someday", null);
    expect(on("2026-11-18")).toEqual(["Morning", "Afternoon", "Last minute of the day"]);
    expect(on("2026-11-19")).toEqual(["Tomorrow"]);
    expect(on("2026-11-20")).toEqual([]);
    // tasks without a date are not on the calendar but stay in the To-Do list
    expect(scheduledTasks(store.getState().tasks).map((t) => t.title)).not.toContain("Someday");
    expect(unscheduledOpenTasks(store.getState().tasks).map((t) => t.title)).toEqual(["Someday"]);
    expect(store.getState().tasks.some((t) => t.title === "Someday" && !t.deletedAt)).toBe(true);
  });

  it("follows the To-Do list immediately: reschedule, complete, date added or removed, delete, archive", async () => {
    const { add, on, store } = await setup();
    const t = await add("Report", "2026-11-18T12:00");
    const someday = await add("Someday", null);
    expect(on("2026-11-18")).toEqual(["Report"]);

    await store.getState().updateTask(t.id, { dueAt: at("2026-11-21T12:00") });
    expect(on("2026-11-18")).toEqual([]);
    expect(on("2026-11-21")).toEqual(["Report"]);

    await store.getState().updateTask(someday.id, { dueAt: at("2026-11-21T09:00"), dueTz: NBO });
    expect(on("2026-11-21")).toEqual(["Someday", "Report"]);
    await store.getState().updateTask(someday.id, { dueAt: null });
    expect(on("2026-11-21")).toEqual(["Report"]);

    await store.getState().setTaskDone(t.id, true);
    const done = tasksForDay(store.getState().tasks, ...day("2026-11-21"))[0];
    expect(taskCalendarState(done, at("2026-11-18T10:00"))).toBe("done"); // still shown, marked completed
    await store.getState().setTaskDone(t.id, false);

    await store.getState().archiveTask(t.id, true);
    expect(on("2026-11-21")).toEqual([]);
    await store.getState().archiveTask(t.id, false);
    await store.getState().deleteTask(t.id);
    expect(on("2026-11-21")).toEqual([]);
  });

  it("a change made from the calendar shows in the To-Do list", async () => {
    const { add, store } = await setup();
    const t = await add("Call the bank", "2026-11-18T16:30");
    // what dropping the task on another day in the calendar does
    const moved = dueOnDay(store.getState().tasks.find((x) => x.id === t.id)!, at("2026-11-25T00:00"), NBO)!;
    await store.getState().updateTask(t.id, { dueAt: moved });
    const inList = store.getState().tasks.find((x) => x.id === t.id)!;
    expect(DateTime.fromMillis(inList.dueAt!, { zone: NBO }).toFormat("yyyy-LL-dd HH:mm")).toBe("2026-11-25 16:30");
    // ticking it off in the calendar
    await store.getState().setTaskDone(t.id, true);
    expect(store.getState().tasks.find((x) => x.id === t.id)!.status).toBe("done");
  });

  it("tells pending, overdue, completed and high-priority tasks apart", async () => {
    const { add, store, clock } = await setup();
    const late = await add("Late", "2026-11-18T09:00");
    const soon = await add("Soon", "2026-11-18T11:00", { priority: "critical" });
    const low = await add("Low", "2026-11-18T12:00", { priority: "low" });
    const get = (id: string) => store.getState().tasks.find((t) => t.id === id)!;
    expect(taskCalendarState(get(late.id), clock.now)).toBe("overdue");
    expect(taskCalendarState(get(soon.id), clock.now)).toBe("pending");
    expect(isHighPriority(get(soon.id))).toBe(true);
    expect(isHighPriority(get(low.id))).toBe(false);
    await store.getState().setTaskDone(late.id, true);
    expect(taskCalendarState(get(late.id), clock.now)).toBe("done"); // completed is never "overdue"
  });

  it("keeps the time of day in the task's own zone when moved to another day", () => {
    const task = { dueAt: at("2026-11-18T09:15", "America/Chicago"), dueTz: "America/Chicago" } as Parameters<typeof dueOnDay>[0];
    // dropped on 22 Nov in a calendar showing Nairobi time
    const moved = dueOnDay(task, at("2026-11-22T00:00"), NBO)!;
    expect(DateTime.fromMillis(moved, { zone: "America/Chicago" }).toFormat("yyyy-LL-dd HH:mm")).toBe("2026-11-22 09:15");
    expect(dueOnDay({ ...task, dueAt: null }, at("2026-11-22T00:00"), NBO)).toBeNull();
  });
});

describe("a task with a card is not listed as well", () => {
  const T = (id: string, due: string, status = "todo") => ({ id, dueAt: at(due), status }) as unknown as Task;
  const card = (taskId: string, start: string, end: string, record = false) => ({ start: at(start), end: at(end), event: { taskId, sched: record ? { record } : null } }) as unknown as Occurrence;
  const now = at("2026-11-18T10:00");
  const left = (t: Task, ...c: Occurrence[]) => tasksWithoutCard([t], c, NBO, now).length === 1;

  it("leaves out tasks whose card is on the due day or still ahead", () => {
    expect(left(T("a", "2026-11-18T12:00"), card("a", "2026-11-18T11:00", "2026-11-18T12:00"))).toBe(false);
    expect(left(T("a", "2026-11-18T09:00"), card("a", "2026-11-18T08:00", "2026-11-18T09:00"))).toBe(false);
    expect(left(T("a", "2026-11-20T12:00"), card("a", "2026-11-19T11:00", "2026-11-19T12:00"))).toBe(false);
    expect(left(T("a", "2026-11-18T12:00", "done"), card("a", "2026-11-17T11:00", "2026-11-17T12:00", true))).toBe(false);
  });

  it("keeps tasks that nothing else shows", () => {
    expect(left(T("a", "2026-11-18T12:00"))).toBe(true);
    expect(left(T("a", "2026-11-18T12:00"), card("b", "2026-11-18T11:00", "2026-11-18T12:00"))).toBe(true);
    expect(left(T("a", "2026-11-18T12:00"), card("a", "2026-11-16T11:00", "2026-11-16T12:00"))).toBe(true);
    expect(left(T("a", "2026-11-18T12:00"), card("a", "2026-11-18T08:00", "2026-11-18T09:00", true))).toBe(true);
  });
});

describe("the work order follows a changed length", () => {
  const span = (e: { title: string; startAt: number; endAt: number }) => `${e.title} ${[e.startAt, e.endAt].map((x) => DateTime.fromMillis(x, { zone: NBO }).toFormat("HH:mm")).join("-")}`;
  const spans = (s: ReturnType<typeof createNexusStore>) => s.getState().events.filter((e) => !e.deletedAt).sort((a, b) => a.startAt - b.startAt).map(span);
  async function three() {
    const x = await setup();
    x.clock.now = at("2026-11-18T09:00");
    const a = await x.store.getState().addTask({ title: "A", estimateMin: 180 });
    await x.store.getState().addTask({ title: "B", estimateMin: 60 });
    return { ...x, a };
  }

  it("3 hours to 2: the second part goes, the next task comes forward, and Undo restores both", async () => {
    const { store, a } = await three();
    const was = spans(store);
    expect(was).toEqual(["A (1/2) 09:00-11:00", "A (2/2) 11:10-12:10", expect.stringMatching(/^B /)]);
    await store.getState().setTaskMinutes(a.id, 120);
    expect(spans(store)).toEqual(["A 09:00-11:00", "B 11:10-12:10"]);
    expect(store.getState().tasks.find((t) => t.id === a.id)!.estimateMin).toBe(120);
    store.getState().toasts.find((t) => /^Shortened/.test(t.title))!.action!.run();
    await new Promise((r) => setTimeout(r, 20));
    expect(spans(store)).toEqual(was);
    expect(store.getState().tasks.find((t) => t.id === a.id)!.estimateMin).toBe(180);
  });

  it("a block made shorter on the calendar changes the task's own time", async () => {
    const { store, a } = await three();
    const e = store.getState().events.find((x) => x.taskId === a.id && x.title === "A (1/2)")!;
    await store.getState().updateEvent(e.id, { endAt: e.endAt - 30 * 60_000 });
    expect(store.getState().tasks.find((t) => t.id === a.id)!.estimateMin).toBe(150);
  });
});
