import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { createLocalBackend, memoryKV } from "@/data/backend";
import { createNexusStore } from "@/store/store";
import { usageStep } from "@/components/Usage";
import { fillDays } from "@/accounts/ui/Users";
import { normalizeArchiveRules, noteMove } from "./staleTasks";

const Z = "Africa/Nairobi";
const at = (iso: string) => DateTime.fromISO(iso, { zone: Z }).toMillis();

describe("what counts as postponing", () => {
  const now = at("2026-12-28T10:00");
  const move = (from: string, to: string, cur?: { days: string[] }) => noteMove(cur, at(from), at(to), now, Z)?.days ?? null;
  it("a later day counts, once a day, by whoever moved it", () => {
    expect(move("2026-12-28T09:00", "2026-12-29T09:00")).toEqual(["2026-12-28"]);
    expect(move("2026-12-27T15:00", "2026-12-28T16:00")).toEqual(["2026-12-28"]); // not done yesterday
    expect(move("2026-12-28T09:00", "2026-12-30T09:00", { days: ["2026-12-28"] })).toBeNull();
    expect(move("2026-12-28T09:00", "2026-12-29T09:00", { days: ["2026-12-26"] })).toEqual(["2026-12-26", "2026-12-28"]);
  });
  it("the same day, starting it now, and work still ahead do not", () => {
    expect(move("2026-12-28T09:00", "2026-12-28T15:00")).toBeNull();
    expect(move("2026-12-26T09:00", "2026-12-28T10:01")).toBeNull();
    expect(move("2026-12-30T09:00", "2026-12-31T09:00")).toBeNull();
  });
  it("moving it back the same day takes it back", () => {
    expect(move("2026-12-29T09:00", "2026-12-28T15:00", { days: ["2026-12-26", "2026-12-28"] })).toEqual(["2026-12-26"]);
  });
  it("limits stay sensible", () => {
    expect(normalizeArchiveRules({ postponed: 0, overdueDays: 9999, idleDays: NaN })).toEqual({ enabled: true, postponed: 1, overdueDays: 365, idleDays: 30 });
  });
});

describe("in the app", () => {
  async function setup() {
    let seq = 0;
    const clock = { now: at("2026-12-01T10:00") };
    const store = createNexusStore({ backend: createLocalBackend(memoryKV()), now: () => clock.now, id: () => `id${++seq}` });
    const s = () => store.getState();
    await s().init();
    await s().setSetting("homeZone", Z);
    await s().setSetting("archiveAsked", true);
    await s().setSetting("routine", { ...s().settings.routine, enabled: false });
    const add = async (title: string, p = {}) => s().addTask({ title, estimateMin: 60, reminders: [], ...p }, { autoPlace: false });
    const task = (id: string) => s().tasks.find((t) => t.id === id)!;
    return { s, clock, add, task };
  }

  it("a task put off on two days is archived with its block, and Undo brings both back", async () => {
    const { s, clock, add, task } = await setup();
    const t = await add("Call the bank");
    const e = await s().addEvent({ title: t.title, startAt: at("2026-12-01T14:00"), endAt: at("2026-12-01T15:00"), taskId: t.id, tz: Z, reminders: [] });
    await s().updateEvent(e.id, { startAt: at("2026-12-02T14:00"), endAt: at("2026-12-02T15:00") });
    expect(await s().archiveStale()).toBe(0);
    clock.now = at("2026-12-02T10:00");
    await s().updateEvent(e.id, { startAt: at("2026-12-03T14:00"), endAt: at("2026-12-03T15:00") });
    expect(s().settings.taskDelays[t.id].days).toHaveLength(2);
    expect(await s().archiveStale()).toBe(1);
    expect(task(t.id).archivedAt).toBeTruthy();
    expect(s().events.find((x) => x.id === e.id)?.deletedAt).toBeTruthy();
    expect(s().settings.taskDelays[t.id].reason).toBe("Postponed 2 times");
    await s().archiveTask(t.id, false);
    expect(task(t.id).archivedAt).toBeNull();
    expect(s().events.find((x) => x.id === e.id)?.deletedAt).toBeNull();
    expect(await s().archiveStale()).toBe(0); // its count starts over
  });

  it("archives what is long overdue or untouched, and leaves important, repeating, done and worked-on tasks", async () => {
    const { s, clock, add, task } = await setup();
    const overdue = await add("Overdue", { dueAt: at("2026-12-02T12:00") });
    const idle = await add("Idle");
    const worked = await add("Worked on", { spentMs: 3600_000 });
    const repeat = await add("Repeats", { dueAt: at("2026-12-02T12:00"), recurrence: { freq: "daily", interval: 1 } });
    const star = await add("Important", { dueAt: at("2026-12-02T12:00") });
    await s().addEvent({ title: "Important", startAt: at("2026-12-02T11:00"), endAt: at("2026-12-02T12:00"), taskId: star.id, tz: Z, reminders: [], important: true });
    const done = await add("Done", { dueAt: at("2026-12-02T12:00") });
    await s().setTaskDone(done.id, true);
    clock.now = at("2026-12-15T12:00");
    expect(await s().archiveStale()).toBe(0);
    clock.now = at("2026-12-16T13:00");
    expect(await s().archiveStale()).toBe(1);
    expect(task(overdue.id).archivedAt).toBeTruthy();
    clock.now = at("2027-01-02T13:00");
    expect(await s().archiveStale()).toBe(1);
    expect(task(idle.id).archivedAt).toBeTruthy();
    for (const t of [worked, repeat, star, done]) expect(task(t.id).archivedAt, t.title).toBeNull();
  });

  it("asks the first time, and can be turned off", async () => {
    const { s, clock, add, task } = await setup();
    await s().setSetting("archiveAsked", false);
    const t = await add("Old", { dueAt: at("2026-12-02T12:00") });
    clock.now = at("2026-12-28T12:00");
    expect(await s().archiveStale()).toBe(0);
    const ask = s().toasts.find((x) => /waited too long/.test(x.title))!;
    ask.secondary!.run();
    await new Promise((r) => setTimeout(r, 20));
    expect(await s().archiveStale()).toBe(0); // kept: the age counts from now
    expect(task(t.id).archivedAt).toBeNull();
    clock.now = at("2027-02-28T12:00");
    await s().setSetting("archiveRules", { ...s().settings.archiveRules, enabled: false });
    expect(await s().archiveStale()).toBe(0);
  });
});

describe("counting PCs", () => {
  it("tells the user first, waits, and sends once a day unless it is off", () => {
    const now = Date.UTC(2026, 11, 28, 8);
    const s = { shareUsage: true, usageNoticeAt: null as number | null, usageDay: null as string | null };
    expect(usageStep(s, now)).toBe("notice");
    expect(usageStep({ ...s, usageNoticeAt: now - 60_000 }, now)).toBe("wait");
    expect(usageStep({ ...s, usageNoticeAt: now - 3600_000 }, now)).toBe("send");
    expect(usageStep({ ...s, usageNoticeAt: 1, usageDay: "2026-12-28" }, now)).toBe("wait");
    expect(usageStep({ ...s, usageNoticeAt: 1, shareUsage: false }, now)).toBe("wait");
  });
  it("shows days without anyone as zero", () => {
    expect(fillDays([{ day: "2026-12-27", pcs: 4 }], 3, "2026-12-28")).toEqual([{ day: "2026-12-26", pcs: 0 }, { day: "2026-12-27", pcs: 4 }, { day: "2026-12-28", pcs: 0 }]);
  });
});
