import { Collector, type CollectorSnapshot } from "./stats";

/**
 * The typing engines: they take key presses, compare them with what is
 * expected and keep score through a `Collector`. They know nothing about the
 * screen or the clock (the time of each key is passed in), so they are tested
 * on their own and the same code runs in every game mode.
 *
 * `TextEngine` is for a text typed from start to end. `TargetEngine` is for
 * games where several words are on screen and the first letter picks one.
 */

/**
 * What happens on a wrong key:
 * - "stop": the cursor waits until the right key is pressed (nothing to erase);
 * - "fix": the wrong character goes in and can be erased with Backspace;
 * - "flow": the wrong character goes in and stays; Backspace does nothing.
 */
export type ErrorMode = "stop" | "fix" | "flow";

/** How far Backspace may go in "fix" mode: anywhere, only inside the word being typed (and back into a word that has a mistake), or nowhere. */
export type BackspaceRule = "any" | "word" | "off";

export interface EngineRules {
  errorMode: ErrorMode;
  backspace: BackspaceRule;
  /** Indentation of code: filled in as an editor would ("auto"), or typed with one Tab per level ("tab"). */
  indent: "auto" | "tab";
  /** Spaces one Tab stands for. */
  tabSize: number;
}

export const DEFAULT_RULES: EngineRules = { errorMode: "stop", backspace: "word", indent: "auto", tabSize: 2 };

/** State of one character of the text. */
export const Mark = {
  Pending: 0,
  /** Typed right at the first attempt. */
  Correct: 1,
  /** Typed right after a wrong key at this place. */
  Fixed: 2,
  /** A wrong character stands here. */
  Wrong: 3,
  /** Indentation that was filled in automatically. */
  Auto: 4,
} as const;
export type Mark = (typeof Mark)[keyof typeof Mark];

export type KeyOutcome =
  | { kind: "correct"; pos: number; ch: string; combo: number; firstTry: boolean; word: { text: string; clean: boolean } | null; done: boolean }
  | { kind: "wrong"; pos: number; expected: string; typed: string; advanced: boolean; word: { text: string; clean: boolean } | null; done: boolean }
  | { kind: "back"; pos: number }
  | { kind: "none" };

export interface TextSnapshot {
  text: string;
  marks: number[];
  erred: number[];
  pos: number;
  rules: EngineRules;
  collector: CollectorSnapshot;
}

const NONE: KeyOutcome = { kind: "none" };
const isBreak = (ch: string | undefined) => ch === " " || ch === "\n";

export class TextEngine {
  readonly chars: string[];
  readonly marks: number[];
  /** Positions where a wrong key was ever pressed. */
  private erred: boolean[];
  pos = 0;
  readonly rules: EngineRules;
  readonly collector: Collector;

  constructor(text: string, rules: Partial<EngineRules> = {}, collector: Collector = new Collector()) {
    this.rules = { ...DEFAULT_RULES, ...rules };
    this.collector = collector;
    this.chars = Array.from(text);
    this.marks = new Array<number>(this.chars.length).fill(Mark.Pending);
    this.erred = new Array<boolean>(this.chars.length).fill(false);
    this.skipIndent();
  }

  static restore(snap: TextSnapshot, opts: { gapCapMs?: number } = {}): TextEngine {
    const e = new TextEngine(snap.text, snap.rules, new Collector(opts, snap.collector));
    for (let i = 0; i < e.marks.length; i++) {
      e.marks[i] = snap.marks[i] ?? Mark.Pending;
      e.erred[i] = !!snap.erred[i];
    }
    e.pos = Math.min(snap.pos, e.chars.length);
    return e;
  }

  /** The round as it stands. With `now`, the clock is stopped so that it can be carried on at any later time. */
  snapshot(now?: number): TextSnapshot {
    return { text: this.chars.join(""), marks: [...this.marks], erred: this.erred.map((x) => (x ? 1 : 0)), pos: this.pos, rules: { ...this.rules }, collector: now == null ? this.collector.snapshot() : this.collector.freeze(now) };
  }

  get length(): number {
    return this.chars.length;
  }
  get done(): boolean {
    return this.pos >= this.chars.length;
  }
  /** The character to type next ("" at the end). */
  get expected(): string {
    return this.chars[this.pos] ?? "";
  }
  get progress(): number {
    return this.chars.length ? this.pos / this.chars.length : 1;
  }
  /** Wrong characters standing in the text. */
  get standingErrors(): number {
    let n = 0;
    for (let i = 0; i < this.pos; i++) if (this.marks[i] === Mark.Wrong) n++;
    return n;
  }

  /** More text for an endless round (a race lasts until the finish line, not until the words run out). */
  append(text: string): void {
    for (const ch of Array.from(text)) {
      this.chars.push(ch);
      this.marks.push(Mark.Pending);
      this.erred.push(false);
    }
  }

  /** True when the cursor is inside the indentation at the start of a line. */
  private inIndent(pos: number): boolean {
    for (let i = pos - 1; i >= 0; i--) {
      if (this.chars[i] === "\n") return true;
      if (this.chars[i] !== " ") return false;
    }
    return true;
  }

  /** With automatic indentation, step over the spaces at the start of a line. */
  private skipIndent(): void {
    if (this.rules.indent !== "auto") return;
    if (this.pos !== 0 && this.chars[this.pos - 1] !== "\n") return;
    // only real indentation: spaces that are followed by something on the same line
    let end = this.pos;
    while (this.chars[end] === " ") end++;
    if (end === this.pos || end >= this.chars.length || this.chars[end] === "\n") return;
    while (this.pos < end) this.marks[this.pos++] = Mark.Auto;
  }

  /** Where the word under the cursor begins. */
  private wordStart(pos: number): number {
    let i = pos;
    while (i > 0 && !isBreak(this.chars[i - 1]) && this.marks[i - 1] !== Mark.Auto) i--;
    return i;
  }

  private wordClean(from: number, to: number): boolean {
    for (let i = from; i < to; i++) if (this.erred[i]) return false;
    return true;
  }

  /** The word that ends just before `pos` (a space or line break was just passed, or the text ended). */
  private closeWord(pos: number): { text: string; clean: boolean } | null {
    const end = isBreak(this.chars[pos - 1]) ? pos - 1 : pos;
    const start = this.wordStart(end);
    if (end <= start) return null;
    const word = { text: this.chars.slice(start, end).join(""), clean: this.wordClean(start, end) };
    this.collector.wordDone(word.text, word.clean);
    return word;
  }

  private back(now: number): KeyOutcome {
    const { errorMode, backspace } = this.rules;
    if (errorMode !== "fix" || backspace === "off" || this.pos === 0) return NONE;
    let target = this.pos - 1;
    while (target > 0 && this.marks[target] === Mark.Auto) target--;
    if (this.marks[target] === Mark.Auto) return NONE;
    if (backspace === "word" && isBreak(this.chars[target])) {
      // at the start of a word: only back into a word that still has a mistake in it (or onto a wrong break)
      const start = this.wordStart(target);
      let dirty = this.marks[target] === Mark.Wrong;
      for (let i = start; i < target && !dirty; i++) dirty = this.marks[i] === Mark.Wrong;
      if (!dirty) return NONE;
    }
    if (this.marks[target] === Mark.Correct || this.marks[target] === Mark.Fixed) this.collector.uncount();
    if (isBreak(this.chars[target])) {
      // the word before this break was counted as finished; it is open again
      const start = this.wordStart(target);
      if (target > start) this.collector.wordUndone(this.wordClean(start, target));
    }
    // indentation that was filled in after this position is given back too
    for (let i = target; i < this.pos; i++) this.marks[i] = Mark.Pending;
    this.pos = target;
    this.collector.backspace(now);
    return { kind: "back", pos: target };
  }

  /**
   * One key press. `key` is the character typed, or "Backspace", "Enter" or
   * "Tab"; anything else (arrows, function keys, a lone Shift) is ignored.
   */
  press(key: string, now: number): KeyOutcome {
    if (key === "Backspace") return this.back(now);
    if (this.done) return NONE;
    const expected = this.chars[this.pos];

    if (key === "Tab") {
      if (expected === "\t") key = "\t";
      else if (expected === " " && this.rules.indent === "tab" && this.inIndent(this.pos)) {
        // one Tab fills one level of indentation
        const at = this.pos;
        let n = 0;
        while (n < this.rules.tabSize && this.chars[this.pos] === " ") {
          this.marks[this.pos] = this.erred[this.pos] ? Mark.Fixed : Mark.Correct;
          this.pos++;
          n++;
        }
        this.collector.hit("\t", now, true);
        this.collector.addChars(n - 1);
        return { kind: "correct", pos: at, ch: "\t", combo: this.collector.combo, firstTry: true, word: null, done: this.done };
      } else return NONE;
    } else if (key === "Enter") key = "\n";
    else if (Array.from(key).length !== 1) return NONE;

    const at = this.pos;
    if (key === expected) {
      const firstTry = !this.erred[at];
      this.marks[at] = firstTry ? Mark.Correct : Mark.Fixed;
      this.collector.hit(expected, now, firstTry);
      this.pos++;
      const word = isBreak(expected) || this.done ? this.closeWord(this.pos) : null;
      if (expected === "\n") this.skipIndent();
      return { kind: "correct", pos: at, ch: expected, combo: this.collector.combo, firstTry, word, done: this.done };
    }

    this.erred[at] = true;
    this.collector.miss(expected, key, now);
    if (this.rules.errorMode === "stop") return { kind: "wrong", pos: at, expected, typed: key, advanced: false, word: null, done: false };
    this.marks[at] = Mark.Wrong;
    this.pos++;
    const word = isBreak(expected) || this.done ? this.closeWord(this.pos) : null;
    if (expected === "\n") this.skipIndent();
    return { kind: "wrong", pos: at, expected, typed: key, advanced: true, word, done: this.done };
  }
}

// ------------------------------------------------------------------ several words at once

export interface Target {
  id: number;
  word: string;
  /** Letters of it typed so far. */
  typed: number;
  /** A wrong key was pressed while it was the target. */
  dirty: boolean;
}

export type TargetOutcome =
  | { kind: "hit"; id: number; typed: number; ch: string; done: boolean; fresh: boolean; combo: number }
  | { kind: "miss"; id: number | null; expected: string | null }
  | { kind: "released"; id: number }
  | { kind: "none" };

/**
 * Words on screen at the same time (enemies, power-ups). The first letter
 * typed locks on to a word that starts with it; the following letters go to
 * that word until it is finished. Backspace or Tab lets go of it.
 */
export class TargetEngine {
  private targets = new Map<number, Target>();
  locked: number | null = null;
  readonly collector: Collector;

  constructor(collector: Collector = new Collector({ gapCapMs: Infinity })) {
    this.collector = collector;
  }

  add(id: number, word: string): void {
    if (word) this.targets.set(id, { id, word, typed: 0, dirty: false });
  }

  remove(id: number): void {
    this.targets.delete(id);
    if (this.locked === id) this.locked = null;
  }

  get(id: number): Target | undefined {
    return this.targets.get(id);
  }

  get size(): number {
    return this.targets.size;
  }

  /** First letters already in use, so new words can avoid them. */
  initials(): Set<string> {
    return new Set([...this.targets.values()].map((t) => t.word[0]));
  }

  release(): TargetOutcome {
    const id = this.locked;
    if (id == null) return { kind: "none" };
    const t = this.targets.get(id);
    if (t) t.typed = 0;
    this.locked = null;
    return { kind: "released", id };
  }

  /**
   * One key press. `choose` picks among several words that start with the
   * same letter (the game passes "the nearest one"); the first is taken otherwise.
   */
  press(key: string, now: number, choose?: (candidates: Target[]) => Target): TargetOutcome {
    if (key === "Backspace" || key === "Tab") return this.release();
    if (Array.from(key).length !== 1) return { kind: "none" };
    let t = this.locked != null ? this.targets.get(this.locked) : undefined;
    let fresh = false;
    if (!t) {
      this.locked = null;
      const candidates = [...this.targets.values()].filter((x) => x.word[0] === key);
      if (!candidates.length) {
        this.collector.stray(now);
        return { kind: "miss", id: null, expected: null };
      }
      t = choose && candidates.length > 1 ? choose(candidates) : candidates[0];
      this.locked = t.id;
      fresh = true;
    }
    const expected = t.word[t.typed];
    if (key !== expected) {
      t.dirty = true;
      this.collector.miss(expected, key, now);
      return { kind: "miss", id: t.id, expected };
    }
    this.collector.hit(expected, now, true);
    t.typed++;
    const done = t.typed >= t.word.length;
    if (done) {
      this.collector.wordDone(t.word, !t.dirty);
      this.targets.delete(t.id);
      this.locked = null;
    }
    return { kind: "hit", id: t.id, typed: t.typed, ch: expected, done, fresh, combo: this.collector.combo };
  }
}
