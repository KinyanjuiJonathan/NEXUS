import { classOf, statKey } from "./layout";

/**
 * Everything that is measured while a round is typed.
 *
 * The rules, which are the same in every game mode:
 * - Speed is in words per minute with the standard five characters to a word.
 *   `wpm` counts only characters that stand correct; `rawWpm` counts every
 *   character typed.
 * - Accuracy is the share of keystrokes that were right. A wrong key counts
 *   as a mistake even when it is corrected afterwards, so correcting never
 *   hides an error; Backspace itself is not a keystroke.
 * - Time is the time spent typing. Pauses are left out, and in untimed play a
 *   long gap between two keys counts as a few seconds at most.
 */

export interface KeyAgg {
  /** Times it was typed right. */
  h: number;
  /** Times a wrong key was pressed instead of it. */
  m: number;
  /** Total time taken to reach it from the key before, over `n` measurements. */
  ms: number;
  n: number;
}

export interface PairAgg {
  n: number;
  ms: number;
  /** Mistakes on the second letter of the pair. */
  m: number;
}

export interface Agg {
  h: number;
  m: number;
}

export interface RoundStats {
  durationMs: number;
  keystrokes: number;
  errors: number;
  /** Correct characters standing at the end. */
  chars: number;
  words: number;
  /** Words typed without a single mistake. */
  cleanWords: number;
  backspaces: number;
  maxCombo: number;
  /** Longest run of correct keystrokes. */
  longestClean: number;
  wpm: number;
  rawWpm: number;
  /** 0 to 100. */
  accuracy: number;
  /** Evenness of the rhythm, 0 to 100. */
  consistency: number;
  keys: Record<string, KeyAgg>;
  pairs: Record<string, PairAgg>;
  /** "expected>typed" → how often. */
  confusions: Record<string, number>;
  caps: Agg;
  punct: Agg;
  digits: Agg;
  symbols: Agg;
  /** Speed over the round: one figure per `bucketMs`. */
  timeline: number[];
  bucketMs: number;
  /** Words in which a mistake was made (at most 24). */
  missed: string[];
}

/** Gaps between keys longer than this say nothing about how fast a key is reached. */
export const MAX_LATENCY_MS = 2000;
const TIMELINE_POINTS = 90;

const round1 = (v: number) => Math.round(v * 10) / 10;

export function wpmOf(chars: number, ms: number): number {
  return ms > 0 ? (chars / 5) * (60_000 / ms) : 0;
}

export function accuracyOf(keystrokes: number, errors: number): number {
  return keystrokes > 0 ? (Math.max(0, keystrokes - errors) / keystrokes) * 100 : 100;
}

/**
 * How even the rhythm is, from the times between correct keystrokes: 100 is a
 * metronome. It falls as the spread of those times grows against their mean.
 */
export function consistencyOf(intervals: number[]): number {
  if (intervals.length < 8) return 0;
  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  if (mean <= 0) return 0;
  const variance = intervals.reduce((a, b) => a + (b - mean) ** 2, 0) / intervals.length;
  const cv = Math.sqrt(variance) / mean;
  return Math.max(0, Math.min(100, 100 / (1 + (cv / 0.9) ** 2)));
}

export interface CollectorSnapshot {
  startedAt: number | null;
  lastAt: number | null;
  lastOk: boolean;
  lastChar: string;
  pausedAt: number | null;
  idleMs: number;
  pausedMs: number;
  keystrokes: number;
  errors: number;
  chars: number;
  words: number;
  cleanWords: number;
  backspaces: number;
  combo: number;
  maxCombo: number;
  clean: number;
  longestClean: number;
  keys: Record<string, KeyAgg>;
  pairs: Record<string, PairAgg>;
  confusions: Record<string, number>;
  caps: Agg;
  punct: Agg;
  digits: Agg;
  symbols: Agg;
  buckets: number[];
  intervals: number[];
  missed: string[];
}

export interface CollectorOptions {
  /** Longest gap between two keys that counts as typing time. Infinity when a clock is running anyway. */
  gapCapMs?: number;
}

export class Collector {
  private s: CollectorSnapshot;
  private readonly gapCapMs: number;
  /** Times of the latest correct keystrokes, for the speed shown while typing. */
  private recent: number[] = [];

  constructor(opts: CollectorOptions = {}, from?: CollectorSnapshot) {
    this.gapCapMs = opts.gapCapMs ?? 5000;
    this.s = from
      ? structuredClone(from)
      : {
          startedAt: null, lastAt: null, lastOk: false, lastChar: "", pausedAt: null, idleMs: 0, pausedMs: 0,
          keystrokes: 0, errors: 0, chars: 0, words: 0, cleanWords: 0, backspaces: 0, combo: 0, maxCombo: 0, clean: 0, longestClean: 0,
          keys: {}, pairs: {}, confusions: {}, caps: { h: 0, m: 0 }, punct: { h: 0, m: 0 }, digits: { h: 0, m: 0 }, symbols: { h: 0, m: 0 },
          buckets: [], intervals: [], missed: [],
        };
  }

  get started(): boolean {
    return this.s.startedAt != null;
  }
  get paused(): boolean {
    return this.s.pausedAt != null;
  }
  get combo(): number {
    return this.s.combo;
  }
  get maxCombo(): number {
    return this.s.maxCombo;
  }
  get keystrokes(): number {
    return this.s.keystrokes;
  }
  get errors(): number {
    return this.s.errors;
  }
  get chars(): number {
    return this.s.chars;
  }
  get words(): number {
    return this.s.words;
  }
  get cleanWords(): number {
    return this.s.cleanWords;
  }

  /** The clock starts with the first key. */
  begin(now: number): void {
    if (this.s.startedAt == null) {
      this.s.startedAt = now;
      this.s.lastAt = null;
    }
  }

  pause(now: number): void {
    if (this.s.startedAt != null && this.s.pausedAt == null) this.s.pausedAt = now;
  }

  resume(now: number): void {
    if (this.s.pausedAt == null) return;
    // not clamped: a round carried on in a later session meets a clock that started again from zero
    this.s.pausedMs += now - this.s.pausedAt;
    this.s.pausedAt = null;
    // the first key after a pause says nothing about how quickly it was reached
    this.s.lastAt = null;
    this.s.lastOk = false;
    this.recent = [];
  }

  /** Typing time so far. */
  elapsed(now: number): number {
    if (this.s.startedAt == null) return 0;
    const until = this.s.pausedAt ?? now;
    const tail = this.s.lastAt != null && this.s.pausedAt == null ? Math.max(0, until - this.s.lastAt - this.gapCapMs) : 0;
    return Math.max(0, until - this.s.startedAt - this.s.pausedMs - this.s.idleMs - tail);
  }

  private stamp(now: number): number | null {
    this.begin(now);
    if (this.s.pausedAt != null) this.resume(now);
    const last = this.s.lastAt;
    let gap: number | null = null;
    if (last != null) {
      gap = Math.max(0, now - last);
      if (gap > this.gapCapMs) this.s.idleMs += gap - this.gapCapMs;
    }
    this.s.lastAt = now;
    return gap;
  }

  private group(ch: string): Agg | null {
    const c = classOf(ch);
    return c === "capital" ? this.s.caps : c === "punct" ? this.s.punct : c === "digit" ? this.s.digits : c === "symbol" ? this.s.symbols : null;
  }

  private key(ch: string): KeyAgg {
    const k = statKey(ch);
    return (this.s.keys[k] ??= { h: 0, m: 0, ms: 0, n: 0 });
  }

  private pair(prev: string, ch: string): PairAgg | null {
    const a = statKey(prev);
    const b = statKey(ch);
    if (a.length !== 1 || b.length !== 1 || a < "a" || a > "z" || b < "a" || b > "z") return null;
    return (this.s.pairs[a + b] ??= { n: 0, ms: 0, m: 0 });
  }

  /** The expected character was typed. `firstTry` is false when a wrong key was pressed at this place before. */
  hit(ch: string, now: number, firstTry = true): void {
    const gap = this.stamp(now);
    const s = this.s;
    s.keystrokes++;
    s.chars++;
    const key = this.key(ch);
    if (firstTry) key.h++;
    const g = this.group(ch);
    if (g && firstTry) g.h++;
    if (gap != null && s.lastOk && gap <= MAX_LATENCY_MS) {
      key.ms += gap;
      key.n++;
      s.intervals.push(gap);
      const p = this.pair(s.lastChar, ch);
      if (p) {
        p.n++;
        p.ms += gap;
      }
    }
    if (firstTry) {
      s.combo++;
      s.clean++;
      if (s.combo > s.maxCombo) s.maxCombo = s.combo;
      if (s.clean > s.longestClean) s.longestClean = s.clean;
    }
    const bucket = Math.floor(this.elapsed(now) / 1000);
    while (s.buckets.length <= bucket) s.buckets.push(0);
    s.buckets[bucket]++;
    this.recent.push(now);
    if (this.recent.length > 80) this.recent.shift();
    s.lastOk = true;
    s.lastChar = ch;
  }

  /** A wrong key was pressed where `expected` belongs. */
  miss(expected: string, typed: string, now: number): void {
    this.stamp(now);
    const s = this.s;
    s.keystrokes++;
    s.errors++;
    this.key(expected).m++;
    const g = this.group(expected);
    if (g) g.m++;
    // which key was hit instead; the same key with or without Shift is not a confusion of keys
    if (typed.length === 1 && statKey(typed) !== statKey(expected)) {
      const c = `${statKey(expected)}>${statKey(typed)}`;
      s.confusions[c] = (s.confusions[c] ?? 0) + 1;
    }
    const p = s.lastOk ? this.pair(s.lastChar, expected) : null;
    if (p) p.m++;
    s.combo = 0;
    s.clean = 0;
    s.lastOk = false;
  }

  /** A key that matched nothing at all (no word on screen begins with it). */
  stray(now: number): void {
    this.stamp(now);
    this.s.keystrokes++;
    this.s.errors++;
    this.s.combo = 0;
    this.s.clean = 0;
    this.s.lastOk = false;
  }

  backspace(now: number): void {
    this.stamp(now);
    this.s.backspaces++;
    this.s.lastOk = false;
  }

  /** A correct character was erased again. */
  uncount(): void {
    if (this.s.chars > 0) this.s.chars--;
  }

  /** Several characters were filled in by one key (a Tab for a level of indentation). */
  addChars(n: number): void {
    this.s.chars += Math.max(0, n);
  }

  wordDone(word: string, clean: boolean): void {
    if (!word) return;
    this.s.words++;
    if (clean) this.s.cleanWords++;
    else if (this.s.missed.length < 24 && !this.s.missed.includes(word)) this.s.missed.push(word);
  }

  /** A finished word was reopened with Backspace: it will be counted again when it is finished again. */
  wordUndone(clean: boolean): void {
    if (this.s.words > 0) this.s.words--;
    if (clean && this.s.cleanWords > 0) this.s.cleanWords--;
  }

  /** Break the combo without a keystroke (an enemy got through, for example). */
  breakCombo(): void {
    this.s.combo = 0;
  }

  /** Speed over the last few seconds, for the dials. */
  rollingWpm(now: number, windowMs = 4000): number {
    if (this.paused) return 0;
    const from = now - windowMs;
    let n = 0;
    for (let i = this.recent.length - 1; i >= 0 && this.recent[i] >= from; i--) n++;
    const span = Math.min(windowMs, Math.max(1000, this.elapsed(now)));
    return wpmOf(n, span);
  }

  /** Figures for the display while typing. */
  live(now: number): { ms: number; wpm: number; rawWpm: number; accuracy: number; combo: number } {
    const ms = this.elapsed(now);
    // the first second or two swing wildly; steady the figure until there is something to measure
    const span = Math.max(ms, 1500);
    return {
      ms,
      wpm: wpmOf(this.s.chars, span),
      rawWpm: wpmOf(this.s.keystrokes, span),
      accuracy: accuracyOf(this.s.keystrokes, this.s.errors),
      combo: this.s.combo,
    };
  }

  snapshot(): CollectorSnapshot {
    return structuredClone(this.s);
  }

  /**
   * A snapshot that can be carried on at any later time, even after the
   * program was closed: the clock is stopped at the typing time so far, and
   * starts again with the next key.
   */
  freeze(now: number): CollectorSnapshot {
    const copy = structuredClone(this.s);
    if (copy.startedAt == null) return copy;
    const elapsed = this.elapsed(now);
    return { ...copy, startedAt: 0, pausedAt: elapsed, pausedMs: 0, idleMs: 0, lastAt: null, lastOk: false };
  }

  /** The round's figures. `durationMs` overrides the measured time when a clock decided it (a 60-second test lasts 60 seconds). */
  finish(now: number, durationMs?: number): RoundStats {
    const s = this.s;
    const ms = Math.max(0, durationMs ?? this.elapsed(now));
    // speed over time: smooth second-by-second counts, then thin them out to a chartable number of points
    const perBucket = Math.max(1, Math.ceil(s.buckets.length / TIMELINE_POINTS));
    const timeline: number[] = [];
    for (let i = 0; i < s.buckets.length; i += perBucket) {
      const lo = Math.max(0, i - 1);
      const hi = Math.min(s.buckets.length, i + perBucket + 1);
      let sum = 0;
      for (let j = lo; j < hi; j++) sum += s.buckets[j];
      timeline.push(Math.round(wpmOf(sum, (hi - lo) * 1000)));
    }
    return {
      durationMs: Math.round(ms),
      keystrokes: s.keystrokes,
      errors: s.errors,
      chars: s.chars,
      words: s.words,
      cleanWords: s.cleanWords,
      backspaces: s.backspaces,
      maxCombo: s.maxCombo,
      longestClean: s.longestClean,
      wpm: round1(wpmOf(s.chars, ms)),
      rawWpm: round1(wpmOf(s.keystrokes, ms)),
      accuracy: round1(accuracyOf(s.keystrokes, s.errors)),
      consistency: round1(consistencyOf(s.intervals)),
      keys: structuredClone(s.keys),
      pairs: structuredClone(s.pairs),
      confusions: { ...s.confusions },
      caps: { ...s.caps },
      punct: { ...s.punct },
      digits: { ...s.digits },
      symbols: { ...s.symbols },
      timeline,
      bucketMs: perBucket * 1000,
      missed: [...s.missed],
    };
  }
}

/** A round in which nothing was typed. */
export function emptyStats(): RoundStats {
  return new Collector().finish(0, 0);
}
