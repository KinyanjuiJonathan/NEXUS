import { describe, expect, it } from "vitest";
import { estimateSeconds } from "../spec";
import type { DayTotals } from "../types";
import { BREAKS, CERTS, RIVALS, breakFor, certPassed, fixedField, ladder, planBreak, raceField, seasonDue, seasonOf } from "./plans";
import { seeded } from "./rng";
import { emptyState } from "./state";

const state = () => emptyState(1_700_000_000_000);
const day = (d: string, minutes: number, accuracy = 97): DayTotals => ({ day: d, sessions: 3, durationMs: minutes * 60_000, chars: 1000, keystrokes: 1000, errors: Math.round(1000 * (1 - accuracy / 100)), words: 200, bestWpm: 40, avgWpm: 35, accuracy, xp: 100 });

describe("practice sized to the time there is", () => {
  it("picks the session that fits", () => {
    expect(breakFor(0.4)).toBe("micro");
    expect(breakFor(1)).toBe("quick");
    expect(breakFor(3)).toBe("mini");
    expect(breakFor(5)).toBe("standard");
    expect(breakFor(25)).toBe("extended");
    expect(breakFor(Number.NaN)).toBe("micro");
  });

  it("plans rounds that fit their length", () => {
    for (const def of BREAKS) {
      const plan = planBreak(def.kind, state(), [], seeded(def.kind));
      if (def.kind === "free") {
        expect(plan.rounds).toHaveLength(0);
        continue;
      }
      expect(plan.rounds.length).toBeGreaterThan(0);
      expect(plan.summary.length).toBeGreaterThan(10);
      const seconds = plan.rounds.reduce((n, r) => n + estimateSeconds(r, 30), 0);
      // never much longer than what was asked for
      expect(seconds).toBeLessThanOrEqual(def.minutes * 60 * 1.6 + 45);
    }
    expect(planBreak("extended", state(), [], seeded(1)).rounds.length).toBeGreaterThanOrEqual(3);
  });

  it("gives the same plan for the same seed, and variety across seeds", () => {
    const a = planBreak("mini", state(), [], seeded("x"));
    const b = planBreak("mini", state(), [], seeded("x"));
    expect(a).toEqual(b);
    const kinds = new Set(Array.from({ length: 30 }, (_, i) => planBreak("mini", state(), [], seeded(i)).rounds[0].mode));
    expect(kinds.size).toBeGreaterThan(1);
  });
});

describe("certificates", () => {
  it("take the speed and the accuracy, for the whole test", () => {
    const c = CERTS.find((x) => x.id === "cert-40")!;
    expect(certPassed(c, 40, 95, true)).toBe(true);
    expect(certPassed(c, 39.9, 99, true)).toBe(false);
    expect(certPassed(c, 60, 94.9, true)).toBe(false);
    expect(certPassed(c, 60, 99, false)).toBe(false);
  });

  it("get harder in order of speed", () => {
    const speeds = CERTS.filter((c) => c.kind === "sentences" && c.id !== "cert-precision").map((c) => c.wpm);
    expect([...speeds].sort((a, b) => a - b)).toEqual(speeds);
    expect(new Set(CERTS.map((c) => c.id)).size).toBe(CERTS.length);
  });
});

describe("rivals", () => {
  it("are a ladder from slow to fast", () => {
    const speeds = RIVALS.map((r) => r.wpm);
    expect([...speeds].sort((a, b) => a - b)).toEqual(speeds);
    expect(ladder(0).every((r) => !r.beaten)).toBe(true);
    expect(ladder(45).filter((r) => r.beaten).map((r) => r.rival.wpm)).toEqual(speeds.filter((s) => s <= 45));
    expect(ladder(500).every((r) => r.beaten)).toBe(true);
  });

  it("field a race around the player's own speed", () => {
    const easy = raceField("easy", 3, 40, seeded(1));
    const hard = raceField("hard", 3, 40, seeded(1));
    expect(easy).toHaveLength(3);
    expect(Math.max(...easy.map((r) => r.wpm))).toBeLessThan(40);
    expect(Math.max(...hard.map((r) => r.wpm))).toBeGreaterThan(40);
    expect(new Set(easy.map((r) => r.id)).size).toBe(3);
    const adaptive = raceField("adaptive", 5, 40, seeded(2));
    expect(adaptive.some((r) => r.wpm < 40) && adaptive.some((r) => r.wpm >= 40)).toBe(true);
    // a beginner still gets rivals that move
    expect(raceField("normal", 2, 0, seeded(3)).every((r) => r.wpm >= 8)).toBe(true);
  });

  it("uses fixed speeds for a campaign race, with the boss last", () => {
    const f = fixedField([30, 40, 50], "Vanta");
    expect(f.map((r) => r.wpm)).toEqual([30, 40, 50]);
    expect(f[2].name).toBe("Vanta");
    expect(new Set(f.map((r) => r.id)).size).toBe(3);
  });
});

describe("the monthly season", () => {
  it("is made from the month and the player's own goal", () => {
    const s = state();
    const a = seasonOf("2026-11-10", [], s.inventory, 10, 5);
    const b = seasonOf("2026-11-25", [], s.inventory, 10, 5);
    expect(a.id).toBe("2026-11");
    expect(a.ends).toBe("2026-11-30");
    // the same all month
    expect(a.tiers.map((t) => t.need)).toEqual(b.tiers.map((t) => t.need));
    expect(seasonOf("2026-12-01", [], s.inventory, 10, 5).name).not.toBe(a.name);
    // a bigger daily goal asks for more minutes
    expect(seasonOf("2026-11-10", [], s.inventory, 30, 5).tiers[1].need).toBeGreaterThan(a.tiers[1].need);
  });

  it("counts only this month, and hands out tiers in order", () => {
    const s = state();
    const days = [day("2026-10-30", 60), ...Array.from({ length: 20 }, (_, i) => day(`2026-11-${String(i + 1).padStart(2, "0")}`, 30))];
    const season = seasonOf("2026-11-22", days, s.inventory, 10, 5);
    expect(season.tiers[0].have).toBe(season.tiers[0].need);
    expect(season.tiers.every((t) => t.done)).toBe(true);
    expect(seasonDue(season).map((t) => t.n)).toEqual([1, 2, 3]);
    const claimed = seasonOf("2026-11-22", days, { ...s.inventory, seasons: { "2026-11": { tiers: 2, at: 1 } } }, 10, 5);
    expect(seasonDue(claimed).map((t) => t.n)).toEqual([3]);
    const early = seasonOf("2026-11-03", days.slice(0, 3), s.inventory, 10, 5);
    expect(seasonDue(early)).toHaveLength(0);
  });
});
