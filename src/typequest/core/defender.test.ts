import { describe, expect, it } from "vitest";
import { Defender, START_LIVES, wordRange, type DefenderEvent, type Enemy } from "./defender";
import { seeded } from "./rng";

const BANK = ["apple", "bread", "cloud", "dream", "eagle", "flame", "grape", "house", "ivory", "joker", "knife", "lemon", "mango", "night", "ocean", "piano", "queen", "river", "stone", "tiger", "uncle", "vivid", "water", "xenon", "young", "zebra", "an", "be", "cat", "dog", "egg", "fig", "gum", "hat", "ink", "jam", "kit", "log", "map", "nut", "oak", "pen", "rug", "sun", "tea", "urn", "van", "wax", "yak", "zip", "absolute", "building", "calendar", "database", "elephant", "festival", "graphics", "hospital"];

function game(endWave: number | null = null) {
  const rng = seeded(11);
  const d = new Defender({
    rng,
    cps: 4,
    endWave,
    words: (count, min, max) => {
      const fit = BANK.filter((w) => w.length >= min && w.length <= max);
      return Array.from({ length: count }, (_, i) => fit[(i * 7 + Math.floor(rng() * fit.length)) % fit.length]);
    },
  });
  return d;
}

let clock = 0;
function type(d: Defender, word: string): DefenderEvent[] {
  const out: DefenderEvent[] = [];
  for (const ch of word) out.push(...d.key(ch, (clock += 120)));
  return out;
}

/** Type every enemy on the field, nearest first, until the wave is cleared or `ms` of game time have gone. */
function playWave(d: Defender, ms = 120_000): DefenderEvent[] {
  const events: DefenderEvent[] = [];
  for (let t = 0; t < ms && !d.over; t += 100) {
    events.push(...d.step(100));
    const targets = [...d.enemies.values()].filter((e) => e.kind !== "power").sort((a, b) => b.y - a.y);
    if (targets[0]) events.push(...type(d, targets[0].word.slice(d.typed(targets[0].id))));
    if (events.some((e) => e.type === "cleared")) break;
  }
  return events;
}

describe("keyboard defender", () => {
  it("starts with two words to aim at, with different first letters", () => {
    const d = game();
    const events = d.prepare();
    expect(d.wave).toBe(1);
    const spawned = events.filter((e): e is Extract<DefenderEvent, { type: "spawn" }> => e.type === "spawn").map((e) => e.enemy);
    expect(spawned).toHaveLength(2);
    expect(spawned[0].word[0]).not.toBe(spawned[1].word[0]);
    expect(d.prepare()).toHaveLength(0);
  });

  it("destroys a word that is typed and scores it", () => {
    const d = game();
    d.prepare();
    const target = [...d.enemies.values()][0];
    const events = type(d, target.word);
    expect(events.filter((e) => e.type === "hit")).toHaveLength(target.word.length);
    expect(events.some((e) => e.type === "kill")).toBe(true);
    expect(d.enemies.has(target.id)).toBe(false);
    expect(d.kills).toBe(1);
    expect(d.score).toBeGreaterThan(0);
    expect(d.collector.errors).toBe(0);
  });

  it("counts a key that fits nothing as a mistake, but not a space", () => {
    const d = game();
    d.prepare();
    const used = d.engine.initials();
    const free = Array.from("abcdefghijklmnopqrstuvwxyz").find((c) => !used.has(c))!;
    expect(d.key(" ", 1)).toHaveLength(0);
    expect(d.collector.errors).toBe(0);
    expect(d.key(free, 2)).toEqual([{ type: "miss" }]);
    expect(d.collector.errors).toBe(1);
  });

  it("takes a life for what gets through, and the shield takes the hit instead", () => {
    const d = game();
    d.prepare();
    const first: Enemy = [...d.enemies.values()].sort((a, b) => b.y - a.y)[0];
    let events: DefenderEvent[] = [];
    for (let t = 0; t < 30_000 && d.enemies.has(first.id); t += 100) events = events.concat(d.step(100));
    expect(events.some((e) => e.type === "leak" && !e.shielded)).toBe(true);
    expect(d.lives).toBe(START_LIVES - 1);

    const s = game();
    s.prepare();
    s.shield = true;
    const leak: Enemy = [...s.enemies.values()].sort((a, b) => b.y - a.y)[0];
    for (let t = 0; t < 30_000 && s.enemies.has(leak.id); t += 100) s.step(100);
    expect(s.lives).toBe(START_LIVES);
    expect(s.shield).toBe(false);
  });

  it("ends when the last life is lost", () => {
    const d = game();
    d.prepare();
    let over = false;
    for (let t = 0; t < 600_000 && !over; t += 100) over = d.step(100).some((e) => e.type === "over");
    expect(over).toBe(true);
    expect(d.over).toBe(true);
    expect(d.won).toBe(false);
    expect(d.lives).toBe(0);
    expect(d.step(100)).toHaveLength(0);
  });

  it("moves on wave by wave, and gets harder after a clean one", () => {
    const d = game();
    d.prepare();
    const first = playWave(d);
    const cleared = first.find((e): e is Extract<DefenderEvent, { type: "cleared" }> => e.type === "cleared");
    expect(cleared?.wave).toBe(1);
    expect(cleared?.perfect).toBe(true);
    expect(d.skill).toBeGreaterThan(1);
    const second = playWave(d);
    expect(second.some((e) => e.type === "wave" && e.wave === 2)).toBe(true);
    expect(d.wave).toBe(2);
  });

  it("wins a campaign mission when its last wave is cleared", () => {
    const d = game(2);
    d.prepare();
    playWave(d);
    const events = playWave(d);
    expect(events.some((e) => e.type === "over" && e.won)).toBe(true);
    expect(d.won).toBe(true);
  });

  it("sends a boss on every fifth wave that falls word by word and gives a life back", () => {
    const d = game();
    d.prepare();
    for (let i = 0; i < 4; i++) playWave(d);
    expect(d.wave).toBe(4);
    d.lives = 2;
    let events: DefenderEvent[] = [];
    for (let t = 0; t < 4000; t += 100) events = events.concat(d.step(100));
    expect(d.wave).toBe(5);
    const boss = d.boss!;
    expect(boss.total).toBe(4);
    events = playWave(d);
    expect(events.filter((e) => e.type === "segment")).toHaveLength(3);
    expect(d.bosses).toBe(1);
    expect(events.some((e) => e.type === "cleared" && e.life)).toBe(true);
    expect(d.lives).toBe(3);
  });

  it("applies power-ups", () => {
    const d = game();
    d.prepare();
    const power = (kind: "shield" | "slow" | "bomb" | "repair") => {
      const id = 9000 + d.powerups;
      const e: Enemy = { id, kind: "power", power: kind, word: `q${kind}`, x: 0.5, x0: 0.5, y: 0.3, swing: 0, phase: 0, speed: 0.01, bornAt: 0 };
      d.enemies.set(id, e);
      d.engine.add(id, e.word);
      return type(d, e.word);
    };
    power("shield");
    expect(d.shield).toBe(true);
    power("slow");
    expect(d.slowed).toBe(true);
    d.lives = 1;
    power("repair");
    expect(d.lives).toBe(2);
    const before = [...d.enemies.values()].filter((e) => e.kind !== "power").length;
    expect(before).toBeGreaterThan(0);
    const events = power("bomb");
    expect(events.filter((e) => e.type === "kill" && e.bomb)).toHaveLength(before);
    expect(d.powerups).toBe(4);
  });

  it("uses longer words in later waves", () => {
    expect(wordRange(1)).toEqual([2, 4]);
    expect(wordRange(20)[1]).toBeGreaterThan(wordRange(3)[1]);
  });
});
