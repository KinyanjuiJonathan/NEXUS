import { describe, expect, it } from "vitest";
import type { CalendarEvent, Timer } from "@/data/types";
import { DEFAULT_SLEEP, normalizeSleep, sleepBlocker, sleepStep } from "./autoSleep";

const MIN = 60_000;
const rule = { enabled: true, minutes: 30 };
const NOW = 1_000 * MIN;

describe("sleep when away", () => {
  it("is off until it is turned on", () => {
    expect(DEFAULT_SLEEP.enabled).toBe(false);
    expect(normalizeSleep(undefined)).toEqual({ enabled: false, minutes: 30 });
    expect(normalizeSleep({ enabled: true, minutes: 1 })).toEqual({ enabled: true, minutes: 5 });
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

  it("stays awake for typing, timers, appointments, what is due soon, and other programs", () => {
    const base = { typing: false, timers: [], events: [], reminders: [], keptAwake: false, now: NOW };
    const e = (from: number, to: number, x: Partial<CalendarEvent> = {}) => ({ startAt: NOW + from * MIN, endAt: NOW + to * MIN, fixed: false, important: false, deletedAt: null, recurrence: null, ...x }) as CalendarEvent;
    expect(sleepBlocker(base)).toBeNull();
    expect(sleepBlocker({ ...base, typing: true })).toMatch(/typing/);
    expect(sleepBlocker({ ...base, timers: [{ state: "running", kind: "countdown" } as Timer] })).toMatch(/timer/);
    expect(sleepBlocker({ ...base, events: [e(-10, 20, { fixed: true })] })).toMatch(/appointment/);
    expect(sleepBlocker({ ...base, events: [e(-10, 20)] })).toBeNull();
    expect(sleepBlocker({ ...base, events: [e(10, 20)] })).toMatch(/soon/);
    expect(sleepBlocker({ ...base, reminders: [{ fireAt: NOW + 14 * MIN }] })).toMatch(/soon/);
    expect(sleepBlocker({ ...base, reminders: [{ fireAt: NOW + 16 * MIN }] })).toBeNull();
    expect(sleepBlocker({ ...base, keptAwake: true })).toMatch(/another program/);
  });
});
