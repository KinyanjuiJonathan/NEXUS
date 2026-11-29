import { SNIPPETS } from "../content/code";
import { FACTS } from "../content/knowledge";
import { PANGRAMS, SENTENCES } from "../content/sentences";
import { STORIES } from "../content/stories";
import type { CodeLanguage, CodeSnippet, Fact, KnowledgeCategory, ZenPassage } from "../content/types";
import { WORDS_COMMON, WORDS_EXTENDED, WORDS_LONG, WORDS_TRICKY } from "../content/words";
import { ZEN_PASSAGES } from "../content/zen";
import type { KeyStats } from "../types";
import { buildText, buildWords, findFocus, numberDrill, pickSentences, symbolDrill, type Focus, type WordBank } from "./adaptive";
import type { LevelDef, Source } from "./campaign";
import { LETTERS, PUNCTUATION, SYMBOLS } from "./layout";
import { pick, shuffle, weighted, type Rng } from "./rng";
import type { Catalog } from "./round";

/**
 * What gets typed: this turns the content packs into the text of a round,
 * shaped by the player's own weak keys wherever the round allows it.
 */

export const BANK: WordBank = { common: WORDS_COMMON, extended: WORDS_EXTENDED, long: WORDS_LONG, tricky: WORDS_TRICKY, sentences: SENTENCES };

export const CATALOG: Catalog = {
  facts: Object.fromEntries(FACTS.map((f) => [f.id, f.category])),
  stories: Object.fromEntries(STORIES.map((s) => [s.id, s.chapters.length])),
};

export interface Passage {
  text: string;
  /** Laid out as code: line breaks are typed, indentation matters. */
  code: boolean;
  /** Code snippets and facts it contains, in order. */
  snippets: CodeSnippet[];
  facts: Fact[];
}

const prose = (text: string): Passage => ({ text, code: false, snippets: [], facts: [] });

export type TextKind = "words" | "sentences" | "mixed";

export interface TextOptions {
  rng: Rng;
  stats: KeyStats;
  /** Rough number of characters wanted. */
  chars: number;
  kind: TextKind;
  punctuation?: boolean;
  numbers?: boolean;
  /** How strongly to lean on the player's weak keys, 0 to 1. */
  strength?: number;
  /** Sentences already used in this round. */
  used?: Set<string>;
}

/** Running text of about the asked length. Called again for more when a timed round outlasts it. */
export function runningText(o: TextOptions): string {
  const focus = findFocus(o.stats);
  const strength = o.strength ?? 0.35;
  const words = (chars: number) =>
    buildText({
      rng: o.rng,
      bank: BANK,
      count: Math.max(4, Math.round(chars / 5.6)),
      pool: "everyday",
      focus,
      strength,
      capitals: o.punctuation ? 0.08 : 0,
      punctuation: o.punctuation ? 0.16 : 0,
      numbers: o.numbers ? 0.07 : 0,
      marks: `,.?!;:${focus.marks.join("")}`,
    });
  const sentences = (chars: number) => {
    const out: string[] = [];
    let n = 0;
    while (n < chars) {
      const [s] = pickSentences({ rng: o.rng, bank: BANK, count: 1, focus, exclude: o.used });
      if (!s) {
        o.used?.clear();
        if (!BANK.sentences.length) break;
        continue;
      }
      o.used?.add(s);
      out.push(s);
      n += s.length + 1;
    }
    return out.join(" ");
  };
  if (o.kind === "words") return words(o.chars);
  if (o.kind === "sentences") return sentences(o.chars) || words(o.chars);
  // mixed: a sentence or two, then a run of words, and so on
  const parts: string[] = [];
  let n = 0;
  let turn = 0;
  while (n < o.chars) {
    const part = turn++ % 2 === 0 ? sentences(140) : words(110);
    if (!part) break;
    parts.push(part);
    n += part.length + 1;
  }
  return parts.join(" ") || words(o.chars);
}

/** Characters to prepare for a round of `seconds`: enough for a very fast typist, with more fetched if it runs out. */
export const charsFor = (seconds: number) => Math.round(Math.min(seconds, 90) * 13) + 80;

// ------------------------------------------------------------------ code

export function snippetsFor(o: { rng: Rng; languages: CodeLanguage[]; difficulty: [number, number]; count: number; seen?: Record<string, number> }): CodeSnippet[] {
  const [lo, hi] = o.difficulty;
  let pool = SNIPPETS.filter((s) => o.languages.includes(s.language) && s.difficulty >= lo && s.difficulty <= hi);
  if (pool.length < o.count) pool = SNIPPETS.filter((s) => o.languages.includes(s.language));
  const out: CodeSnippet[] = [];
  const left = [...pool];
  while (out.length < o.count && left.length) {
    // those not typed yet first, then the least typed
    const s = weighted(o.rng, left, (x) => 1 / (1 + (o.seen?.[x.id] ?? 0) * 3));
    out.push(s);
    left.splice(left.indexOf(s), 1);
  }
  // easiest first within a round
  return out.sort((a, b) => a.difficulty - b.difficulty);
}

export const codePassage = (snippets: CodeSnippet[]): Passage => ({ text: snippets.map((s) => s.code).join("\n\n"), code: true, snippets, facts: [] });

export const LANGUAGE_NAME: Record<CodeLanguage, string> = { python: "Python", javascript: "JavaScript", typescript: "TypeScript", htmlcss: "HTML and CSS", sql: "SQL", powershell: "PowerShell", json: "JSON", terminal: "Terminal" };
export const LANGUAGE_INDENT: Record<CodeLanguage, number> = { python: 4, javascript: 2, typescript: 2, htmlcss: 2, sql: 2, powershell: 2, json: 2, terminal: 2 };

// ------------------------------------------------------------------ knowledge

export const CATEGORY_NAME: Record<KnowledgeCategory, string> = { technology: "Technology", science: "Science", history: "History", finance: "Finance", geography: "Geography", business: "Business", general: "General knowledge" };

/** Facts for a round: ones not met before come first; easier ones for a slower typist. */
export function factsFor(o: { rng: Rng; category: KnowledgeCategory | "any"; count: number; known: Record<string, number>; maxDifficulty?: number }): Fact[] {
  const pool = FACTS.filter((f) => (o.category === "any" || f.category === o.category) && f.difficulty <= (o.maxDifficulty ?? 3));
  const fresh = shuffle(o.rng, pool.filter((f) => !(f.id in o.known)));
  const old = shuffle(o.rng, pool.filter((f) => f.id in o.known)).sort((a, b) => (o.known[a.id] ?? 0) - (o.known[b.id] ?? 0));
  return [...fresh, ...old].slice(0, o.count);
}

export const factsPassage = (facts: Fact[]): Passage => ({ text: facts.map((f) => f.text).join(" "), code: false, snippets: [], facts });

// ------------------------------------------------------------------ zen

export function zenPassages(rng: Rng, count: number, mood?: ZenPassage["mood"]): ZenPassage[] {
  const pool = mood ? ZEN_PASSAGES.filter((z) => z.mood === mood) : ZEN_PASSAGES;
  return shuffle(rng, pool).slice(0, count);
}

// ------------------------------------------------------------------ training lab

export type DrillId = "weak" | "warmup" | "pairs" | "capitals" | "punctuation" | "numbers" | "symbols" | "pangrams" | "long";

export interface DrillDef {
  id: DrillId;
  name: string;
  text: string;
  icon: string;
}

export const DRILLS: DrillDef[] = [
  { id: "weak", name: "Weak keys", text: "Everyday words chosen for the letters you find hardest.", icon: "Crosshair" },
  { id: "pairs", name: "Hard pairs", text: "Words built around the letter pairs that slow you down.", icon: "Shuffle" },
  { id: "warmup", name: "Warm-up", text: "Easy common words to get the fingers moving.", icon: "Flame" },
  { id: "capitals", name: "Capitals", text: "Shift with the opposite hand, again and again.", icon: "CaseSensitive" },
  { id: "punctuation", name: "Punctuation", text: "Sentences rich in the marks you miss.", icon: "Type" },
  { id: "numbers", name: "Numbers", text: "Prices, dates, times and percentages.", icon: "Hash" },
  { id: "symbols", name: "Symbols", text: "Brackets and operators, for programmers.", icon: "Braces" },
  { id: "pangrams", name: "Whole alphabet", text: "Sentences that use every letter.", icon: "CaseSensitive" },
  { id: "long", name: "Long words", text: "Stamina for the big ones.", icon: "Route" },
];

/** A training drill of roughly `words` words. `keys` overrides the focus (a mission about particular keys). */
export function drillPassage(o: { rng: Rng; stats: KeyStats; drill: DrillId; words: number; keys?: string }): Passage {
  const { rng, stats } = o;
  const found = findFocus(stats);
  const focus: Focus = o.keys ? { ...found, keys: Array.from(o.keys) } : found;
  switch (o.drill) {
    case "weak": {
      // nothing known yet: bring the whole alphabet round, the less common letters a little more
      const f = focus.keys.length ? focus : { ...focus, keys: shuffle(rng, Array.from("bvkjxqzypw")).slice(0, 4) };
      return prose(buildText({ rng, bank: BANK, count: o.words, pool: "everyday", focus: f, strength: 0.85 }));
    }
    case "pairs": {
      const f = focus.pairs.length ? { ...focus, keys: [] } : { ...focus, keys: [], pairs: shuffle(rng, ["th", "he", "in", "er", "an", "re", "on", "at", "en", "nd", "ti", "es", "or", "te", "ou", "ea"]).slice(0, 5) };
      return prose(buildText({ rng, bank: BANK, count: o.words, pool: "everyday", focus: f, strength: 1 }));
    }
    case "warmup":
      return prose(buildText({ rng, bank: BANK, count: o.words, pool: "common", top: 200, strength: 0 }));
    case "capitals":
      return prose(buildText({ rng, bank: BANK, count: o.words, pool: "common", top: 500, focus, strength: 0.3, capitals: 0.6 }));
    case "punctuation": {
      const s = pickSentences({ rng, bank: BANK, count: Math.max(3, Math.round(o.words / 11)), focus, features: ["comma", "question", "exclaim", "apostrophe", "quotes", "colon", "semicolon", "dash", "parens"] });
      return prose(s.join(" ") || buildText({ rng, bank: BANK, count: o.words, punctuation: 0.4, capitals: 0.1, marks: ",.?!;:" }));
    }
    case "numbers":
      return prose(numberDrill(rng, Math.round(o.words * 0.7), BANK));
    case "symbols":
      return prose(symbolDrill(rng, focus.marks.filter((m) => SYMBOLS.includes(m) || "()".includes(m)).join(""), Math.round(o.words * 0.8)));
    case "pangrams":
      return prose(shuffle(rng, PANGRAMS).slice(0, Math.max(2, Math.round(o.words / 9))).join(" ") || buildText({ rng, bank: BANK, count: o.words }));
    case "long":
      return prose(buildWords({ rng, bank: BANK, count: Math.round(o.words * 0.6), pool: "long", focus, strength: 0.4 }).join(" "));
  }
}

/** The drill that would help most right now, with the reason. */
export function recommendedDrill(stats: KeyStats): { drill: DrillId; reason: string } {
  const f = findFocus(stats);
  if (f.keys.length >= 2) return { drill: "weak", reason: `Your weakest keys are ${f.keys.slice(0, 4).map((k) => k.toUpperCase()).join(", ")}.` };
  if (f.capitals) return { drill: "capitals", reason: "Capital letters are costing you accuracy." };
  if (f.marks.some((m) => PUNCTUATION.includes(m))) return { drill: "punctuation", reason: `The marks ${f.marks.slice(0, 3).join(" ")} trip you up.` };
  if (f.digits) return { drill: "numbers", reason: "The number row needs practice." };
  if (f.pairs.length) return { drill: "pairs", reason: `The pairs ${f.pairs.slice(0, 3).join(", ")} slow you down.` };
  const seen = Array.from(LETTERS).filter((c) => (stats.keys[c]?.h ?? 0) + (stats.keys[c]?.m ?? 0) >= 6).length;
  return seen < 20 ? { drill: "pangrams", reason: "Play a round with every letter so your weak keys can be found." } : { drill: "weak", reason: "No weak spot stands out: this keeps the whole keyboard sharp." };
}

// ------------------------------------------------------------------ campaign

/** Text for one source of a mission. Races and defence make their own. */
function sourcePassage(source: Source, rng: Rng, stats: KeyStats, seen: Record<string, number>): Passage {
  switch (source.type) {
    case "lesson":
      return prose(buildWords({ rng, bank: BANK, count: source.words, pool: "everyday", allowed: source.allowed.replace(/[^a-z]/g, ""), teach: source.teach.replace(/[^a-z]/g, ""), strength: 0.8 }).map((w, i) => {
        // the marks being taught are attached to words now and then
        const marks = Array.from(source.teach).filter((c) => !(c >= "a" && c <= "z"));
        return marks.length && i % 4 === 3 ? w + pick(rng, marks) : w;
      }).join(" "));
    case "words":
      return prose(
        buildText({
          rng,
          bank: BANK,
          count: source.words,
          pool: source.pool,
          top: source.top,
          minLength: source.minLength,
          maxLength: source.maxLength,
          teach: source.teach,
          focus: source.adaptive ? findFocus(stats) : null,
          strength: source.adaptive ? 0.9 : source.teach ? 0.8 : 0,
          capitals: source.capitals,
          punctuation: source.punctuation,
          numbers: source.numbers,
        }),
      );
    case "sentences":
      return prose(pickSentences({ rng, bank: BANK, count: source.count, features: source.features, maxLength: source.maxLength, minLength: source.minLength, focus: findFocus(stats) }).join(" "));
    case "timed":
      return prose(runningText({ rng, stats, chars: charsFor(source.seconds), kind: source.text, punctuation: source.text !== "words", used: new Set() }));
    case "numbers":
      return prose(numberDrill(rng, source.tokens, BANK));
    case "symbols":
      return prose(symbolDrill(rng, source.marks, source.tokens));
    case "code":
      return codePassage(snippetsFor({ rng, languages: source.languages, difficulty: source.difficulty, count: source.snippets, seen }));
    case "mixed": {
      const parts = source.parts.map((p) => sourcePassage(p, rng, stats, seen));
      return { text: parts.map((p) => p.text).join("\n"), code: parts.some((p) => p.code), snippets: parts.flatMap((p) => p.snippets), facts: [] };
    }
    case "race":
    case "defender":
      return prose("");
  }
}

/** What is typed in a campaign mission. */
export function levelPassage(level: LevelDef, rng: Rng, stats: KeyStats, seen: Record<string, number> = {}): Passage {
  return sourcePassage(level.source, rng, stats, seen);
}

/** Seconds on the clock for a timed mission, or null when the mission ends with its text. */
export const levelSeconds = (level: LevelDef): number | null => (level.source.type === "timed" ? level.source.seconds : null);

/** Words for enemies and race text: single words, weak keys favoured. */
export function wordStream(rng: Rng, stats: KeyStats, count: number, o: { minLength?: number; maxLength?: number; strength?: number; pool?: "common" | "everyday" | "all" | "long" } = {}): string[] {
  return buildWords({ rng, bank: BANK, count, pool: o.pool ?? "everyday", focus: findFocus(stats), strength: o.strength ?? 0.5, minLength: o.minLength, maxLength: o.maxLength });
}
