import type { KeyStats, Session } from "../types";
import { levelById, type Discipline } from "./campaign";
import { groupMastery, keyboardMastery, letterMastery, punctuationMastery } from "./keystats";

/**
 * The ten ranks.
 *
 * A rank is earned by meeting every one of its requirements at once: speed,
 * accuracy, an even rhythm, mastery of the letters and of the whole keyboard,
 * punctuation, and showing the skill in several different kinds of exercise.
 * Speed is one requirement among seven, so nobody ranks up by going fast and
 * sloppy, or by playing a single mode only. A rank that was reached is kept.
 */

export interface RankDef {
  n: number;
  name: string;
  blurb: string;
  color: string;
  /** Average speed over recent measured rounds (the worst third is left out). */
  wpm: number;
  /** Average accuracy over the same rounds. */
  accuracy: number;
  consistency: number;
  /** Mastery of the 26 letters, of the whole keyboard and of punctuation and capitals, 0 to 100. */
  letters: number;
  keyboard: number;
  punctuation: number;
  /** Kinds of exercise the speed and accuracy were shown in. */
  disciplines: number;
}

export const RANKS: RankDef[] = [
  { n: 1, name: "Keyboard Rookie", blurb: "Every typist starts here.", color: "#94a3b8", wpm: 0, accuracy: 0, consistency: 0, letters: 0, keyboard: 0, punctuation: 0, disciplines: 0 },
  { n: 2, name: "Finger Explorer", blurb: "The fingers are finding their keys.", color: "#4ade80", wpm: 12, accuracy: 88, consistency: 0, letters: 20, keyboard: 0, punctuation: 0, disciplines: 1 },
  { n: 3, name: "Typing Apprentice", blurb: "The whole alphabet, without looking.", color: "#34d399", wpm: 20, accuracy: 90, consistency: 45, letters: 40, keyboard: 0, punctuation: 0, disciplines: 1 },
  { n: 4, name: "Word Warrior", blurb: "Words flow; punctuation is coming.", color: "#22d3ee", wpm: 28, accuracy: 92, consistency: 50, letters: 55, keyboard: 20, punctuation: 25, disciplines: 2 },
  { n: 5, name: "Speed Challenger", blurb: "Quick, and still accurate.", color: "#38bdf8", wpm: 36, accuracy: 93.5, consistency: 55, letters: 68, keyboard: 32, punctuation: 40, disciplines: 3 },
  { n: 6, name: "Precision Specialist", blurb: "Mistakes are becoming rare.", color: "#818cf8", wpm: 44, accuracy: 95.5, consistency: 60, letters: 78, keyboard: 45, punctuation: 55, disciplines: 4 },
  { n: 7, name: "Keyboard Elite", blurb: "Letters, numbers and symbols alike.", color: "#a78bfa", wpm: 54, accuracy: 96, consistency: 65, letters: 85, keyboard: 58, punctuation: 68, disciplines: 5 },
  { n: 8, name: "Typing Master", blurb: "Fast, clean and even, in every mode.", color: "#f472b6", wpm: 64, accuracy: 96.5, consistency: 70, letters: 90, keyboard: 68, punctuation: 78, disciplines: 6 },
  { n: 9, name: "Keyboard Grandmaster", blurb: "A level few typists ever reach.", color: "#fb923c", wpm: 76, accuracy: 97, consistency: 74, letters: 94, keyboard: 78, punctuation: 86, disciplines: 7 },
  { n: 10, name: "Typing Legend", blurb: "The keyboard is part of you.", color: "#fbbf24", wpm: 90, accuracy: 97.5, consistency: 78, letters: 97, keyboard: 86, punctuation: 92, disciplines: 7 },
];

export const rankDef = (n: number) => RANKS[Math.max(1, Math.min(RANKS.length, Math.round(n))) - 1];

export const DISCIPLINES: Discipline[] = ["words", "sentences", "symbols", "programming", "endurance", "racing", "defence"];

export const DISCIPLINE_NAME: Record<Discipline, string> = {
  words: "Words",
  sentences: "Sentences",
  symbols: "Numbers and symbols",
  programming: "Programming",
  endurance: "Endurance",
  racing: "Racing",
  defence: "Defence",
};

/** Speed asked of a discipline, as a share of the rank's speed: code and symbols are slower to type than words by nature. */
const DISCIPLINE_PACE: Record<Discipline, number> = { words: 0.9, sentences: 0.85, symbols: 0.4, programming: 0.5, endurance: 0.85, racing: 0.85, defence: 0 };

/** Rounds shorter than this say too little. */
const MIN_MS = 20_000;
const MIN_CHARS = 80;
const ENDURANCE_MS = 170_000;
/** How many recent rounds the form is taken from. */
const FORM_ROUNDS = 12;
/** Rounds needed before the form means anything. */
export const FORM_MIN = 5;

const qualifies = (s: Session) => s.counted && s.completed && s.durationMs >= MIN_MS && s.chars >= MIN_CHARS;

/** What kind of exercise a round was. */
export function disciplineOf(s: Session): Discipline | null {
  switch (s.mode) {
    case "speed":
      return s.variant.endsWith(":words") ? "words" : "sentences";
    case "trainer":
      return s.variant.startsWith("symbols") || s.variant.startsWith("numbers") ? "symbols" : "words";
    case "campaign":
      return levelById(s.variant)?.discipline ?? "words";
    case "knowledge":
    case "adventure":
    case "cert":
      return "sentences";
    case "code":
      return "programming";
    case "race":
      return "racing";
    case "defender":
      return "defence";
    default:
      return null;
  }
}

/** Rounds whose speed is comparable from one to the next: prose typed from start to end. */
function measured(s: Session): boolean {
  if (!qualifies(s)) return false;
  const d = disciplineOf(s);
  return d === "words" || d === "sentences" || d === "endurance" || d === "racing";
}

export interface Form {
  /** Rounds it rests on. */
  rounds: number;
  wpm: number;
  accuracy: number;
  consistency: number;
}

const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

/** Current form: the recent measured rounds, newest first in `sessions`. */
export function formOf(sessions: Session[]): Form {
  const recent = sessions.filter(measured).slice(0, FORM_ROUNDS);
  if (!recent.length) return { rounds: 0, wpm: 0, accuracy: 0, consistency: 0 };
  // one bad round, or a few, do not define a typist: the slowest third is left out of the speed
  const speeds = recent.map((s) => s.wpm).sort((a, b) => b - a);
  const kept = speeds.slice(0, Math.max(1, Math.ceil(speeds.length * (2 / 3))));
  const timed = recent.filter((s) => s.consistency > 0);
  return { rounds: recent.length, wpm: Math.round(mean(kept) * 10) / 10, accuracy: Math.round(mean(recent.map((s) => s.accuracy)) * 10) / 10, consistency: Math.round(mean(timed.map((s) => s.consistency))) };
}

/** The disciplines in which the speed and accuracy of rank `def` have been shown (among the last rounds given). */
export function shownDisciplines(sessions: Session[], keys: KeyStats, def: RankDef): Discipline[] {
  const out = new Set<Discipline>();
  const floor = Math.max(0, def.accuracy - 2);
  for (const s of sessions) {
    if (!qualifies(s) || s.accuracy < floor) continue;
    const d = disciplineOf(s);
    if (d && d !== "symbols" && s.wpm >= def.wpm * DISCIPLINE_PACE[d]) out.add(d);
    if (s.durationMs >= ENDURANCE_MS && s.wpm >= def.wpm * DISCIPLINE_PACE.endurance) out.add("endurance");
  }
  // numbers and symbols are judged on how well those keys are known, since they are slow to type for everyone
  const need = Math.max(20, def.keyboard);
  if (groupMastery(keys.digits) >= need && groupMastery(keys.symbols) >= need) out.add("symbols");
  return DISCIPLINES.filter((d) => out.has(d));
}

export interface Requirement {
  id: "rounds" | "wpm" | "accuracy" | "consistency" | "letters" | "keyboard" | "punctuation" | "disciplines";
  label: string;
  have: number;
  need: number;
  unit: string;
  met: boolean;
  /** 0 to 1. */
  progress: number;
  /** What to do about it. */
  hint: string;
}

export interface RankReport {
  /** The rank the current form and mastery amount to. */
  earned: number;
  form: Form;
  letters: number;
  keyboard: number;
  punctuation: number;
  /** Requirements of the rank after `held` (empty at the top). */
  next: RankDef | null;
  requirements: Requirement[];
  disciplines: Discipline[];
}

function requirementsFor(def: RankDef, form: Form, m: { letters: number; keyboard: number; punctuation: number }, shown: Discipline[]): Requirement[] {
  const r = (id: Requirement["id"], label: string, have: number, need: number, unit: string, hint: string): Requirement => ({ id, label, have, need, unit, met: have >= need, progress: need > 0 ? Math.max(0, Math.min(1, have / need)) : 1, hint });
  const list: Requirement[] = [];
  if (def.n > 1) list.push(r("rounds", "Measured rounds", form.rounds, FORM_MIN, "", "Play Speed Challenge, Campaign, Racing or Knowledge rounds of 20 seconds or more."));
  if (def.wpm) list.push(r("wpm", "Speed", form.wpm, def.wpm, "WPM", "Your average over recent rounds, leaving out the slowest third."));
  if (def.accuracy) list.push(r("accuracy", "Accuracy", form.accuracy, def.accuracy, "%", "Slow down slightly: accuracy first, speed follows."));
  if (def.consistency) list.push(r("consistency", "Even rhythm", form.consistency, def.consistency, "", "Type at a steady pace instead of in bursts."));
  if (def.letters) list.push(r("letters", "Letter mastery", m.letters, def.letters, "", "Training Lab drills your weakest letters."));
  if (def.keyboard) list.push(r("keyboard", "Whole-keyboard mastery", m.keyboard, def.keyboard, "", "Practise numbers and symbols: Programming mode and the number missions."));
  if (def.punctuation) list.push(r("punctuation", "Punctuation and capitals", m.punctuation, def.punctuation, "", "Sentence rounds, Knowledge and Adventure exercise them."));
  if (def.disciplines) list.push(r("disciplines", "Kinds of exercise", shown.length, def.disciplines, "", "Show this level in more modes: words, sentences, symbols, programming, endurance, racing, defence."));
  return list;
}

/**
 * Where the player stands. `held` is the highest rank reached so far; the
 * report says what is earned now and what the rank after `held` still takes.
 */
export function rankReport(sessions: Session[], keys: KeyStats, held: number): RankReport {
  const form = formOf(sessions);
  const m = { letters: letterMastery(keys), keyboard: keyboardMastery(keys), punctuation: punctuationMastery(keys) };
  let earned = 1;
  for (const def of RANKS) {
    if (def.n === 1) continue;
    const reqs = requirementsFor(def, form, m, shownDisciplines(sessions, keys, def));
    if (reqs.every((x) => x.met)) earned = def.n;
    else break;
  }
  const current = Math.max(held, earned);
  const next = current < RANKS.length ? RANKS[current] : null;
  const shown = next ? shownDisciplines(sessions, keys, next) : shownDisciplines(sessions, keys, rankDef(current));
  return { earned, form, ...m, next, requirements: next ? requirementsFor(next, form, m, shown) : [], disciplines: shown };
}
