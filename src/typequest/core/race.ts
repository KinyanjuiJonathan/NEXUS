import type { Ghost } from "../types";
import type { Racer } from "./plans";
import type { Rng } from "./rng";

/**
 * The rules of a race, without any drawing.
 *
 * The track is measured in characters. Every correct character moves the
 * car forward by the current momentum: typing cleanly builds momentum up to
 * full speed, a mistake knocks some of it off. Five words in a row without a
 * mistake light the nitro for a few seconds. The other cars drive at their
 * own typing speed, a little faster and slower as they go.
 */

export const NITRO_WORDS = 5;
export const NITRO_MS = 6000;
export const NITRO_BOOST = 1.35;
export const MOMENTUM_MIN = 0.6;
export const MOMENTUM_START = 0.8;
export const MOMENTUM_GAIN = 0.012;
export const MOMENTUM_LOSS = 0.08;
export const GHOST_STEP_MS = 500;

export interface RaceRival {
  racer: Racer;
  /** Characters covered. */
  d: number;
  /** Race time at which it crossed the line. */
  finishedAt: number | null;
  /** How long it takes to get going, and how its pace rises and falls. */
  delay: number;
  phase: number;
  period: number;
}

export class Race {
  readonly distance: number;
  readonly rivals: RaceRival[];
  dist = 0;
  momentum = MOMENTUM_START;
  /** Clean words in a row towards the next nitro. */
  streak = 0;
  nitroUntil = 0;
  nitros = 0;
  /** Race time in ms: it stands still while the round is paused. */
  time = 0;
  finishedAt: number | null = null;
  /** Share of the track covered at every half second, for the ghost. */
  readonly marks: number[] = [];

  constructor(distance: number, racers: Racer[], rng: Rng) {
    this.distance = Math.max(20, distance);
    this.rivals = racers.map((racer) => ({ racer, d: 0, finishedAt: null, delay: 250 + rng() * 450, phase: rng() * Math.PI * 2, period: 7000 + rng() * 9000 }));
  }

  get nitro(): boolean {
    return this.time < this.nitroUntil;
  }

  /** 0 to 1: how much of the nitro is left. */
  get nitroLeft(): number {
    return Math.max(0, Math.min(1, (this.nitroUntil - this.time) / NITRO_MS));
  }

  get finished(): boolean {
    return this.finishedAt != null;
  }

  get progress(): number {
    return Math.min(1, this.dist / this.distance);
  }

  /** Place right now; after the finish, the place the race ended in. */
  get place(): number {
    if (this.finishedAt != null) return 1 + this.rivals.filter((r) => r.finishedAt != null && r.finishedAt <= this.finishedAt!).length;
    return 1 + this.rivals.filter((r) => r.d > this.dist).length;
  }

  /** A correct character. `word` is given when it finished a word. Returns true when it lit the nitro. */
  correct(word: { clean: boolean } | null): boolean {
    if (this.finishedAt != null) return false;
    this.dist += this.momentum * (this.nitro ? NITRO_BOOST : 1);
    this.momentum = Math.min(1, this.momentum + MOMENTUM_GAIN);
    let lit = false;
    if (word) {
      this.streak = word.clean ? this.streak + 1 : 0;
      if (this.streak >= NITRO_WORDS) {
        this.streak = 0;
        // lighting it again while it burns adds a full burn from now
        this.nitroUntil = this.time + NITRO_MS;
        this.nitros++;
        lit = true;
      }
    }
    if (this.dist >= this.distance) {
      this.dist = this.distance;
      this.finishedAt = this.time;
    }
    return lit;
  }

  /** A wrong key: momentum is lost and the run of clean words starts again. */
  wrong(): void {
    if (this.finishedAt != null) return;
    this.momentum = Math.max(MOMENTUM_MIN, this.momentum - MOMENTUM_LOSS);
    this.streak = 0;
  }

  /** Characters per second of a rival at race time `t`. */
  private pace(r: RaceRival, t: number): number {
    if (t < r.delay) return 0;
    const base = (r.racer.wpm * 5) / 60;
    return base * (1 + (1 - r.racer.steady) * 1.2 * Math.sin((t / r.period) * Math.PI * 2 + r.phase));
  }

  /** Move the race on to `t` ms of race time. */
  step(t: number): void {
    if (t <= this.time) return;
    // in small steps, so a long frame cannot skip a finish
    let at = this.time;
    while (at < t) {
      const next = Math.min(t, at + 50);
      for (const r of this.rivals) {
        if (r.finishedAt != null) continue;
        r.d += (this.pace(r, at) * (next - at)) / 1000;
        if (r.d >= this.distance) {
          r.d = this.distance;
          r.finishedAt = next;
        }
      }
      at = next;
    }
    this.time = t;
    if (this.finishedAt == null) while (this.marks.length * GHOST_STEP_MS <= t && this.marks.length < 2400) this.marks.push(this.progress);
  }

  /** The run as a ghost for the next race on this track. */
  ghost(at: number, wpm: number): Ghost | null {
    if (this.finishedAt == null) return null;
    return { at, wpm, timeMs: Math.round(this.finishedAt), marks: [...this.marks, 1], stepMs: GHOST_STEP_MS };
  }
}

/** Share of the track a ghost had covered at race time `t`. */
export function ghostShare(ghost: Ghost, t: number): number {
  if (t >= ghost.timeMs) return 1;
  const i = t / ghost.stepMs;
  const a = ghost.marks[Math.floor(i)] ?? 1;
  const b = ghost.marks[Math.floor(i) + 1] ?? 1;
  return Math.min(1, a + (b - a) * (i - Math.floor(i)));
}

/** Length of each track in characters: the later ones are longer. A track always has the same length, so a ghost is a fair opponent. */
const TRACK_LENGTH: Record<string, number> = { "track:neon-coast": 200, "track:midnight-city": 250, "track:crystal-canyon": 300, "track:solar-flats": 360, "track:aurora-ridge": 420, "track:deep-orbit": 500 };

export const trackLength = (trackId: string): number => TRACK_LENGTH[trackId] ?? 260;
