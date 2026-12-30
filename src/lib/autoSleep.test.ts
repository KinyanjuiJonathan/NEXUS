import { describe, expect, it } from "vitest";
import type { CalendarEvent, Task, Timer } from "@/data/types";
import { DEFAULT_SLEEP, deadlineTasks, holdsAwake, normalizeSleep, sleepBlocker, sleepStep } from "./autoSleep";

const MIN = 60_000;
const rule = { enabled: true, minutes: 30, always: false };
const NOW = 1_000 * MIN;

describe("sleep when away", () => {
  it("is off until it is turned on", () => {
    expect(DEFAULT_SLEEP.enabled).toBe(false);
    expect(normalizeSleep(undefined)).toEqual({ enabled: false, minutes: 30, always: false });
    expect(normalizeSleep({ enabled: true, minutes: 1 })).toEqual({ enabled: true, minutes: 5, always: false });
    expect(sleepStep({ rule: DEFAULT_SLEEP, awaySince: 0, warnedAt: null, blocked: false, now: NOW })).toBe("wait");
  });

  it("says so a minute before, and sleeps only after that minute", () => {
    const at = (min: number, warnedAt: number | null, blocked = false) => sleepStep({ rule, awaySince: 0, warnedAt, blocked, now: min * MIN });
    expect(at(28, null)).toBe("wait");
    expect(at(29, null)).toBe("warn");
    expect(at(29.5, 29 * MIN)).toBe("wait");
    expect(at(30, 29 * MIN)).toBe("sleep");
    // looked at late: the notice still gets its whole minute
    expect(at(90, null)).toBe("warn");
    expect(at(90.5, 90 * MIN)).toBe("wait");
    // something came up during the notice, or somebody came back
    expect(at(30, 29 * MIN, true)).toBe("cancel");
    expect(sleepStep({ rule, awaySince: 29.5 * MIN, warnedAt: 29 * MIN, blocked: false, now: 30 * MIN })).toBe("cancel");
  });

  it("stays awake for typing, timers, appointments, reminders, and other programs", () => {
    const base = { typing: false, timers: [], appointments: [], reminders: [], keptAwake: false, now: NOW };
    const at = (from: number, to: number) => ({ start: NOW + from * MIN, end: NOW + to * MIN });
    expect(sleepBlocker(base)).toBeNull();
    expect(sleepBlocker({ ...base, typing: true })).toMatch(/typing/);
    expect(sleepBlocker({ ...base, timers: [{ state: "running", kind: "countdown" } as Timer] })).toMatch(/timer/);
    expect(sleepBlocker({ ...base, appointments: [at(-10, 20)] })).toMatch(/under way/);
    expect(sleepBlocker({ ...base, appointments: [at(10, 20)] })).toMatch(/within 15/);
    expect(sleepBlocker({ ...base, appointments: [at(16, 20)], reminders: [{ fireAt: NOW + 16 * MIN }] })).toBeNull();
    expect(sleepBlocker({ ...base, reminders: [{ fireAt: NOW + 14 * MIN }] })).toMatch(/within 15/);
    expect(sleepBlocker({ ...base, keptAwake: true })).toMatch(/another program/);
  });

  it("only appointments and real deadlines count, not task time that NEXUS moves itself", () => {
    const e = (x: Partial<CalendarEvent>) => ({ fixed: false, important: false, deletedAt: null, taskId: null, startAt: NOW, endAt: NOW + 60 * MIN, ...x }) as CalendarEvent;
    expect(holdsAwake(e({ taskId: "t" }))).toBe(false);
    expect(holdsAwake(e({ fixed: true }))).toBe(true);
    expect(holdsAwake(e({ important: true, sched: { doneAt: NOW } }))).toBe(false);
    const t = (id: string) => ({ id, status: "todo", deletedAt: null, archivedAt: null }) as unknown as Task;
    expect(deadlineTasks([t("booked"), t("bill")], [e({ taskId: "booked" })], NOW).map((x) => x.id)).toEqual(["bill"]);
  });
});
