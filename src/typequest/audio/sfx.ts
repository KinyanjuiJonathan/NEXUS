/**
 * Sound effects, made on the spot with the Web Audio API: there are no sound
 * files to ship or load. Every sound is a few milliseconds of oscillator or
 * noise, so playing one costs next to nothing, and nothing runs while the
 * game is silent.
 */

type Wave = OscillatorType;

interface Tone {
  /** Frequency at the start and (optionally) where it slides to. */
  f: number;
  to?: number;
  /** Start after this many seconds, and last this long. */
  at?: number;
  dur: number;
  wave?: Wave;
  gain?: number;
}

class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  enabled = true;
  volume = 0.5;
  keys: "soft" | "click" | "off" = "soft";
  private last = 0;

  /** Browsers only let sound start after a key press or a click: this is called from one. */
  wake(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: "interactive" });
      this.out = this.ctx.createGain();
      this.out.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      this.out.connect(comp).connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  configure(o: { enabled: boolean; volume: number; keys: "soft" | "click" | "off" }): void {
    this.enabled = o.enabled;
    this.volume = o.volume;
    this.keys = o.keys;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(o.enabled ? o.volume : 0, this.ctx.currentTime, 0.02);
  }

  /** The audio clock and output, for the music to share. */
  get context(): AudioContext | null {
    return this.ctx;
  }

  private ready(): boolean {
    return this.enabled && this.volume > 0 && !!this.ctx && !!this.out && this.ctx.state === "running";
  }

  private tone(t: Tone): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + (t.at ?? 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = t.wave ?? "sine";
    o.frequency.setValueAtTime(t.f, start);
    if (t.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, t.to), start + t.dur);
    const peak = t.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.012, t.dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    o.connect(g).connect(this.out!);
    o.start(start);
    o.stop(start + t.dur + 0.02);
  }

  private hiss(dur: number, freq: number, gain: number, at = 0, q = 1.2): void {
    const ctx = this.ctx!;
    const start = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f).connect(g).connect(this.out!);
    src.start(start, Math.random() * 0.2, dur + 0.02);
  }

  private play(tones: Tone[]): void {
    if (!this.ready()) return;
    for (const t of tones) this.tone(t);
  }

  /** A correct key. Slightly different each time, like real keys. */
  key(): void {
    if (this.keys === "off" || !this.ready()) return;
    // at very high speed, every key need not sound
    const now = performance.now();
    if (now - this.last < 18) return;
    this.last = now;
    const jitter = 0.92 + Math.random() * 0.16;
    if (this.keys === "click") {
      this.hiss(0.028, 3200 * jitter, 0.2, 0, 2.4);
      this.tone({ f: 190 * jitter, dur: 0.035, wave: "triangle", gain: 0.1 });
    } else {
      this.hiss(0.022, 1700 * jitter, 0.09, 0, 0.9);
      this.tone({ f: 520 * jitter, to: 380, dur: 0.03, gain: 0.035 });
    }
  }

  error(): void {
    if (!this.ready()) return;
    this.tone({ f: 150, to: 95, dur: 0.11, wave: "square", gain: 0.09 });
    this.hiss(0.05, 400, 0.08);
  }

  word(): void {
    this.play([{ f: 880, to: 1320, dur: 0.06, wave: "triangle", gain: 0.05 }]);
  }

  /** A combo multiplier was reached: higher for a higher one. */
  combo(tier: number): void {
    const base = 520 * 2 ** (tier / 6);
    this.play([0, 4, 7, 12].map((semi, i) => ({ f: base * 2 ** (semi / 12), at: i * 0.045, dur: 0.12, wave: "triangle" as Wave, gain: 0.08 })));
  }

  click(): void {
    this.play([{ f: 660, to: 880, dur: 0.035, gain: 0.05 }]);
  }

  hover(): void {
    this.play([{ f: 1200, dur: 0.018, gain: 0.015 }]);
  }

  start(): void {
    this.play([{ f: 392, dur: 0.09, wave: "triangle", gain: 0.1 }, { f: 523, at: 0.08, dur: 0.09, wave: "triangle", gain: 0.1 }, { f: 784, at: 0.16, dur: 0.18, wave: "triangle", gain: 0.12 }]);
  }

  finish(): void {
    this.play([523, 659, 784, 1047].map((f, i) => ({ f, at: i * 0.08, dur: 0.22, wave: "triangle" as Wave, gain: 0.11 })));
  }

  fail(): void {
    this.play([{ f: 330, to: 220, dur: 0.22, wave: "sawtooth", gain: 0.07 }, { f: 220, to: 130, at: 0.2, dur: 0.34, wave: "sawtooth", gain: 0.07 }]);
  }

  star(n: number): void {
    this.play([{ f: 880 * 2 ** ((n * 4) / 12), dur: 0.26, wave: "triangle", gain: 0.13 }, { f: 1760 * 2 ** ((n * 4) / 12), at: 0.02, dur: 0.3, gain: 0.05 }]);
  }

  coin(): void {
    this.play([{ f: 988, dur: 0.06, wave: "square", gain: 0.05 }, { f: 1319, at: 0.06, dur: 0.16, wave: "square", gain: 0.05 }]);
  }

  level(): void {
    this.play([523, 659, 784, 1047, 1319].map((f, i) => ({ f, at: i * 0.07, dur: 0.3, wave: "triangle" as Wave, gain: 0.12 })).concat([{ f: 1568, at: 0.4, dur: 0.6, wave: "triangle", gain: 0.1 }]));
  }

  achievement(): void {
    this.play([{ f: 784, dur: 0.12, wave: "triangle", gain: 0.11 }, { f: 1175, at: 0.1, dur: 0.12, wave: "triangle", gain: 0.11 }, { f: 1568, at: 0.2, dur: 0.4, wave: "triangle", gain: 0.12 }]);
  }

  nitro(): void {
    if (!this.ready()) return;
    this.hiss(0.7, 900, 0.16, 0, 0.5);
    this.tone({ f: 120, to: 720, dur: 0.55, wave: "sawtooth", gain: 0.07 });
  }

  laser(): void {
    this.play([{ f: 1500 + Math.random() * 300, to: 320, dur: 0.07, wave: "sawtooth", gain: 0.035 }]);
  }

  boom(big = false): void {
    if (!this.ready()) return;
    this.hiss(big ? 0.5 : 0.22, big ? 220 : 420, big ? 0.34 : 0.2, 0, 0.6);
    this.tone({ f: big ? 110 : 160, to: 38, dur: big ? 0.45 : 0.2, gain: big ? 0.22 : 0.13 });
  }

  power(): void {
    this.play([{ f: 440, to: 1760, dur: 0.26, wave: "triangle", gain: 0.11 }, { f: 880, to: 2640, at: 0.05, dur: 0.24, gain: 0.05 }]);
  }

  hurt(): void {
    if (!this.ready()) return;
    this.tone({ f: 200, to: 60, dur: 0.3, wave: "sawtooth", gain: 0.14 });
    this.hiss(0.16, 300, 0.16);
  }

  alarm(): void {
    this.play([{ f: 740, dur: 0.1, wave: "square", gain: 0.045 }, { f: 580, at: 0.13, dur: 0.1, wave: "square", gain: 0.045 }]);
  }

  tick(): void {
    this.play([{ f: 1000, dur: 0.03, gain: 0.05 }]);
  }

  hit(): void {
    this.play([{ f: 300, to: 180, dur: 0.07, wave: "square", gain: 0.06 }]);
  }
}

/** The one sound source of the game window. */
export const sfx = new Sound();
