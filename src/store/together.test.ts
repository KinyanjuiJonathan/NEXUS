import { beforeEach, describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { createLocalBackend, memoryKV } from "@/data/backend";
import { createNexusStore } from "./store";
import { currentBlocks } from "@/lib/taskClock";

const NBO = "Africa/Nairobi";
const MIN = 60_000;
const START = DateTime.fromISO("2026-11-17T10:00", { zone: NBO }).toMillis();
let clock = START;
let seq = 0;

/** A day with three tasks of an hour each, the first one under way for ten minutes. */
async function setup() {
  const store = createNexusStore({ backend: createLocalBackend(memoryKV()), now: () => clock, id: () => `id${++seq}`, version: null });
  const s = () => store.getState();
  await s().init();
  await s().setSetting("homeZone", NBO);
  await s().setSetting("routine", { ...s().settings.routine, enabled: false });
  const [a, b, c] = [await s().addTask({ title: "A", estimateMin: 60 }), await s().addTask({ title: "B", estimateMin: 60 }), await s().addTask({ title: "C", estimateMin: 60 })];
  await s().startTaskNow(a.id);
  clock += 10 * MIN;
  const running = () => currentBlocks(s().tasks, s().events, clock).map((r) => r.task.title).sort();
  const block = (id: string) => s().events.filter((e) => e.taskId === id && !e.deletedAt).sort((x, y) => x.startAt - y.startAt)[0];
  const active = () => [s().settings.activeTaskId, s().settings.secondTaskId];
  return { s, a, b, c, running, block, active };
}

describe("two tasks at the same time", () => {
  beforeEach(() => {
    clock = START;
    seq = 0;
  });

  it("both run now, the first keeps its time, and the rest waits for both", async () => {
    const t = await setup();
    const before = { ...t.block(t.a.id) };
    expect(await t.s().startAlongside(t.b.id)).toBe(true);
    expect(t.running()).toEqual(["A", "B"]);
    expect(t.active()).toEqual([t.a.id, t.b.id]);
    expect([t.block(t.a.id).startAt, t.block(t.a.id).endAt]).toEqual([before.startAt, before.endAt]);
    expect(t.block(t.b.id).endAt - t.block(t.b.id).startAt).toBe(60 * MIN);
    expect(t.block(t.c.id).startAt).toBeGreaterThanOrEqual(t.block(t.b.id).endAt);
    // a third one is not started next to them
    expect(await t.s().startAlongside(t.c.id)).toBe(false);
  });

  it("the automatic rescheduler and extending leave the pair together", async () => {
    const t = await setup();
    await t.s().startAlongside(t.b.id);
    for (let i = 0; i < 20; i++) {
      clock += MIN;
      await t.s().autoReschedule();
    }
    expect(t.running()).toEqual(["A", "B"]);
    await t.s().extendTask(t.block(t.a.id).id, 30 * MIN);
    expect(t.running()).toEqual(["A", "B"]);
    expect(t.block(t.c.id).startAt).toBeGreaterThanOrEqual(t.block(t.a.id).endAt);
    await t.s().extendTask(t.block(t.b.id).id, 30 * MIN);
    expect(t.running()).toEqual(["A", "B"]);
  });

  it("finishing one leaves the other as the task being worked on", async () => {
    const t = await setup();
    await t.s().startAlongside(t.b.id);
    await t.s().setTaskDone(t.a.id, true);
    expect(t.active()).toEqual([t.b.id, null]);
    expect(t.running()).toEqual(["B"]);
    const u = await setup();
    await u.s().startAlongside(u.b.id);
    await u.s().deleteTask(u.b.id);
    expect(u.active()).toEqual([u.a.id, null]);
  });

  it("switching to a third one parks both, one after the other", async () => {
    const t = await setup();
    await t.s().startAlongside(t.b.id);
    clock += 5 * MIN;
    await t.s().startTaskNow(t.c.id);
    expect(t.running()).toEqual(["C"]);
    expect(t.active()).toEqual([t.c.id, null]);
    const [a, b] = [t.block(t.a.id), t.block(t.b.id)];
    expect(a.startAt).toBeGreaterThanOrEqual(t.block(t.c.id).endAt);
    expect(b.startAt >= a.endAt || a.startAt >= b.endAt).toBe(true);
    expect(b.sched?.parallel).toBeUndefined();
  });

  it("Undo puts everything back", async () => {
    const t = await setup();
    const before = [t.a, t.b, t.c].map((x) => t.block(x.id)).map((e) => [e.startAt, e.endAt]);
    await t.s().startAlongside(t.b.id);
    t.s().toasts.find((x) => x.title === "Working on two tasks")!.action!.run();
    await new Promise((r) => setTimeout(r, 20));
    expect([t.a, t.b, t.c].map((x) => t.block(x.id)).map((e) => [e.startAt, e.endAt])).toEqual(before);
    expect(t.active()).toEqual([t.a.id, null]);
  });

  it("works within the minute the first one was started in", async () => {
    clock = START + 20_000;
    const t = await setup();
    clock += 25_000;
    await t.s().startTaskNow(t.c.id); // begins at the next full minute
    await t.s().startAlongside(t.b.id);
    clock += MIN;
    expect(t.running()).toEqual(["B", "C"]);
    expect(t.active()).toEqual([t.c.id, t.b.id]);
  });
});
