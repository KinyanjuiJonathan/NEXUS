import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { createLocalBackend, memoryKV } from "@/data/backend";
import { createNexusStore } from "@/store/store";
import { filterTasks } from "./taskViews";
import { willArchive } from "./staleTasks";

const NBO = "Africa/Nairobi";
const at = (iso: string) => DateTime.fromISO(iso, { zone: NBO }).toMillis();
const fmt = (ms: number) => DateTime.fromMillis(ms, { zone: NBO }).toFormat("ccc d HH:mm");

async function setup() {
  let seq = 0;
  const clock = { now: at("2026-11-18T10:00") }; // Wednesday, working hours 9–17
  const store = createNexusStore({ backend: createLocalBackend(memoryKV()), now: () => clock.now, id: () => `id${++seq}` });
  const s = () => store.getState();
  await s().init();
  await s().setSetting("homeZone", NBO);
  await s().setSetting("routine", { ...s().settings.routine, enabled: false });
  const add = async (title: string, start?: string, end?: string, due?: string) => {
    const t = await s().addTask({ title, estimateMin: 60, reminders: [], ...(due ? { dueAt: at(due), dueTz: NBO } : {}) }, { autoPlace: false });
    const e = start ? await s().addEvent({ title, startAt: at(start), endAt: at(end!), taskId: t.id, tz: NBO, reminders: [] }) : null;
    return { id: t.id, e };
  };
  const live = (id: string) => s().events.filter((e) => e.taskId === id && !e.deletedAt).map((e) => fmt(e.startAt));
  const where = (id: string) => (["today", "later", "nodate", "archive"] as const).find((v) => filterTasks(s().tasks, v, clock.now, NBO, s().events).some((t) => t.id === id));
  const task = (id: string) => s().tasks.find((t) => t.id === id)!;
  const undo = async () => { s().toasts.filter((t) => t.title.startsWith("Postponed")).at(-1)!.action!.run(); await new Promise((r) => setTimeout(r, 20)); };
  return { s, clock, add, live, where, task, undo };
}

describe("postponing a task from Today", () => {
  it("moves it to tomorrow's first free time with its due time, and Undo puts all of it back", async () => {
    const { s, add, live, where, task, undo } = await setup();
    await add("Tomorrow first", "2026-11-19T09:00", "2026-11-19T10:00");
    const a = await add("Report", "2026-11-18T14:00", "2026-11-18T15:00", "2026-11-18T17:00");
    await s().setActiveTask(a.id);
    const plan = s().postponePlan(a.id, { mode: "tomorrow" })!;
    expect(await s().postponeTask(a.id, { mode: "tomorrow" })).toBe(true);
    expect(where(a.id)).toBe("later");
    expect(live(a.id)).toEqual([fmt(plan.to.start)]);
    expect(live(a.id)[0]).toMatch(/^Thu 19 10:/);
    expect(task(a.id)).toMatchObject({ dueAt: plan.to.end, status: "todo" });
    expect(s().settings.activeTaskId).toBeNull();
    expect(s().settings.taskDelays[a.id].days).toHaveLength(1);
    await undo();
    expect(where(a.id)).toBe("today");
    expect(live(a.id)).toEqual(["Wed 18 14:00"]);
    expect(task(a.id)).toMatchObject({ dueAt: at("2026-11-18T17:00"), status: "in_progress" });
    expect(s().settings.activeTaskId).toBe(a.id);
    expect(s().settings.taskDelays[a.id]).toBeUndefined();
  });

  it("later today stays today, comes after its present time, and is not a postponement; a full day offers none", async () => {
    const { s, clock, add, live, where } = await setup();
    const a = await add("Call", "2026-11-18T13:00", "2026-11-18T14:00");
    await s().postponeTask(a.id, { mode: "later" });
    expect(live(a.id)).toEqual(["Wed 18 14:00"]);
    expect(where(a.id)).toBe("today");
    expect(s().settings.taskDelays[a.id]).toBeUndefined();
    clock.now = at("2026-11-18T22:30");
    expect(s().postponePlan(a.id, { mode: "later" })).toBeNull();
    expect(await s().postponeTask(a.id, { mode: "later" })).toBe(false);
  });

  it("gives a late task, one without a date and one with only a due time a new time", async () => {
    const { s, add, live, where, task } = await setup();
    const late = await add("Missed", "2026-11-17T09:00", "2026-11-17T10:00", "2026-11-17T12:00");
    const due = await add("Due only", undefined, undefined, "2026-11-18T16:00");
    expect(where(late.id)).toBe("today");
    await s().postponeTask(late.id, { mode: "week" });
    expect(where(late.id)).toBe("later");
    expect(live(late.id).at(-1)).toMatch(/^Mon 23 /);
    await s().setSetting("autoPlaceNewTasks", false);
    await s().postponeTask(due.id, { mode: "tomorrow" });
    expect(live(due.id)).toEqual([]);
    expect(fmt(task(due.id).dueAt!)).toBe("Thu 19 16:00");
    expect(where(due.id)).toBe("later");
  });

  it("uses a chosen time exactly, makes room for it, steps over what is fixed, and refuses the past", async () => {
    const { s, add, live } = await setup();
    const a = await add("A", "2026-11-18T11:00", "2026-11-18T12:00");
    const b = await add("B", "2026-11-20T10:00", "2026-11-20T11:00");
    await s().postponeTask(a.id, { mode: "at", at: at("2026-11-20T10:00") });
    expect(live(a.id)).toEqual(["Fri 20 10:00"]);
    expect(live(b.id)[0]).toMatch(/^Fri 20 11:/);
    const zoom = await s().addEvent({ title: "Zoom", startAt: at("2026-11-19T12:00"), endAt: at("2026-11-19T13:00"), tz: NBO });
    await s().postponeTask(a.id, { mode: "at", at: at("2026-11-19T12:00") });
    expect(live(a.id)).toEqual(["Thu 19 13:00"]);
    expect(s().events.find((e) => e.id === zoom.id)!.startAt).toBe(zoom.startAt);
    expect(await s().postponeTask(a.id, { mode: "at", at: at("2026-11-18T09:00") })).toBe(false);
  });

  it("moves only today's part of a split task", async () => {
    const { s, add, live } = await setup();
    const a = await add("Big", "2026-11-18T11:00", "2026-11-18T12:00");
    await s().addEvent({ title: "Big (2/2)", startAt: at("2026-11-20T09:00"), endAt: at("2026-11-20T10:00"), taskId: a.id, tz: NBO, reminders: [] });
    await s().postponeTask(a.id, { mode: "tomorrow" });
    expect(live(a.id).sort()).toEqual(["Fri 20 09:00", expect.stringMatching(/^Thu 19 /)]);
  });

  it("never moves an important appointment or a repeating task", async () => {
    const { s, add, live } = await setup();
    const a = await add("Interview", "2026-11-18T14:00", "2026-11-18T15:00");
    await s().updateEvent(a.e!.id, { important: true });
    expect(await s().postponeTask(a.id, { mode: "tomorrow" })).toBe(false);
    expect(live(a.id)).toEqual(["Wed 18 14:00"]);
    const daily = await s().addTask({ title: "Daily", dueAt: at("2026-11-18T18:00"), dueTz: NBO, recurrence: { freq: "daily", interval: 1 } as never, reminders: [] }, { autoPlace: false });
    expect(await s().postponeTask(daily.id, { mode: "tomorrow" })).toBe(false);
  });

  it("warns before the postponement that archives, and can keep the task", async () => {
    const { s, clock, add, where } = await setup();
    await s().setSetting("archiveAsked", true);
    await s().setSetting("turnsCounted", true);
    const a = await add("Tidy", "2026-11-18T14:00", "2026-11-18T15:00");
    const b = await add("Sort", "2026-11-18T15:00", "2026-11-18T16:00");
    const warn = (id: string) => willArchive(s().settings.taskDelays[id], s().settings.archiveRules, clock.now, NBO);
    expect(warn(a.id)).toBe(false);
    for (const x of [a, b]) await s().postponeTask(x.id, { mode: "tomorrow" });
    clock.now = at("2026-11-19T08:00");
    expect(warn(a.id)).toBe(true);
    await s().postponeTask(a.id, { mode: "tomorrow" });
    await s().postponeTask(b.id, { mode: "tomorrow" }, true);
    await s().archiveStale();
    expect([where(a.id), where(b.id)]).toEqual(["archive", "later"]);
  });
});

describe("going on with a started task another day", () => {
  /** A two-hour task from 10:00, worked on until 11:20. */
  async function started() {
    const x = await setup();
    const a = await x.add("Website", "2026-11-18T10:00", "2026-11-18T12:00", "2026-11-18T17:00");
    await x.s().setActiveTask(a.id);
    await x.s().clockIn();
    x.clock.now = at("2026-11-18T11:20");
    const blocks = () => x.s().events.filter((e) => e.taskId === a.id && !e.deletedAt).sort((p, q) => p.startAt - q.startAt);
    const undo = async () => { x.s().toasts.at(-1)!.action!.run(); await new Promise((r) => setTimeout(r, 20)); };
    return { ...x, a, blocks, undo };
  }
  const span = (e: { startAt: number; endAt: number }) => `${fmt(e.startAt)}-${DateTime.fromMillis(e.endAt, { zone: NBO }).toFormat("HH:mm")}`;

  it("keeps the hours worked on today's calendar and moves only the rest", async () => {
    const { s, clock, a, blocks, where, task, undo } = await started();
    expect(s().postponePlan(a.id, { mode: "tomorrow" })!.worked!.ms).toBe(80 * 60_000);
    await s().postponeTask(a.id, { mode: "tomorrow" });
    expect(blocks().map(span)).toEqual(["Wed 18 10:00-11:20", "Thu 19 09:00-09:40"]);
    expect(blocks()[0].sched).toMatchObject({ record: true, workedMs: 80 * 60_000 });
    expect(task(a.id).status).toBe("in_progress");
    expect(where(a.id)).toBe("later");
    // it was worked on, so it is not one step nearer to the Archive
    expect(s().settings.taskDelays[a.id]).toBeUndefined();
    // the record stays, whatever NEXUS re-plans
    clock.now = at("2026-11-18T15:00");
    await s().autoReschedule();
    clock.now = at("2026-11-20T09:00");
    await s().autoReschedule();
    expect(span(blocks()[0])).toBe("Wed 18 10:00-11:20");
    expect(blocks()).toHaveLength(2);
    void undo;
  });

  it("Undo joins it up again", async () => {
    const { s, a, blocks, task, undo } = await started();
    await s().postponeTask(a.id, { mode: "tomorrow" });
    await undo();
    expect(blocks().map(span)).toEqual(["Wed 18 10:00-12:00"]);
    expect(blocks()[0].sched?.record).toBeFalsy();
    expect(s().settings.activeTaskId).toBe(a.id);
    expect(task(a.id).dueAt).toBe(at("2026-11-18T17:00"));
  });

  it("takes the time the user says it still needs", async () => {
    const { s, a, blocks } = await started();
    await s().postponeTask(a.id, { mode: "tomorrow" }, false, 150 * 60_000);
    expect(blocks().map(span)).toEqual(["Wed 18 10:00-11:20", "Thu 19 09:00-11:30"]);
  });

  it("also when its time today is already over", async () => {
    const { s, clock, a, blocks } = await started();
    clock.now = at("2026-11-18T12:00") + 30_000;
    await s().postponeTask(a.id, { mode: "tomorrow" });
    expect(blocks().map(span)).toEqual(["Wed 18 10:00-12:00", "Thu 19 09:00-09:30"]);
    expect(blocks()[0].sched?.record).toBe(true);
  });

  it("a second time: each day keeps its own hours", async () => {
    const { s, clock, a, blocks } = await started();
    await s().postponeTask(a.id, { mode: "tomorrow" }, false, 120 * 60_000);
    clock.now = at("2026-11-19T10:00");
    await s().postponeTask(a.id, { mode: "tomorrow" });
    expect(blocks().map(span)).toEqual(["Wed 18 10:00-11:20", "Thu 19 09:00-10:00", "Fri 20 09:00-10:00"]);
    expect(blocks().map((e) => !!e.sched?.record)).toEqual([true, true, false]);
  });
});
