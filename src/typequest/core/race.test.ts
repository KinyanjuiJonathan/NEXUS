import { describe, expect, it } from "vitest";
import { fixedField } from "./plans";
import { ghostShare, MOMENTUM_MIN, MOMENTUM_START, NITRO_BOOST, NITRO_MS, Race, trackLength } from "./race";
import { seeded } from "./rng";

const clean = { clean: true };

describe("race", () => {
  it("builds momentum with correct keys and loses it with mistakes", () => {
    const r = new Race(500, [], seeded(1));
    expect(r.momentum).toBe(MOMENTUM_START);
    r.correct(null);
    expect(r.dist).toBeCloseTo(MOMENTUM_START);
    for (let i = 0; i < 40; i++) r.correct(null);
    expect(r.momentum).toBe(1);
    const before = r.dist;
    r.correct(null);
    expect(r.dist - before).toBeCloseTo(1);
    for (let i = 0; i < 20; i++) r.wrong();
    expect(r.momentum).toBe(MOMENTUM_MIN);
  });

  it("lights the nitro after five clean words in a row, and a mistake starts the count again", () => {
    const r = new Race(900, [], seeded(1));
    for (let i = 0; i < 4; i++) expect(r.correct(clean)).toBe(false);
    r.wrong();
    for (let i = 0; i < 4; i++) expect(r.correct(clean)).toBe(false);
    expect(r.correct({ clean: false })).toBe(false);
    for (let i = 0; i < 4; i++) r.correct(clean);
    expect(r.nitro).toBe(false);
    expect(r.correct(clean)).toBe(true);
    expect(r.nitro).toBe(true);
    expect(r.nitros).toBe(1);
    r.momentum = 1;
    const before = r.dist;
    r.correct(null);
    expect(r.dist - before).toBeCloseTo(NITRO_BOOST);
    r.step(NITRO_MS + 1);
    expect(r.nitro).toBe(false);
  });

  it("drives the rivals at their typing speed", () => {
    const field = fixedField([30, 60]);
    const r = new Race(100000, field, seeded(7));
    r.step(60_000);
    // 30 WPM is 150 characters a minute, give or take their start and their unevenness
    expect(r.rivals[0].d).toBeGreaterThan(125);
    expect(r.rivals[0].d).toBeLessThan(175);
    expect(r.rivals[1].d).toBeGreaterThan(260);
    expect(r.rivals[1].d).toBeLessThan(340);
  });

  it("places the player by who crossed the line first", () => {
    const r = new Race(50, fixedField([600, 6]), seeded(3));
    r.step(2000);
    expect(r.rivals[0].finishedAt).not.toBeNull();
    // standing on the grid, both are ahead
    expect(r.place).toBe(3);
    for (let i = 0; i < 80 && !r.finished; i++) r.correct(null);
    expect(r.finished).toBe(true);
    expect(r.place).toBe(2);
    // the slow car finishing later does not change the result
    r.step(600_000);
    expect(r.place).toBe(2);
  });

  it("records a ghost that can be replayed", () => {
    const r = new Race(60, [], seeded(1));
    for (let t = 100; t <= 3000 && !r.finished; t += 100) {
      r.step(t);
      for (let i = 0; i < 3; i++) r.correct(null);
    }
    const g = r.ghost(1, 40)!;
    expect(g.timeMs).toBeGreaterThan(0);
    expect(ghostShare(g, 0)).toBe(0);
    expect(ghostShare(g, g.timeMs)).toBe(1);
    const mid = ghostShare(g, g.timeMs / 2);
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
    expect(new Race(60, [], seeded(1)).ghost(1, 40)).toBeNull();
  });

  it("gives every track a fixed length", () => {
    expect(trackLength("track:neon-coast")).toBe(200);
    expect(trackLength("track:deep-orbit")).toBeGreaterThan(trackLength("track:neon-coast"));
    expect(trackLength("track:unknown")).toBe(260);
  });
});
