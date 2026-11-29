import type { KeyStats } from "../types";
import { featuresOf } from "../content/features";
import type { SentenceFeature } from "../content/types";
import { hardPairs, keyWeakness, weakKeys } from "./keystats";
import { LETTERS, PUNCTUATION, SYMBOLS } from "./layout";
import { int, pick, weighted, type Rng } from "./rng";

/**
 * Personalised practice text.
 *
 * Words are drawn from ordinary vocabulary, with those that contain the
 * player's weak letters and letter pairs made more likely. It stays natural:
 * most of the text is still everyday words, no word comes back within a
 * dozen words, and after a few demanding words an easy one follows. So the
 * weak keys come up far more often than usual without the text turning into
 * "bbb yyy ppp".
 */

export interface WordBank {
  /** Most common words first. */
  common: string[];
  extended: string[];
  long: string[];
  tricky: string[];
  sentences: string[];
}

/** What a player should work on. */
export interface Focus {
  /** Weak letters, weakest first. */
  keys: string[];
  /** Weak letter pairs. */
  pairs: string[];
  /** Weak punctuation marks and symbols. */
  marks: string[];
  capitals: boolean;
  digits: boolean;
}

export const NO_FOCUS: Focus = { keys: [], pairs: [], marks: [], capitals: false, digits: false };

/** The player's current weak spots, from the long-term statistics. */
export function findFocus(stats: KeyStats, opts: { keys?: number; among?: string } = {}): Focus {
  const seenLetters = Array.from(LETTERS).filter((c) => (stats.keys[c]?.h ?? 0) + (stats.keys[c]?.m ?? 0) >= 6).length;
  // Until most of the alphabet has been met there is nothing to compare: no focus yet.
  if (seenLetters < 8) return NO_FOCUS;
  const keys = weakKeys(stats, opts.among ?? LETTERS, opts.keys ?? 5, 0.34).filter((c) => (stats.keys[c]?.h ?? 0) + (stats.keys[c]?.m ?? 0) >= 6);
  const marks = weakKeys(stats, PUNCTUATION + SYMBOLS, 4, 0.4).filter((c) => (stats.keys[c]?.h ?? 0) + (stats.keys[c]?.m ?? 0) >= 6);
  const weakGroup = (g: { h: number; m: number; ea: number }) => g.h + g.m >= 20 && g.ea < 0.93;
  return { keys, pairs: hardPairs(stats, 5).map((p) => p.pair), marks, capitals: weakGroup(stats.caps), digits: weakGroup(stats.digits) };
}

export type Pool = "common" | "everyday" | "long" | "tricky" | "all";

export interface DrillOptions {
  rng: Rng;
  bank: WordBank;
  /** How many words. */
  count: number;
  pool?: Pool;
  /** Only words spelt with these letters (a lesson that has introduced only some keys). */
  allowed?: string;
  /** Keys a lesson is introducing: favoured like weak keys. */
  teach?: string;
  focus?: Focus | null;
  /** 0 = ordinary text … 1 = as much of the focus as stays natural. */
  strength?: number;
  /** Only the first N words of the pool (N most common): easier vocabulary. */
  top?: number;
  minLength?: number;
  maxLength?: number;
}

function poolWords(bank: WordBank, pool: Pool): string[] {
  switch (pool) {
    case "common":
      return bank.common;
    case "long":
      return bank.long;
    case "tricky":
      return bank.tricky;
    case "all":
      return [...bank.common, ...bank.extended, ...bank.long];
    default:
      return [...bank.common, ...bank.extended];
  }
}

const count = (word: string, ch: string) => {
  let n = 0;
  for (const c of word) if (c === ch) n++;
  return n;
};

/** Made-up but typeable "words" from a small set of keys, for the first lessons where real words are scarce. */
export function pseudoWord(rng: Rng, allowed: string, teach = ""): string {
  const keys = Array.from(allowed);
  const vowels = keys.filter((c) => "aeiou".includes(c));
  const cons = keys.filter((c) => !"aeiou".includes(c) && c >= "a" && c <= "z");
  const len = int(rng, 2, 4);
  let out = "";
  for (let i = 0; i < len; i++) {
    // alternate consonant and vowel where both exist, and bring in the new keys often
    const wantVowel = vowels.length > 0 && (cons.length === 0 || (i % 2 === 1) === (out[0] ? !"aeiou".includes(out[0]) : true));
    const from = wantVowel ? vowels : cons.length ? cons : keys;
    const taught = from.filter((c) => teach.includes(c));
    const ch = taught.length && rng() < 0.55 ? pick(rng, taught) : pick(rng, from);
    // never three of the same in a row
    out += out.length >= 2 && out[out.length - 1] === ch && out[out.length - 2] === ch ? pick(rng, keys.filter((c) => c !== ch && c >= "a" && c <= "z")) ?? ch : ch;
  }
  return out;
}

/** Words for a drill. */
export function buildWords(o: DrillOptions): string[] {
  const { rng, bank } = o;
  const strength = Math.max(0, Math.min(1, o.strength ?? 0.7));
  const focus = o.focus ?? NO_FOCUS;
  let words = poolWords(bank, o.pool ?? "everyday");
  if (o.top) words = words.slice(0, o.top);
  if (o.minLength || o.maxLength) words = words.filter((w) => w.length >= (o.minLength ?? 1) && w.length <= (o.maxLength ?? 99));
  const allowed = o.allowed ? new Set(Array.from(o.allowed)) : null;
  if (allowed) words = words.filter((w) => w.length >= 2 && Array.from(w).every((c) => allowed.has(c)));

  const teach = o.teach ?? "";
  const keyWeight = new Map<string, number>();
  focus.keys.forEach((k, i) => keyWeight.set(k, 1 - i * 0.12));
  for (const k of teach) keyWeight.set(k, Math.max(keyWeight.get(k) ?? 0, 1));
  const total = words.length;
  const weightOf = (w: string, i: number, lean: number) => {
    // earlier words are more common, so more likely
    const base = 1 + (1 - i / Math.max(1, total)) * 0.8;
    if (!lean) return base;
    let hit = 0;
    for (const [k, kw] of keyWeight) hit += Math.min(2, count(w, k)) * kw;
    for (const p of focus.pairs) if (w.includes(p)) hit += 1.4;
    // a short word made mostly of weak keys would be harsh: judge by share of the word, softened
    return base * (1 + lean * 5 * (hit / Math.sqrt(w.length + 2)));
  };
  const isHeavy = (w: string) => {
    let hit = 0;
    for (const k of keyWeight.keys()) hit += count(w, k);
    return hit >= 2 || focus.pairs.some((p) => w.includes(p));
  };

  const out: string[] = [];
  const recent: string[] = [];
  let heavyRun = 0;
  // very few real words fit (first lessons): mix in made-up ones from the same keys
  const scarce = allowed != null && words.length < 24;
  const indexed = words.map((w, i) => ({ w, i }));
  for (let n = 0; n < o.count; n++) {
    let word = "";
    if (scarce && (words.length === 0 || rng() < (words.length < 8 ? 0.75 : 0.45))) {
      word = pseudoWord(rng, o.allowed!, teach);
    } else {
      // after three demanding words in a row, an easy one
      const lean = heavyRun >= 3 ? 0 : strength;
      const free = indexed.filter((x) => !recent.includes(x.w));
      const from = free.length ? free : indexed;
      word = weighted(rng, from, (x) => weightOf(x.w, x.i, lean)).w;
    }
    if (!word) continue;
    heavyRun = isHeavy(word) ? heavyRun + 1 : 0;
    out.push(word);
    recent.push(word);
    if (recent.length > 12) recent.shift();
  }
  return out;
}

export interface TextOptions extends DrillOptions {
  /** Share of words that start with a capital, 0 to 1. */
  capitals?: number;
  /** Share of words followed by a punctuation mark, 0 to 1. */
  punctuation?: number;
  /** Share of words replaced by a number, 0 to 1. */
  numbers?: number;
  /** Which marks may be used (weak ones can be passed here to bring them up). */
  marks?: string;
}

const NUMBER_SHAPES = ["#", "##", "###", "####", "#,###", "#.#", "##.##", "#:##", "##%", "$##", "$#.##", "20##", "#/##", "###-####", "(##)"];

export function numberToken(rng: Rng): string {
  return pick(rng, NUMBER_SHAPES).replace(/#/g, () => String(int(rng, 0, 9))).replace(/^0(\d)/, "1$1");
}

/** A line of practice text: words, with capitals, punctuation and numbers mixed in when asked for. */
export function buildText(o: TextOptions): string {
  const words = buildWords(o);
  const marks = Array.from(o.marks ?? ",.").filter((m) => ",.;:?!".includes(m));
  const enders = marks.filter((m) => ".?!".includes(m));
  const { rng } = o;
  let sentenceStart = !!(o.capitals || o.punctuation);
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    if (o.numbers && rng() < o.numbers) w = numberToken(rng);
    else if (sentenceStart || (o.capitals && rng() < o.capitals)) w = w[0].toUpperCase() + w.slice(1);
    sentenceStart = false;
    const last = i === words.length - 1;
    if (o.punctuation && marks.length && (rng() < o.punctuation || (last && enders.length))) {
      const m = last && enders.length ? pick(rng, enders) : pick(rng, marks);
      w += m;
      sentenceStart = ".?!".includes(m);
    }
    out.push(w);
  }
  return out.join(" ");
}

/** Sentences that exercise particular marks, or the player's weak letters. */
export function pickSentences(o: { rng: Rng; bank: WordBank; count: number; features?: SentenceFeature[]; focus?: Focus | null; maxLength?: number; minLength?: number; exclude?: Set<string> }): string[] {
  const { rng, bank } = o;
  const focus = o.focus ?? NO_FOCUS;
  let pool = bank.sentences.filter((s) => s.length <= (o.maxLength ?? 999) && s.length >= (o.minLength ?? 0) && !o.exclude?.has(s));
  if (o.features?.length) {
    const wanted = pool.filter((s) => featuresOf(s).some((f) => o.features!.includes(f)));
    if (wanted.length >= Math.min(o.count, 4)) pool = wanted;
  }
  const out: string[] = [];
  const left = [...pool];
  while (out.length < o.count && left.length) {
    const s = weighted(rng, left, (text) => {
      const lower = text.toLowerCase();
      let hit = 0;
      for (const k of focus.keys) hit += count(lower, k);
      for (const m of focus.marks) hit += count(text, m) * 3;
      return 1 + (3 * hit) / Math.sqrt(text.length);
    });
    out.push(s);
    left.splice(left.indexOf(s), 1);
  }
  return out;
}

/** Characters that fit a player's weak marks into a line of symbols practice ("x = (a + b) * 2;" style fragments). */
export function symbolDrill(rng: Rng, marks: string, countTokens: number): string {
  const all = Array.from(marks.length ? marks : SYMBOLS + PUNCTUATION).filter((c) => c !== " ");
  const names = ["x", "y", "n", "i", "a", "b", "sum", "key", "val", "id", "ok", "len", "max", "min", "row", "col", "tmp", "res"];
  const shapes: ((m: string) => string)[] = [
    (m) => `${pick(rng, names)}${m}${pick(rng, names)}`,
    (m) => `${m}${pick(rng, names)}`,
    (m) => `${pick(rng, names)}${m}`,
    (m) => `${pick(rng, names)} ${m} ${int(rng, 0, 99)}`,
    (m) => `${m}${int(rng, 0, 9)}${m}`,
  ];
  const pairs: Record<string, string> = { "(": ")", "[": "]", "{": "}", "<": ">", '"': '"', "'": "'", "`": "`" };
  const out: string[] = [];
  for (let i = 0; i < countTokens; i++) {
    const m = pick(rng, all);
    out.push(pairs[m] ? `${m}${pick(rng, names)}${pairs[m]}` : pick(rng, shapes)(m));
  }
  return out.join(" ");
}

/** Digits practice: numbers in the shapes they are met in (prices, times, dates, percentages). */
export function numberDrill(rng: Rng, countTokens: number, bank?: WordBank): string {
  const out: string[] = [];
  for (let i = 0; i < countTokens; i++) {
    out.push(numberToken(rng));
    if (bank && rng() < 0.35) out.push(pick(rng, bank.common.slice(0, 200)));
  }
  return out.join(" ");
}

/** How much of `text` is made of the given keys, 0 to 1 (used to check that a drill really leans on them). */
export function shareOf(text: string, keys: string[]): number {
  const letters = Array.from(text.toLowerCase()).filter((c) => c !== " ");
  if (!letters.length) return 0;
  return letters.filter((c) => keys.includes(c)).length / letters.length;
}

/** A short description of what a player should practise, for the dashboard. */
export function describeFocus(stats: KeyStats, focus: Focus): string {
  const parts: string[] = [];
  if (focus.keys.length) parts.push(`the keys ${focus.keys.slice(0, 4).map((k) => k.toUpperCase()).join(", ")}`);
  if (focus.pairs.length) parts.push(`the pairs ${focus.pairs.slice(0, 3).join(", ")}`);
  if (focus.capitals) parts.push("capital letters");
  if (focus.marks.length) parts.push(`the marks ${focus.marks.slice(0, 3).join(" ")}`);
  if (focus.digits) parts.push("numbers");
  if (!parts.length) {
    const unseen = Array.from(LETTERS).filter((c) => keyWeakness(stats.keys[c]) === 0.5).length;
    return unseen > 10 ? "Play a few rounds and your weak keys will show up here." : "No weak spots stand out. Keep the whole keyboard warm.";
  }
  return `Work on ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}.`;
}
