import { TargetEngine, type Target } from "./engine";
import { comboInfo } from "./progression";
import { int, pick, type Rng } from "./rng";
import { Collector } from "./stats";

/**
 * The rules of Keyboard Defender, without any drawing.
 *
 * Words fall towards the base. The first letter typed locks on to the
 * nearest word that starts with it, and the rest of the word finishes it
 * off. Whatever reaches the base costs a life (or the shield). Waves get
 * denser and faster; every fifth wave is a boss that has to be worn down
 * word by word while its missiles come in. How hard it gets follows how well
 * the player is doing: a clean wave turns it up, lost lives turn it down.
 */

export type EnemyKind = "rock" | "fast" | "ship" | "power" | "boss" | "missile";
export type PowerKind = "shield" | "slow" | "bomb" | "repair";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  power?: PowerKind;
  word: string;
  /** Across the field, 0 to 1, and down it: 0 is the top edge, 1 the base. */
  x: number;
  y: number;
  /** Where it entered, and how far it swings from side to side. */
  x0: number;
  swing: number;
  phase: number;
  /** Share of the field per second. */
  speed: number;
  /** A boss: the words still to come after the one showing, and how many it started with. */
  queue?: string[];
  total?: number;
  bornAt: number;
}

export type DefenderEvent =
  | { type: "spawn"; enemy: Enemy }
  | { type: "hit"; enemy: Enemy; done: boolean }
  | { type: "miss" }
  | { type: "kill"; enemy: Enemy; score: number; bomb?: boolean }
  | { type: "leak"; enemy: Enemy; shielded: boolean }
  | { type: "power"; power: PowerKind; enemy: Enemy }
  | { type: "wave"; wave: number; boss: boolean }
  | { type: "cleared"; wave: number; bonus: number; perfect: boolean; life: boolean }
  | { type: "segment"; enemy: Enemy; left: number }
  | { type: "over"; won: boolean };

export interface DefenderOptions {
  rng: Rng;
  /** Words between two lengths, for the enemies. */
  words: (count: number, min: number, max: number) => string[];
  /** The player's own typing speed in characters a second: the waves are sized to it. */
  cps: number;
  /** The game is won when this wave is cleared (a campaign mission). */
  endWave?: number | null;
  collector?: Collector;
}

export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const SLOW_MS = 6000;
export const SLOW_FACTOR = 0.45;
const INTERMISSION_MS = 2400;
const POWER_WORD: Record<PowerKind, string> = { shield: "shield", slow: "slow", bomb: "bomb", repair: "repair" };
const LETTERS = "abcdefghijklmnopqrstuvwxyz";

/** Shortest and longest word of a wave. */
export function wordRange(wave: number): [number, number] {
  if (wave <= 2) return [2, 4];
  if (wave <= 5) return [3, 5];
  if (wave <= 9) return [3, 7];
  if (wave <= 14) return [4, 8];
  return [4, 10];
}

export class Defender {
  readonly engine: TargetEngine;
  readonly collector: Collector;
  readonly enemies = new Map<number, Enemy>();
  wave = 0;
  lives = START_LIVES;
  shield = false;
  /** Game time until which everything falls slowly. */
  slowUntil = 0;
  score = 0;
  kills = 0;
  bosses = 0;
  powerups = 0;
  /** 0.6 to 1.9: turned up by clean waves, down by lost lives. */
  skill = 1;
  /** Game time in ms: it only runs while the game is played. */
  time = 0;
  over = false;
  won = false;
  phase: "idle" | "wave" | "intermission" = "idle";

  private readonly rng: Rng;
  private readonly source: DefenderOptions["words"];
  private readonly cps: number;
  private readonly endWave: number | null;
  private nextId = 1;
  private toSpawn = 0;
  private nextSpawnAt = 0;
  private interval = 1500;
  private fall = 10;
  private powerAt: number[] = [];
  private spawned = 0;
  private leaked = false;
  private intermissionUntil = 0;
  private lastX = 0.5;
  private pool: string[] = [];
  private poolRange: [number, number] = [0, 0];
  private nextMissileAt = 0;

  constructor(o: DefenderOptions) {
    this.rng = o.rng;
    this.source = o.words;
    this.cps = Math.max(1, o.cps);
    this.endWave = o.endWave ?? null;
    this.collector = o.collector ?? new Collector({ gapCapMs: 2000 });
    this.engine = new TargetEngine(this.collector);
  }

  get slowed(): boolean {
    return this.time < this.slowUntil;
  }

  get boss(): Enemy | undefined {
    for (const e of this.enemies.values()) if (e.kind === "boss") return e;
    return undefined;
  }

  /** The word the player is locked on to, if any. */
  get locked(): Enemy | undefined {
    return this.engine.locked != null ? this.enemies.get(this.engine.locked) : undefined;
  }

  /** How many letters of an enemy's word are typed. */
  typed(id: number): number {
    return this.engine.get(id)?.typed ?? 0;
  }

  // ------------------------------------------------------------------ words

  private word(min: number, max: number): string {
    if (this.poolRange[0] !== min || this.poolRange[1] !== max || this.pool.length < 6) {
      this.pool = this.source(40, min, max).filter((w) => /^[a-z]+$/.test(w) && w.length >= min && w.length <= max);
      this.poolRange = [min, max];
    }
    const used = this.engine.initials();
    const showing = new Set([...this.enemies.values()].map((e) => e.word));
    // a first letter nobody else on screen is using, so one key is enough to choose
    let i = this.pool.findIndex((w) => !used.has(w[0]) && !showing.has(w));
    if (i < 0) i = this.pool.findIndex((w) => !showing.has(w));
    if (i < 0) {
      const free = Array.from(LETTERS).filter((c) => !used.has(c));
      const first = free.length ? pick(this.rng, free) : pick(this.rng, Array.from(LETTERS));
      return first + Array.from({ length: Math.max(1, min - 1) }, () => pick(this.rng, Array.from("aeiorstn"))).join("");
    }
    return this.pool.splice(i, 1)[0];
  }

  private letters(n: number): string {
    const used = this.engine.initials();
    const free = Array.from("asdfjklghqwertyuiopzxcvbnm").filter((c) => !used.has(c));
    const first = free.length ? pick(this.rng, free) : pick(this.rng, Array.from(LETTERS));
    return first + Array.from({ length: n - 1 }, () => pick(this.rng, Array.from("asdfjkl"))).join("");
  }

  // ------------------------------------------------------------------ spawning

  private add(e: Omit<Enemy, "id" | "bornAt" | "x0" | "phase"> & { phase?: number }): Enemy {
    const enemy: Enemy = { ...e, id: this.nextId++, bornAt: this.time, x0: e.x, phase: e.phase ?? this.rng() * Math.PI * 2 };
    this.enemies.set(enemy.id, enemy);
    this.engine.add(enemy.id, enemy.word);
    return enemy;
  }

  private column(): number {
    let x = 0.5;
    for (let i = 0; i < 6; i++) {
      x = 0.09 + this.rng() * 0.82;
      if (Math.abs(x - this.lastX) > 0.16) break;
    }
    this.lastX = x;
    return x;
  }

  private spawn(y = -0.03): Enemy {
    const [min, max] = wordRange(this.wave);
    const speed = 1 / this.fall;
    this.spawned++;
    if (this.powerAt.includes(this.spawned)) {
      const kinds: PowerKind[] = ["slow", "bomb"];
      if (!this.shield) kinds.push("shield", "shield");
      if (this.lives < START_LIVES) kinds.push("repair", "repair");
      const power = pick(this.rng, kinds);
      return this.add({ kind: "power", power, word: POWER_WORD[power], x: this.column(), y, swing: 0.03, speed: speed * 0.9 });
    }
    const roll = this.rng();
    if (this.wave >= 3 && roll < 0.2) return this.add({ kind: "fast", word: this.word(2, 3), x: this.column(), y, swing: 0, speed: speed * 1.7 });
    if (this.wave >= 5 && roll < 0.42) return this.add({ kind: "ship", word: this.word(min, max), x: this.column(), y, swing: 0.09, speed: speed * 0.92 });
    return this.add({ kind: "rock", word: this.word(min, max), x: this.column(), y, swing: 0.015, speed });
  }

  /** Something to aim at before the first key: two words waiting at the top of the field. */
  prepare(): DefenderEvent[] {
    if (this.wave > 0) return [];
    this.beginWave();
    const a = this.spawn(0.1);
    const b = this.spawn(0.2);
    this.toSpawn = Math.max(0, this.toSpawn - 2);
    return [
      { type: "wave", wave: this.wave, boss: false },
      { type: "spawn", enemy: a },
      { type: "spawn", enemy: b },
    ];
  }

  private beginWave(): void {
    this.wave++;
    this.phase = "wave";
    this.leaked = false;
    this.spawned = 0;
    const [min, max] = wordRange(this.wave);
    const load = Math.min(0.95, 0.42 + this.wave * 0.045) * this.skill;
    this.interval = Math.max(380, Math.min(2600, ((min + max) / 2 / (this.cps * load)) * 1000));
    this.fall = Math.max(4.2, Math.min(11, 11 - this.wave * 0.35)) / Math.sqrt(this.skill);
    this.nextSpawnAt = this.time + 400;
    if (this.wave % 5 === 0) {
      // a boss: no ordinary enemies, only its missiles
      this.toSpawn = 0;
      const count = 3 + Math.floor(this.wave / 5);
      const words = this.source(count + 4, 6, 10).filter((w) => /^[a-z]+$/.test(w)).slice(0, count);
      while (words.length < count) words.push(this.letters(7));
      this.add({ kind: "boss", word: words[0], queue: words.slice(1), total: words.length, x: 0.5, y: -0.2, swing: 0.2, speed: 0.12, phase: 0 });
      this.nextMissileAt = this.time + 3200;
      this.powerAt = [];
    } else {
      this.toSpawn = Math.min(26, 6 + this.wave);
      this.powerAt = this.wave >= 2 ? [int(this.rng, 3, Math.max(3, this.toSpawn - 1))] : [];
      if (this.wave >= 8) this.powerAt.push(int(this.rng, 2, this.toSpawn - 1));
    }
  }

  // ------------------------------------------------------------------ time

  /** Move the game on by `dt` ms. */
  step(dt: number): DefenderEvent[] {
    const events: DefenderEvent[] = [];
    if (this.over || dt <= 0) return events;
    this.time += dt;
    const flow = this.slowed ? SLOW_FACTOR : 1;

    if (this.phase === "idle") {
      this.beginWave();
      events.push({ type: "wave", wave: this.wave, boss: this.wave % 5 === 0 });
    } else if (this.phase === "intermission" && this.time >= this.intermissionUntil) {
      this.beginWave();
      events.push({ type: "wave", wave: this.wave, boss: this.wave % 5 === 0 });
    }

    if (this.phase === "wave") {
      if (this.toSpawn > 0 && this.time >= this.nextSpawnAt) {
        this.toSpawn--;
        // spawning slows down with everything else
        this.nextSpawnAt = this.time + (this.interval * (0.75 + this.rng() * 0.5)) / flow;
        events.push({ type: "spawn", enemy: this.spawn() });
      }
      const boss = this.boss;
      if (boss && boss.y >= 0.2 && this.time >= this.nextMissileAt) {
        this.nextMissileAt = this.time + Math.max(1100, 2600 - this.wave * 40) / (flow * this.skill);
        const missile = this.add({ kind: "missile", word: this.letters(this.wave >= 15 ? 3 : 2), x: Math.max(0.08, Math.min(0.92, boss.x + (this.rng() - 0.5) * 0.5)), y: boss.y + 0.08, swing: 0, speed: 1 / Math.max(3.4, this.fall * 0.55) });
        events.push({ type: "spawn", enemy: missile });
      }
    }

    for (const e of [...this.enemies.values()]) {
      if (e.kind === "boss") {
        // it comes down to its post and stays there, swaying
        e.y = Math.min(0.22, e.y + (e.speed * dt * flow) / 1000);
        e.x = 0.5 + Math.sin((this.time - e.bornAt) / 2400) * e.swing;
        continue;
      }
      e.y += (e.speed * dt * flow) / 1000;
      if (e.swing) e.x = Math.max(0.05, Math.min(0.95, e.x0 + Math.sin((this.time - e.bornAt) / 900 + e.phase) * e.swing));
      if (e.y >= 1) {
        this.enemies.delete(e.id);
        this.engine.remove(e.id);
        if (e.kind === "power") continue;
        this.leaked = true;
        this.collector.breakCombo();
        if (this.shield) {
          this.shield = false;
          events.push({ type: "leak", enemy: e, shielded: true });
        } else {
          this.lives--;
          events.push({ type: "leak", enemy: e, shielded: false });
          if (this.lives <= 0) {
            this.over = true;
            events.push({ type: "over", won: false });
            return events;
          }
        }
      }
    }

    if (this.phase === "wave" && this.toSpawn === 0 && !this.hostile()) this.clearWave(events);
    return events;
  }

  /** Anything left that still has to be dealt with (a power-up drifting down does not hold up the wave). */
  private hostile(): boolean {
    for (const e of this.enemies.values()) if (e.kind !== "power") return true;
    return false;
  }

  private clearWave(events: DefenderEvent[]): void {
    const boss = this.wave % 5 === 0;
    const perfect = !this.leaked;
    const bonus = 50 * this.wave + (perfect ? 25 * this.wave : 0);
    this.score += bonus;
    this.skill = Math.max(0.6, Math.min(1.9, this.skill + (perfect ? 0.06 : -0.09)));
    let life = false;
    if (boss && this.lives < MAX_LIVES) {
      this.lives++;
      life = true;
    }
    events.push({ type: "cleared", wave: this.wave, bonus, perfect, life });
    if (this.endWave != null && this.wave >= this.endWave) {
      this.over = true;
      this.won = true;
      events.push({ type: "over", won: true });
      return;
    }
    this.phase = "intermission";
    this.intermissionUntil = this.time + INTERMISSION_MS;
  }

  // ------------------------------------------------------------------ keys

  private nearest = (candidates: Target[]): Target => {
    let best = candidates[0];
    let bestY = -Infinity;
    for (const c of candidates) {
      const y = this.enemies.get(c.id)?.y ?? -1;
      if (y > bestY) {
        bestY = y;
        best = c;
      }
    }
    return best;
  };

  private destroy(e: Enemy, events: DefenderEvent[], bomb = false): void {
    this.enemies.delete(e.id);
    this.engine.remove(e.id);
    const mult = bomb ? 1 : comboInfo(this.collector.combo).mult;
    const score = Math.round(e.word.length * 10 * mult * (e.kind === "fast" ? 1.5 : 1));
    this.score += score;
    this.kills++;
    events.push({ type: "kill", enemy: e, score, bomb });
  }

  /** The boss loses the word it is showing: the next one comes up, or it is destroyed. */
  private segment(boss: Enemy, events: DefenderEvent[]): void {
    const next = boss.queue?.shift();
    if (next) {
      boss.word = next;
      this.engine.remove(boss.id);
      this.engine.add(boss.id, next);
      this.score += 150;
      events.push({ type: "segment", enemy: boss, left: (boss.queue?.length ?? 0) + 1 });
      return;
    }
    this.enemies.delete(boss.id);
    this.engine.remove(boss.id);
    const score = 500 + 100 * Math.floor(this.wave / 5);
    this.score += score;
    this.kills++;
    this.bosses++;
    events.push({ type: "kill", enemy: boss, score });
  }

  private usePower(e: Enemy, events: DefenderEvent[]): void {
    this.powerups++;
    events.push({ type: "power", power: e.power!, enemy: e });
    switch (e.power) {
      case "shield":
        this.shield = true;
        break;
      case "slow":
        this.slowUntil = this.time + SLOW_MS;
        break;
      case "repair":
        this.lives = Math.min(MAX_LIVES, this.lives + 1);
        break;
      case "bomb":
        for (const other of [...this.enemies.values()]) {
          if (other.kind === "boss") this.segment(other, events);
          else if (other.kind !== "power") this.destroy(other, events, true);
        }
        break;
    }
  }

  /** One key press. `now` is the steady clock the statistics are timed with. */
  key(key: string, now: number): DefenderEvent[] {
    const events: DefenderEvent[] = [];
    // a space or Enter after a word is habit, not a mistake
    if (this.over || key === " " || key === "Enter") return events;
    const out = this.engine.press(key.length === 1 ? key.toLowerCase() : key, now, this.nearest);
    if (out.kind === "miss") {
      events.push({ type: "miss" });
      return events;
    }
    if (out.kind !== "hit") return events;
    const e = this.enemies.get(out.id);
    if (!e) return events;
    events.push({ type: "hit", enemy: e, done: out.done });
    if (!out.done) return events;
    if (e.kind === "boss") {
      // the engine has let go of the finished word: the boss shows its next one
      this.segment(e, events);
    } else if (e.kind === "power") {
      this.enemies.delete(e.id);
      this.usePower(e, events);
    } else this.destroy(e, events);
    if (this.phase === "wave" && this.toSpawn === 0 && !this.hostile() && !this.over) this.clearWave(events);
    return events;
  }
}
