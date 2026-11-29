import { sfx } from "./sfx";

/**
 * Background music, generated as it plays: slow chords for the menus and for
 * Zen mode, with a light pulse added for the action modes. A handful of
 * oscillators, scheduled a little ahead of time; it stops completely when it
 * is switched off or the window is not in front.
 */

export type Mood = "menu" | "drive" | "battle" | "zen" | "hack" | "story";

/** Chords as semitones above the root, four per mood, played in order. */
const CHORDS: Record<Mood, { root: number; chords: number[][]; bar: number; pulse: boolean; wave: OscillatorType }> = {
  menu: { root: 110, chords: [[0, 7, 12, 16], [5, 12, 17, 21], [-3, 4, 9, 12], [-5, 2, 7, 11]], bar: 6, pulse: false, wave: "sine" },
  zen: { root: 98, chords: [[0, 7, 14, 16], [5, 12, 16, 19], [-2, 5, 10, 14], [3, 10, 14, 19]], bar: 9, pulse: false, wave: "sine" },
  story: { root: 104, chords: [[0, 7, 12, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [-5, 2, 7, 10]], bar: 7, pulse: false, wave: "triangle" },
  drive: { root: 110, chords: [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 10, 15, 19], [-2, 5, 10, 14]], bar: 3.2, pulse: true, wave: "sawtooth" },
  battle: { root: 98, chords: [[0, 7, 12, 15], [0, 8, 12, 17], [-2, 5, 10, 14], [-4, 3, 8, 12]], bar: 3.6, pulse: true, wave: "square" },
  hack: { root: 92, chords: [[0, 7, 10, 15], [0, 5, 10, 14], [-2, 5, 8, 14], [-5, 2, 7, 10]], bar: 4, pulse: true, wave: "triangle" },
};

class Music {
  private mood: Mood | null = null;
  private on = false;
  private volume = 0.35;
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBar = 0;
  private bar = 0;

  configure(o: { enabled: boolean; volume: number }): void {
    this.on = o.enabled;
    this.volume = o.volume;
    if (this.gain) this.gain.gain.setTargetAtTime(this.level(), this.gain.context.currentTime, 0.3);
    if (!this.on) this.stop();
    else if (this.mood) this.play(this.mood);
  }

  private level(): number {
    return this.on ? this.volume * 0.16 : 0;
  }

  /** Start (or change to) the music for a mood. Does nothing while music is off or sound has not been woken. */
  play(mood: Mood): void {
    const changed = mood !== this.mood;
    this.mood = mood;
    const ctx = sfx.context;
    if (!this.on || !ctx || ctx.state !== "running") return;
    if (!this.gain) {
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      this.filter = ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 900;
      this.filter.connect(this.gain).connect(ctx.destination);
    }
    this.gain.gain.setTargetAtTime(this.level(), ctx.currentTime, 0.6);
    if (this.timer && !changed) return;
    if (this.timer) clearInterval(this.timer);
    this.nextBar = ctx.currentTime + 0.1;
    this.bar = 0;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 500);
  }

  /** Fade out and stop scheduling. */
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.gain) this.gain.gain.setTargetAtTime(0, this.gain.context.currentTime, 0.25);
  }

  /** Quieter while a round is paused or the window is not in front. */
  duck(down: boolean): void {
    if (this.gain) this.gain.gain.setTargetAtTime(down ? 0 : this.level(), this.gain.context.currentTime, 0.2);
  }

  private schedule(): void {
    const ctx = sfx.context;
    if (!ctx || !this.mood || !this.filter) return;
    const m = CHORDS[this.mood];
    // keep about a bar and a half ahead
    while (this.nextBar < ctx.currentTime + 1.5) {
      const chord = m.chords[this.bar % m.chords.length];
      const at = this.nextBar;
      for (const [i, semi] of chord.entries()) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = i === 0 ? "sine" : m.pulse ? "triangle" : m.wave;
        o.frequency.value = m.root * 2 ** (semi / 12);
        o.detune.value = (i % 2 ? 6 : -6) + Math.random() * 4;
        const peak = i === 0 ? 0.5 : 0.22;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(peak, at + m.bar * 0.3);
        g.gain.linearRampToValueAtTime(0.0001, at + m.bar * 1.15);
        o.connect(g).connect(this.filter);
        o.start(at);
        o.stop(at + m.bar * 1.2);
      }
      if (m.pulse) {
        // a plucked pattern through the chord, eight to the bar
        const step = m.bar / 8;
        for (let s = 0; s < 8; s++) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = m.wave;
          o.frequency.value = m.root * 2 * 2 ** (chord[[0, 2, 1, 3, 2, 1, 3, 2][s]] / 12);
          const t = at + s * step;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(s % 4 === 0 ? 0.3 : 0.16, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + step * 0.9);
          o.connect(g).connect(this.filter);
          o.start(t);
          o.stop(t + step);
        }
      }
      this.nextBar += m.bar;
      this.bar++;
    }
  }
}

export const music = new Music();
