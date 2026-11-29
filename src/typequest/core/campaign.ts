import type { CodeLanguage, SentenceFeature } from "../content/types";
import type { CampaignState, LevelProgress } from "../types";
import type { Pool } from "./adaptive";
import type { ErrorMode } from "./engine";

/**
 * The campaign: eight worlds, each a path of six missions and a boss.
 *
 * A mission is passed with one star and can be replayed for up to three. The
 * next world opens when the boss of the one before is beaten, and a boss can
 * only be beaten by typing at the speed and accuracy it asks for, so getting
 * further always means the typing itself got better. A placement trial lets
 * someone who already types well start further along.
 */

/** Where a mission's text comes from. */
export type Source =
  | { type: "lesson"; allowed: string; teach: string; words: number }
  | { type: "words"; pool: Pool; words: number; top?: number; minLength?: number; maxLength?: number; teach?: string; adaptive?: boolean; capitals?: number; punctuation?: number; numbers?: number }
  | { type: "sentences"; count: number; features?: SentenceFeature[]; maxLength?: number; minLength?: number }
  | { type: "timed"; seconds: number; text: "words" | "sentences" | "mixed" }
  | { type: "numbers"; tokens: number }
  | { type: "symbols"; marks: string; tokens: number }
  | { type: "code"; languages: CodeLanguage[]; difficulty: [number, number]; snippets: number }
  | { type: "race"; rivals: number[]; distance: number }
  | { type: "defender"; wave: number }
  | { type: "mixed"; parts: Source[] };

/** What kind of typing a mission is, for the ranks ("shown ability across different exercises"). */
export type Discipline = "words" | "sentences" | "symbols" | "programming" | "endurance" | "racing" | "defence";

export interface Par {
  wpm: number;
  accuracy: number;
}

export interface BossDef {
  name: string;
  /** What it says before the fight, and when it loses. */
  intro: string;
  defeat: string;
  /** Hits it can take: one per character typed, more with a combo. */
  hp: number;
  /** Milliseconds between its attacks at the start; it speeds up as it weakens. */
  attackMs: number;
  /** Mistakes each add this much to its attack charge, 0 to 1. */
  errorCharge: number;
  hearts: number;
}

export interface LevelDef {
  id: string;
  world: number;
  /** 1 to 7; 7 is the boss. */
  index: number;
  title: string;
  /** One line under the title. */
  brief: string;
  /** A tip shown before the mission starts. */
  tip?: string;
  source: Source;
  discipline: Discipline;
  /** Speed and accuracy for two stars. One star takes three quarters of the speed and four points less accuracy; three stars 30% more speed and 2.5 points more accuracy. */
  par: Par;
  /** Forces how mistakes are handled, whatever the player's setting. */
  errorMode?: ErrorMode;
  /** The mission ends when this many mistakes have been made. */
  maxErrors?: number;
  /** Always show the on-screen keyboard (the first lessons). */
  guide?: boolean;
  boss?: BossDef;
}

export interface WorldDef {
  n: number;
  id: string;
  name: string;
  tagline: string;
  /** What the world looks like on the map. */
  biome: "valley" | "hills" | "forest" | "city" | "highway" | "space" | "arena" | "summit";
  color: string;
  color2: string;
  /** What beating its boss gives besides coins. */
  trophy: string;
  levels: LevelDef[];
}

const HOME = "asdfjkl;";

function world(n: number, id: string, name: string, tagline: string, biome: WorldDef["biome"], color: string, color2: string, trophy: string, levels: Omit<LevelDef, "id" | "world" | "index">[]): WorldDef {
  return { n, id, name, tagline, biome, color, color2, trophy, levels: levels.map((l, i) => ({ ...l, id: `w${n}-${i + 1}`, world: n, index: i + 1 })) };
}

export const WORLDS: WorldDef[] = [
  world(1, "foundations", "Keyboard Foundations", "Find every letter without looking.", "valley", "#34d399", "#22d3ee", "Key of the Valley", [
    { title: "Home Base", brief: "The eight keys your fingers rest on.", tip: "Rest your index fingers on F and J: both have a small bump. Keep your eyes on the screen.", source: { type: "lesson", allowed: HOME, teach: "asdfjkl;", words: 26 }, discipline: "words", par: { wpm: 9, accuracy: 92 }, errorMode: "stop", guide: true },
    { title: "The Index Reach", brief: "G and H: one step inwards.", tip: "Stretch the index finger sideways and come straight back to F or J.", source: { type: "lesson", allowed: HOME + "gh", teach: "gh", words: 28 }, discipline: "words", par: { wpm: 10, accuracy: 92 }, errorMode: "stop", guide: true },
    { title: "Upper Deck", brief: "E, I, R and U join in.", tip: "Reach up with the same finger that owns the key below, then return home.", source: { type: "lesson", allowed: HOME + "gheiru", teach: "eiru", words: 30 }, discipline: "words", par: { wpm: 11, accuracy: 92 }, errorMode: "stop", guide: true },
    { title: "Across the Top", brief: "T, Y, O, P, W and Q complete the top row.", tip: "T and Y belong to the index fingers. Y is the long reach for the right one.", source: { type: "lesson", allowed: HOME + "gheirutyopwq", teach: "tyopwq", words: 32 }, discipline: "words", par: { wpm: 12, accuracy: 92 }, errorMode: "stop", guide: true },
    { title: "The Lower Row", brief: "N, M, V and C.", tip: "Curl the finger down and in. V and N sit just under your index fingers.", source: { type: "lesson", allowed: HOME + "gheirutyopwqnmvc", teach: "nmvc", words: 32 }, discipline: "words", par: { wpm: 13, accuracy: 92 }, errorMode: "stop", guide: true },
    { title: "The Corners", brief: "B, X, Z, the comma and the full stop.", tip: "B is typed with the LEFT index finger. It is the reach most people get wrong.", source: { type: "lesson", allowed: "abcdefghijklmnopqrstuvwxyz;,.", teach: "bxz,.", words: 34 }, discipline: "words", par: { wpm: 13, accuracy: 92 }, errorMode: "stop", guide: true },
    {
      title: "The Gatekeeper", brief: "Every letter, no peeking.", source: { type: "words", pool: "common", top: 300, words: 60 }, discipline: "words", par: { wpm: 16, accuracy: 93 }, errorMode: "stop",
      boss: { name: "The Gatekeeper", intro: "Twenty-six keys guard this gate. Show me that you know each one.", defeat: "The gate opens. Your fingers know the way now.", hp: 260, attackMs: 9000, errorCharge: 0.12, hearts: 4 },
    },
  ]),
  world(2, "fingers", "Finger Mastery", "Every finger pulls its weight.", "hills", "#a3e635", "#34d399", "Sentinel's Gauntlet", [
    { title: "Little Fingers", brief: "Q, A, Z and P: the outer edges.", tip: "The little fingers are the weakest. Let them reach; do not move the whole hand.", source: { type: "words", pool: "everyday", words: 34, teach: "qazp" }, discipline: "words", par: { wpm: 16, accuracy: 93 }, errorMode: "stop" },
    { title: "Ring and Middle", brief: "W, S, X, O, L and E, D, C, I, K.", source: { type: "words", pool: "everyday", words: 36, teach: "wsxolk" }, discipline: "words", par: { wpm: 18, accuracy: 93 }, errorMode: "stop" },
    { title: "Index Sprint", brief: "Two columns each: R T F G V B and Y U H J N M.", tip: "Your index fingers do a third of all the typing. B, Y, T and N are their long reaches.", source: { type: "words", pool: "everyday", words: 38, teach: "bytnvg" }, discipline: "words", par: { wpm: 19, accuracy: 93 }, errorMode: "stop" },
    { title: "Shift Work", brief: "Capitals with the opposite hand.", tip: "Hold Shift with the little finger of the hand that is NOT typing the letter.", source: { type: "words", pool: "common", top: 400, words: 36, capitals: 0.5 }, discipline: "words", par: { wpm: 18, accuracy: 93 } },
    { title: "Number Row", brief: "0 to 9 without looking down.", tip: "Each finger reaches straight up from its home key: 4 and 5 are left index, 6 and 7 right index.", source: { type: "numbers", tokens: 30 }, discipline: "symbols", par: { wpm: 11, accuracy: 92 } },
    { title: "Twin Letters", brief: "Double letters and awkward pairs.", source: { type: "words", pool: "tricky", words: 30 }, discipline: "words", par: { wpm: 18, accuracy: 93 } },
    {
      title: "The Sentinel", brief: "All ten fingers, capitals and numbers.", source: { type: "words", pool: "everyday", words: 70, capitals: 0.2, numbers: 0.08 }, discipline: "words", par: { wpm: 22, accuracy: 93 },
      boss: { name: "The Ten-Fingered Sentinel", intro: "A chain is as strong as its weakest finger. Which one is yours?", defeat: "No weak link left. Pass, typist.", hp: 340, attackMs: 8500, errorCharge: 0.14, hearts: 4 },
    },
  ]),
  world(3, "words", "Word Explorer", "From single letters to whole words.", "forest", "#22d3ee", "#38bdf8", "Lexicon's Quill", [
    { title: "The First Hundred", brief: "The hundred words that make up half of all writing.", source: { type: "words", pool: "common", top: 100, words: 50 }, discipline: "words", par: { wpm: 24, accuracy: 94 } },
    { title: "Everyday Words", brief: "The four hundred most common.", source: { type: "words", pool: "common", top: 400, words: 55 }, discipline: "words", par: { wpm: 25, accuracy: 94 } },
    { title: "Longer Roads", brief: "Words of six letters and more.", source: { type: "words", pool: "everyday", words: 45, minLength: 6 }, discipline: "words", par: { wpm: 25, accuracy: 94 } },
    { title: "Double Trouble", brief: "The words everyone mistypes.", source: { type: "words", pool: "tricky", words: 40 }, discipline: "words", par: { wpm: 23, accuracy: 94 } },
    { title: "Wide Vocabulary", brief: "Common, uncommon and long, all mixed.", source: { type: "words", pool: "all", words: 55 }, discipline: "words", par: { wpm: 26, accuracy: 94 } },
    { title: "Weak Spot Hunt", brief: "Built around the keys you find hardest.", tip: "This mission is different for everyone: it is made from your own weakest keys.", source: { type: "words", pool: "everyday", words: 55, adaptive: true }, discipline: "words", par: { wpm: 25, accuracy: 95 } },
    {
      title: "The Lexicon", brief: "A flood of words.", source: { type: "words", pool: "all", words: 90 }, discipline: "words", par: { wpm: 30, accuracy: 94 },
      boss: { name: "The Lexicon", intro: "I have swallowed every word ever written. You will choke on them.", defeat: "Out of words. That has never happened before.", hp: 460, attackMs: 8000, errorCharge: 0.16, hearts: 3 },
    },
  ]),
  world(4, "sentences", "Sentence City", "Capitals, commas and everything between.", "city", "#38bdf8", "#818cf8", "Editor's Red Pen", [
    { title: "Full Stops", brief: "Plain sentences: a capital to open, a full stop to close.", source: { type: "sentences", count: 6, features: ["plain"], maxLength: 90 }, discipline: "sentences", par: { wpm: 27, accuracy: 94 } },
    { title: "Comma Avenue", brief: "Pauses in the right places.", source: { type: "sentences", count: 6, features: ["comma"] }, discipline: "sentences", par: { wpm: 28, accuracy: 94 } },
    { title: "Question Square", brief: "Question marks and exclamation marks.", tip: "Both need Shift: ? with the left Shift, ! with the right.", source: { type: "sentences", count: 7, features: ["question", "exclaim"] }, discipline: "sentences", par: { wpm: 28, accuracy: 94 } },
    { title: "Apostrophe Alley", brief: "It's, don't, and \"quoted speech\".", source: { type: "sentences", count: 6, features: ["apostrophe", "quotes"] }, discipline: "sentences", par: { wpm: 28, accuracy: 94 } },
    { title: "Colon Bridge", brief: "Colons, semicolons, dashes and brackets.", source: { type: "sentences", count: 6, features: ["colon", "semicolon", "dash", "parens"] }, discipline: "sentences", par: { wpm: 27, accuracy: 94 } },
    { title: "Names and Numbers", brief: "Places, people and figures.", source: { type: "sentences", count: 6, features: ["caps", "numbers"] }, discipline: "sentences", par: { wpm: 27, accuracy: 94 } },
    {
      title: "The Editor", brief: "Every mark on the page.", source: { type: "sentences", count: 9, minLength: 60 }, discipline: "sentences", par: { wpm: 34, accuracy: 95 },
      boss: { name: "The Editor", intro: "A misplaced comma is a crime. Let us see your record.", defeat: "Not a mark out of place. Published.", hp: 560, attackMs: 7500, errorCharge: 0.18, hearts: 3 },
    },
  ]),
  world(5, "highway", "Speed Highway", "Accuracy is in place. Now let it flow.", "highway", "#f472b6", "#fb923c", "Vanta's Chequered Flag", [
    { title: "Warm-up Lap", brief: "Thirty seconds, as many clean words as you can.", source: { type: "timed", seconds: 30, text: "words" }, discipline: "words", par: { wpm: 34, accuracy: 94 } },
    { title: "Rookie Race", brief: "Three rivals, one stretch of road.", tip: "Clean words charge the nitro. A mistake costs momentum, so do not rush.", source: { type: "race", rivals: [24, 28, 31], distance: 520 }, discipline: "racing", par: { wpm: 30, accuracy: 93 } },
    { title: "Rhythm Road", brief: "A minute at an even pace.", tip: "Speed comes from rhythm, not from rushing. Type like a metronome.", source: { type: "timed", seconds: 60, text: "words" }, discipline: "words", par: { wpm: 36, accuracy: 95 } },
    { title: "Nitro School", brief: "Chain clean words to keep the boost alive.", source: { type: "race", rivals: [30, 34, 37, 40], distance: 640 }, discipline: "racing", par: { wpm: 36, accuracy: 94 } },
    { title: "The Long Haul", brief: "Two minutes without lifting off.", source: { type: "timed", seconds: 120, text: "mixed" }, discipline: "sentences", par: { wpm: 36, accuracy: 95 } },
    { title: "Night Run", brief: "Five rivals under the neon.", source: { type: "race", rivals: [33, 36, 39, 42, 45], distance: 760 }, discipline: "racing", par: { wpm: 40, accuracy: 94 } },
    {
      title: "Vanta", brief: "The unbeaten champion of the highway.", source: { type: "race", rivals: [46], distance: 900 }, discipline: "racing", par: { wpm: 44, accuracy: 95 },
      boss: { name: "Vanta", intro: "Nobody has seen my tail lights and caught them. Try to keep up.", defeat: "You were in my mirrors, and then you were not. Respect.", hp: 0, attackMs: 0, errorCharge: 0, hearts: 0 },
    },
  ]),
  world(6, "programming", "Programming Universe", "Brackets, operators and real code.", "space", "#a78bfa", "#22d3ee", "Kernel Fragment", [
    { title: "Bracket Shores", brief: "( ) [ ] { } and < >.", tip: "All the brackets belong to the right hand. Reach, do not hunt.", source: { type: "symbols", marks: "()[]{}<>", tokens: 34 }, discipline: "symbols", par: { wpm: 14, accuracy: 93 } },
    { title: "Operator Orbit", brief: "= + - * / % ! & | and friends.", source: { type: "symbols", marks: "=+-*/%!&|_;:", tokens: 36 }, discipline: "symbols", par: { wpm: 15, accuracy: 93 } },
    { title: "Terminal Station", brief: "Command lines, typed like you mean it.", source: { type: "code", languages: ["terminal"], difficulty: [1, 2], snippets: 5 }, discipline: "programming", par: { wpm: 20, accuracy: 94 } },
    { title: "Python Nebula", brief: "Clean, indented, readable.", source: { type: "code", languages: ["python"], difficulty: [1, 2], snippets: 4 }, discipline: "programming", par: { wpm: 20, accuracy: 94 } },
    { title: "Script Belt", brief: "JavaScript and TypeScript.", source: { type: "code", languages: ["javascript", "typescript"], difficulty: [2, 3], snippets: 3 }, discipline: "programming", par: { wpm: 20, accuracy: 94 } },
    { title: "Data Cluster", brief: "JSON, SQL and markup.", source: { type: "code", languages: ["json", "sql", "htmlcss"], difficulty: [2, 3], snippets: 3 }, discipline: "programming", par: { wpm: 20, accuracy: 94 } },
    {
      title: "The Kernel", brief: "Break into the core, one line at a time.", source: { type: "code", languages: ["python", "javascript", "typescript", "sql", "powershell", "terminal"], difficulty: [2, 3], snippets: 5 }, discipline: "programming", par: { wpm: 24, accuracy: 95 },
      boss: { name: "The Kernel", intro: "ACCESS DENIED. Every stray character feeds my firewall.", defeat: "ROOT ACCESS GRANTED. Syntax flawless.", hp: 620, attackMs: 9500, errorCharge: 0.2, hearts: 3 },
    },
  ]),
  world(7, "precision", "Precision Arena", "Fast is nothing without exact.", "arena", "#fb7185", "#fbbf24", "Perfectionist's Seal", [
    { title: "No Way Back", brief: "Backspace is switched off. Every key stays.", tip: "Slow down by a tenth. A clean line at a calm pace beats a fast one full of holes.", source: { type: "words", pool: "everyday", words: 60 }, discipline: "words", par: { wpm: 38, accuracy: 96.5 }, errorMode: "flow" },
    { title: "Three Strikes", brief: "The third mistake ends the mission.", source: { type: "words", pool: "everyday", words: 70 }, discipline: "words", par: { wpm: 38, accuracy: 97 }, errorMode: "stop", maxErrors: 3 },
    { title: "Number Cruncher", brief: "Prices, dates, times and percentages.", source: { type: "numbers", tokens: 40 }, discipline: "symbols", par: { wpm: 18, accuracy: 96 } },
    { title: "Mixed Case", brief: "Capitals and marks, densely packed.", source: { type: "sentences", count: 7, features: ["caps", "quotes", "colon", "semicolon", "parens"], minLength: 70 }, discipline: "sentences", par: { wpm: 38, accuracy: 96.5 } },
    { title: "Symbol Storm", brief: "Every symbol on the keyboard.", source: { type: "symbols", marks: "`~@#$%^&*_=+[]{}\\|<>/()!?:;'\"-", tokens: 44 }, discipline: "symbols", par: { wpm: 17, accuracy: 96 } },
    { title: "The Long Clean", brief: "A hundred words, two mistakes at most.", source: { type: "words", pool: "all", words: 100 }, discipline: "words", par: { wpm: 40, accuracy: 97.5 }, errorMode: "stop", maxErrors: 3 },
    {
      title: "The Perfectionist", brief: "It punishes every slip.", source: { type: "mixed", parts: [{ type: "sentences", count: 5, minLength: 60 }, { type: "words", pool: "tricky", words: 30 }, { type: "numbers", tokens: 12 }] }, discipline: "sentences", par: { wpm: 44, accuracy: 97 },
      boss: { name: "The Perfectionist", intro: "Ninety-nine percent is another word for wrong.", defeat: "Flawless. I have nothing left to correct.", hp: 700, attackMs: 8000, errorCharge: 0.3, hearts: 3 },
    },
  ]),
  world(8, "master", "Master Typist", "Everything, at once, for as long as it takes.", "summit", "#fbbf24", "#f472b6", "Grandmaster's Crown", [
    { title: "Three-Minute Trial", brief: "Real sentences for three full minutes.", source: { type: "timed", seconds: 180, text: "sentences" }, discipline: "endurance", par: { wpm: 44, accuracy: 96 } },
    { title: "Polyglot", brief: "Words, sentences, numbers and code in one run.", source: { type: "mixed", parts: [{ type: "words", pool: "all", words: 30 }, { type: "sentences", count: 3, minLength: 60 }, { type: "numbers", tokens: 10 }, { type: "code", languages: ["python", "javascript", "sql"], difficulty: [2, 2], snippets: 1 }] }, discipline: "programming", par: { wpm: 36, accuracy: 96 } },
    { title: "Defender Elite", brief: "Hold the line to wave eight.", source: { type: "defender", wave: 8 }, discipline: "defence", par: { wpm: 0, accuracy: 93 } },
    { title: "Grand Prix", brief: "Six of the fastest on the road.", source: { type: "race", rivals: [44, 48, 51, 54, 57, 60], distance: 1000 }, discipline: "racing", par: { wpm: 52, accuracy: 95 } },
    { title: "Five-Minute Marathon", brief: "Endurance at full concentration.", source: { type: "timed", seconds: 300, text: "mixed" }, discipline: "endurance", par: { wpm: 46, accuracy: 96 } },
    { title: "The Gauntlet", brief: "Everything you have learned; three mistakes allowed.", source: { type: "mixed", parts: [{ type: "words", pool: "all", words: 40 }, { type: "sentences", count: 4, minLength: 70 }, { type: "symbols", marks: "()[]{}=+-*/<>", tokens: 12 }] }, discipline: "sentences", par: { wpm: 44, accuracy: 97.5 }, errorMode: "stop", maxErrors: 3 },
    {
      title: "The Grandmaster", brief: "The last keyboard standing.", source: { type: "mixed", parts: [{ type: "sentences", count: 6, minLength: 70 }, { type: "words", pool: "long", words: 24 }, { type: "code", languages: ["typescript", "python"], difficulty: [2, 3], snippets: 1 }, { type: "sentences", count: 4, minLength: 80 }] }, discipline: "sentences", par: { wpm: 50, accuracy: 96.5 },
      boss: { name: "The Grandmaster", intro: "I learned on a typewriter with a missing E. Impress me.", defeat: "The crown is yours. Wear it lightly, and keep practising.", hp: 900, attackMs: 7000, errorCharge: 0.24, hearts: 3 },
    },
  ]),
];

export const LEVELS: LevelDef[] = WORLDS.flatMap((w) => w.levels);
const BY_ID = new Map(LEVELS.map((l) => [l.id, l]));

export function levelById(id: string): LevelDef | undefined {
  return BY_ID.get(id);
}

export function worldOf(level: LevelDef): WorldDef {
  return WORLDS[level.world - 1];
}

export const isBoss = (l: LevelDef) => !!l.boss;

export const MAX_STARS = LEVELS.length * 3;

// ------------------------------------------------------------------ stars

export interface StarRule {
  wpm: number;
  accuracy: number;
}

/** What one, two and three stars take. */
export function starRules(level: LevelDef): [StarRule, StarRule, StarRule] {
  const { wpm, accuracy } = level.par;
  const r = (v: number) => Math.round(v * 2) / 2;
  return [
    { wpm: Math.round(wpm * 0.75), accuracy: r(accuracy - 4) },
    { wpm, accuracy },
    { wpm: Math.round(wpm * 1.3), accuracy: Math.min(99.5, r(accuracy + 2.5)) },
  ];
}

export interface LevelRun {
  wpm: number;
  accuracy: number;
  /** The text was typed to the end (or the clock ran out in a timed mission). */
  finished: boolean;
  /** Races: finishing place and number of cars. Defender: wave reached. Boss fights: whether the boss fell. */
  place?: number;
  racers?: number;
  wave?: number;
  bossDefeated?: boolean;
}

/** Stars earned by a run: 0 means not passed. */
export function starsFor(level: LevelDef, run: LevelRun): number {
  if (!run.finished) return 0;
  const [one, two, three] = starRules(level);
  if (level.source.type === "race") {
    // a race is decided on the road, with a floor under the accuracy
    if (run.accuracy < one.accuracy || run.place == null) return 0;
    if (level.boss) return run.place === 1 ? (run.accuracy >= three.accuracy ? 3 : run.accuracy >= two.accuracy ? 2 : 1) : 0;
    const podium = Math.min(3, run.racers ?? 4);
    return run.place === 1 ? 3 : run.place === 2 ? 2 : run.place <= podium ? 1 : 0;
  }
  if (level.source.type === "defender") {
    const target = level.source.wave;
    const wave = run.wave ?? 0;
    if (wave < target || run.accuracy < one.accuracy) return 0;
    return wave >= target + 6 ? 3 : wave >= target + 3 ? 2 : 1;
  }
  if (level.boss && !run.bossDefeated) return 0;
  const meets = (r: StarRule) => run.wpm >= r.wpm && run.accuracy >= r.accuracy;
  return meets(three) ? 3 : meets(two) ? 2 : meets(one) ? 1 : 0;
}

// ------------------------------------------------------------------ progress

export function emptyCampaign(): CampaignState {
  return { v: 1, levels: {}, claimed: [], placedWorld: 1 };
}

export function normalizeCampaign(raw: unknown): CampaignState {
  const out = emptyCampaign();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<CampaignState>;
  for (const [id, p] of Object.entries(r.levels ?? {})) {
    if (!BY_ID.has(id) || !p || typeof p !== "object") continue;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
    out.levels[id] = { stars: Math.max(0, Math.min(3, Math.round(n(p.stars)))), bestWpm: Math.max(0, n(p.bestWpm)), bestAccuracy: Math.max(0, Math.min(100, n(p.bestAccuracy))), plays: Math.max(0, Math.round(n(p.plays))), clearedAt: typeof p.clearedAt === "number" ? p.clearedAt : null };
  }
  out.claimed = Array.isArray(r.claimed) ? r.claimed.filter((x): x is string => typeof x === "string") : [];
  out.placedWorld = Math.max(1, Math.min(WORLDS.length, Math.round(typeof r.placedWorld === "number" ? r.placedWorld : 1)));
  return out;
}

export const starsOf = (c: CampaignState, id: string) => c.levels[id]?.stars ?? 0;

export function worldStars(c: CampaignState, w: WorldDef): number {
  return w.levels.reduce((n, l) => n + starsOf(c, l.id), 0);
}

export function totalStars(c: CampaignState): number {
  return WORLDS.reduce((n, w) => n + worldStars(c, w), 0);
}

export function bossBeaten(c: CampaignState, worldN: number): boolean {
  const boss = WORLDS[worldN - 1]?.levels.find(isBoss);
  return !!boss && starsOf(c, boss.id) > 0;
}

export function bossesBeaten(c: CampaignState): number {
  return WORLDS.filter((w) => bossBeaten(c, w.n)).length;
}

/** A world is open when it is the first, when the boss before it is beaten, or when the placement trial opened it. */
export function worldOpen(c: CampaignState, worldN: number): boolean {
  return worldN <= 1 || worldN <= c.placedWorld || bossBeaten(c, worldN - 1);
}

/** A mission is open when its world is and the mission before it has a star. */
export function levelOpen(c: CampaignState, level: LevelDef): boolean {
  if (!worldOpen(c, level.world)) return false;
  if (level.index === 1) return true;
  return starsOf(c, `w${level.world}-${level.index - 1}`) > 0;
}

/** Where "Continue campaign" goes: the first open mission without a star, in the furthest world that is open. */
export function nextLevel(c: CampaignState): LevelDef | null {
  for (let i = WORLDS.length - 1; i >= 0; i--) {
    if (!worldOpen(c, WORLDS[i].n)) continue;
    const open = WORLDS[i].levels.find((l) => levelOpen(c, l) && starsOf(c, l.id) === 0);
    if (open) return open;
    // this world is finished and the next is not open: nothing further on, look for unfinished business behind
    break;
  }
  return LEVELS.find((l) => levelOpen(c, l) && starsOf(c, l.id) === 0) ?? null;
}

/** The world to start in after the placement trial: nobody skips past a world they would not pass. */
export function placementWorld(wpm: number, accuracy: number): number {
  if (accuracy < 88 || wpm < 16) return 1;
  if (wpm < 24) return 2;
  if (wpm < 32 || accuracy < 92) return 3;
  if (wpm < 42) return 4;
  return 5;
}

/** A run recorded against a mission. Stars never go down. */
export function recordRun(c: CampaignState, level: LevelDef, run: LevelRun, at: number): { campaign: CampaignState; stars: number; gained: number; firstClear: boolean } {
  const stars = starsFor(level, run);
  const old: LevelProgress = c.levels[level.id] ?? { stars: 0, bestWpm: 0, bestAccuracy: 0, plays: 0, clearedAt: null };
  const next: LevelProgress = {
    stars: Math.max(old.stars, stars),
    bestWpm: run.finished ? Math.max(old.bestWpm, run.wpm) : old.bestWpm,
    bestAccuracy: run.finished ? Math.max(old.bestAccuracy, run.accuracy) : old.bestAccuracy,
    plays: old.plays + 1,
    clearedAt: old.clearedAt ?? (stars > 0 ? at : null),
  };
  return { campaign: { ...c, levels: { ...c.levels, [level.id]: next } }, stars, gained: Math.max(0, stars - old.stars), firstClear: old.stars === 0 && stars > 0 };
}

/** Star milestones of a world: collecting this many of its 21 stars gives a reward once. */
export const MILESTONES = [9, 15, 21] as const;

export function milestoneId(worldN: number, stars: number): string {
  return `w${worldN}-s${stars}`;
}

/** Milestones reached and not yet rewarded. */
export function dueMilestones(c: CampaignState): { id: string; world: number; stars: number; coins: number }[] {
  const out: { id: string; world: number; stars: number; coins: number }[] = [];
  for (const w of WORLDS) {
    const have = worldStars(c, w);
    MILESTONES.forEach((need, i) => {
      const id = milestoneId(w.n, need);
      if (have >= need && !c.claimed.includes(id)) out.push({ id, world: w.n, stars: need, coins: (60 + i * 60) * (1 + Math.floor(w.n / 3)) });
    });
  }
  return out;
}

/** Coins for a newly earned star and for a first boss defeat. */
export const starCoins = (level: LevelDef) => 10 + level.world * 4;
export const bossCoins = (level: LevelDef) => 120 + level.world * 40;
