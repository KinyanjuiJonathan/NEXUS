import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "./core/state";
import { EMPTY_LOG, noteOffer, suggest, type SuggestInput } from "./suggest";

const base: SuggestInput = { now: 1_000_000_000, day: "2026-11-30", reason: "back", settings: DEFAULT_SETTINGS.suggest, log: EMPTY_LOG, awayMs: 20 * 60_000, freeMin: null, focusRunning: false, gameOpen: false, goalDone: false };

describe("practice suggestions", () => {
  it("offers a short warm-up after being away long enough", () => {
    const s = suggest(base);
    expect(s?.minutes).toBe(2);
    expect(suggest({ ...base, awayMs: 3 * 60_000 })).toBeNull();
  });

  it("never offers anything while work is going on or the game is open", () => {
    expect(suggest({ ...base, focusRunning: true })).toBeNull();
    expect(suggest({ ...base, gameOpen: true })).toBeNull();
    expect(suggest({ ...base, reason: "break", focusRunning: true })).toBeNull();
  });

  it("stays quiet when switched off, and for the day after Not today", () => {
    expect(suggest({ ...base, settings: { ...base.settings, enabled: false } })).toBeNull();
    expect(suggest({ ...base, settings: { ...base.settings, quietDay: "2026-11-30" } })).toBeNull();
    expect(suggest({ ...base, settings: { ...base.settings, quietDay: "2026-11-29" } })).not.toBeNull();
  });

  it("keeps to the daily limit and the time between offers", () => {
    let log = EMPTY_LOG;
    for (let i = 0; i < base.settings.maxPerDay; i++) log = noteOffer(log, base.now - 10 * 3600_000, base.day);
    expect(log.count).toBe(base.settings.maxPerDay);
    expect(suggest({ ...base, log })).toBeNull();
    // a new day starts the count again
    expect(suggest({ ...base, day: "2026-12-01", log })).not.toBeNull();
    const recent = noteOffer(EMPTY_LOG, base.now - 5 * 60_000, base.day);
    expect(suggest({ ...base, log: recent })).toBeNull();
    const old = noteOffer(EMPTY_LOG, base.now - (base.settings.cooldownMin + 1) * 60_000, base.day);
    expect(suggest({ ...base, log: old })).not.toBeNull();
  });

  it("fits the session into the free time, and leaves it when something is about to start", () => {
    expect(suggest({ ...base, reason: "break", freeMin: 1 })).toBeNull();
    expect(suggest({ ...base, reason: "break", freeMin: 3.7 })?.minutes).toBe(3);
    expect(suggest({ ...base, reason: "break", freeMin: 40 })?.minutes).toBe(5);
    expect(suggest({ ...base, reason: "task", freeMin: 2.5 })).toBeNull();
    expect(suggest({ ...base, reason: "task", freeMin: 12 })?.minutes).toBe(5);
  });

  it("respects the switches for breaks and finished tasks", () => {
    expect(suggest({ ...base, reason: "break", settings: { ...base.settings, onBreak: false } })).toBeNull();
    expect(suggest({ ...base, reason: "task", settings: { ...base.settings, afterTask: false } })).toBeNull();
  });

  it("does not nag once the day's goal is reached, except in a break", () => {
    expect(suggest({ ...base, goalDone: true })).toBeNull();
    expect(suggest({ ...base, reason: "task", goalDone: true })).toBeNull();
    expect(suggest({ ...base, reason: "break", goalDone: true })).not.toBeNull();
  });
});
