import { describe, expect, it } from "vitest";
import { WORDS_COMMON, WORDS_EXTENDED, WORDS_LONG, WORDS_TRICKY } from "./words";
import { PANGRAMS, SENTENCES } from "./sentences";
import { ZEN_PASSAGES } from "./zen";
import { featuresOf, levelOf } from "./features";
import type { SentenceFeature, ZenMood } from "./types";
import { Report, duplicates, proseProblems } from "./validate";

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

function wordList(r: Report, name: string, words: string[], min: number, lengths: [number, number]) {
  r.check(name, words.length >= min, `only ${words.length} words (need ${min})`);
  r.add(name, duplicates(words).map((w) => `duplicate “${w}”`));
  for (const w of words) {
    r.check(name, /^[a-z]+$/.test(w), `“${w}” is not lowercase letters only`);
    r.check(name, w.length >= lengths[0] && w.length <= lengths[1], `“${w}” has ${w.length} letters (need ${lengths[0]} to ${lengths[1]})`);
  }
}

describe("word lists", () => {
  it("are large enough, clean and do not overlap", () => {
    const r = new Report();
    wordList(r, "WORDS_COMMON", WORDS_COMMON, 900, [1, 9]);
    wordList(r, "WORDS_EXTENDED", WORDS_EXTENDED, 1000, [4, 11]);
    wordList(r, "WORDS_LONG", WORDS_LONG, 200, [9, 15]);
    wordList(r, "WORDS_TRICKY", WORDS_TRICKY, 120, [4, 15]);
    const common = new Set(WORDS_COMMON);
    r.add("WORDS_EXTENDED", WORDS_EXTENDED.filter((w) => common.has(w)).map((w) => `“${w}” is already in WORDS_COMMON`));
    expect(r.problems, r.text()).toEqual([]);
  });

  it("give every letter enough words to practise it", () => {
    const r = new Report();
    const everyday = [...WORDS_COMMON, ...WORDS_EXTENDED];
    for (const l of LETTERS) {
      const n = everyday.filter((w) => w.includes(l)).length;
      r.check(l, n >= 25, `only ${n} everyday words contain “${l}” (need 25)`);
    }
    // the first words taught: enough that use the home row only, and the home and top rows
    r.check("home row", everyday.filter((w) => /^[asdfjkl]+$/.test(w)).length >= 12, "fewer than 12 words use only a s d f j k l");
    r.check("home + top row", everyday.filter((w) => /^[asdfghjklqwertyuiop]+$/.test(w)).length >= 150, "fewer than 150 words use only the home and top rows");
    expect(r.problems, r.text()).toEqual([]);
  });
});

describe("sentences", () => {
  it("are typeable and cover every punctuation mark at every level", () => {
    const r = new Report();
    r.check("SENTENCES", SENTENCES.length >= 220, `only ${SENTENCES.length} sentences (need 220)`);
    r.add("SENTENCES", duplicates(SENTENCES).map((s) => `duplicate “${s.slice(0, 30)}…”`));
    for (const s of SENTENCES) {
      r.add(`“${s.slice(0, 30)}…”`, proseProblems(s, 25, 170));
      r.check(`“${s.slice(0, 30)}…”`, /^[A-Z"(0-9]/.test(s) && /[.?!]["')]?$/.test(s), "should start with a capital and end with . ? or !");
    }
    const features: SentenceFeature[] = ["plain", "comma", "question", "exclaim", "apostrophe", "quotes", "colon", "semicolon", "dash", "numbers", "parens", "caps"];
    for (const f of features) {
      const n = SENTENCES.filter((s) => featuresOf(s).includes(f)).length;
      r.check(f, n >= (f === "plain" ? 40 : 14), `only ${n} sentences exercise “${f}”`);
    }
    for (const level of [1, 2, 3] as const) {
      const n = SENTENCES.filter((s) => levelOf(s) === level).length;
      r.check(`level ${level}`, n >= 45, `only ${n} sentences at this level (need 45)`);
    }
    expect(r.problems, r.text()).toEqual([]);
  });

  it("pangrams use every letter", () => {
    const r = new Report();
    r.check("PANGRAMS", PANGRAMS.length >= 12, `only ${PANGRAMS.length} pangrams (need 12)`);
    for (const p of PANGRAMS) {
      r.add(`“${p.slice(0, 30)}…”`, proseProblems(p, 30, 150));
      const missing = [...LETTERS].filter((l) => !p.toLowerCase().includes(l));
      r.check(`“${p.slice(0, 30)}…”`, missing.length === 0, `missing ${missing.join(" ")}`);
    }
    expect(r.problems, r.text()).toEqual([]);
  });
});

describe("zen passages", () => {
  it("are typeable, unhurried and spread across the moods", () => {
    const r = new Report();
    r.check("ZEN_PASSAGES", ZEN_PASSAGES.length >= 36, `only ${ZEN_PASSAGES.length} passages (need 36)`);
    r.add("ids", duplicates(ZEN_PASSAGES.map((z) => z.id)).map((id) => `duplicate id ${id}`));
    const moods: ZenMood[] = ["calm", "nature", "night", "focus", "wisdom"];
    for (const m of moods) r.check(m, ZEN_PASSAGES.filter((z) => z.mood === m).length >= 6, "fewer than 6 passages in this mood");
    for (const z of ZEN_PASSAGES) {
      r.check(z.id, moods.includes(z.mood), `unknown mood ${z.mood}`);
      r.add(`${z.id} title`, proseProblems(z.title, 3, 40));
      r.add(`${z.id} text`, proseProblems(z.text, 180, 520));
    }
    expect(r.problems, r.text()).toEqual([]);
  });
});
