import { describe, expect, it } from "vitest";
import { emptyState } from "./core/state";
import { bestSpeed, change, fillDays, modeTotals, recentAchievements, signed, spanOf } from "./select";
import type { DayTotals, Session } from "./types";

const session = (o: Partial<Session>): Session => ({ id: "s", startedAt: 0, endedAt: 60_000, day: "2026-11-20", mode: "speed", variant: "60:words", durationMs: 60_000, wpm: 40, rawWpm: 42, accuracy: 96, consistency: 80, chars: 200, keystrokes: 210, errors: 8, words: 40, maxCombo: 30, score: 0, xp: 40, coins: 3, completed: true, counted: true, ...o });
const day = (d: string, o: Partial<DayTotals> = {}): DayTotals => ({ day: d, sessions: 2, durationMs: 120_000, chars: 400, keystrokes: 420, errors: 16, words: 80, bestWpm: 44, avgWpm: 40, accuracy: 96.2, xp: 80, ...o });

describe("figures for the screens", () => {
  it("finds the best speed test of a length across kinds of text", () => {
    const s = emptyState(1);
    s.records.best = { "speed:60:words": { wpm: 50, accuracy: 96, score: 0, at: 1, sessionId: "a" }, "speed:60:sentences": { wpm: 46, accuracy: 98, score: 0, at: 2, sessionId: "b" }, "speed:600:words": { wpm: 99, accuracy: 96, score: 0, at: 3, sessionId: "c" }, "race:x": { wpm: 80, accuracy: 96, score: 0, at: 4, sessionId: "d" } };
    expect(bestSpeed(s.records, 60)?.wpm).toBe(50);
    expect(bestSpeed(s.records, 30)).toBeNull();
  });

  it("lists the newest achievements first and skips unknown ones", () => {
    const s = emptyState(1);
    s.inventory.achievements = { "wpm-20": 100, "wpm-30": 300, "no-such-thing": 400 };
    expect(recentAchievements(s.inventory, 5).map((a) => a.def.id)).toEqual(["wpm-30", "wpm-20"]);
  });

  it("adds up the modes from counted rounds only", () => {
    const totals = modeTotals([session({}), session({ wpm: 60, chars: 300, keystrokes: 300, errors: 0 }), session({ counted: false, wpm: 400 }), session({ mode: "race", variant: "t", wpm: 30 })]);
    const speed = totals.find((m) => m.mode === "speed")!;
    expect(speed.rounds).toBe(2);
    expect(speed.bestWpm).toBe(60);
    expect(speed.avgWpm).toBeCloseTo(50);
    expect(speed.accuracy).toBeCloseTo(((510 - 8) / 510) * 100);
    expect(totals.map((m) => m.mode)).toEqual(["race", "speed"]);
  });

  it("fills in the days nothing was played", () => {
    const filled = fillDays([day("2026-11-02")], "2026-10-31", "2026-11-03");
    expect(filled.map((d) => d.day)).toEqual(["2026-10-31", "2026-11-01", "2026-11-02", "2026-11-03"]);
    expect(filled.map((d) => d.sessions)).toEqual([0, 0, 2, 0]);
  });

  it("sums a span of days by what was typed, not by averaging averages", () => {
    const span = spanOf([day("2026-11-01", { durationMs: 60_000, chars: 100 }), day("2026-11-02", { durationMs: 180_000, chars: 900 }), day("2026-11-09")], "2026-11-01", "2026-11-07");
    expect(span.days).toBe(2);
    expect(span.minutes).toBe(4);
    // 1000 characters in four minutes
    expect(span.wpm).toBe(50);
    expect(spanOf([], "2026-11-01", "2026-11-07")).toMatchObject({ days: 0, wpm: 0, accuracy: 0 });
  });

  it("only compares where there is something on both sides", () => {
    expect(change(42, 40)).toBe(2);
    expect(change(42, 0)).toBeNull();
    expect(change(0, 40)).toBeNull();
    expect(signed(2.04)).toBe("+2.0");
    expect(signed(-1.26)).toBe("-1.3");
    expect(signed(0.01)).toBe("0.0");
    expect(signed(null)).toBe("–");
  });
});
