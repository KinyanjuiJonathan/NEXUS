import type { RoundSpec } from "../spec";
import type { DayTotals, Inventory, RaceLevel, Session, TqState } from "../types";
import { nextLevel } from "./campaign";
import { int, pick, seeded, type Rng } from "./rng";
import { formOf } from "./ranks";
import { recommendedDrill } from "./texts";

/**
 * Practice sized to the time there is: a quarter of a minute between two
 * tasks, a five-minute break, or a proper training session. Also the
 * certification tests, the ladder of computer rivals, and the monthly season.
 */

// ------------------------------------------------------------------ breaks

export type BreakKind = "micro" | "quick" | "mini" | "standard" | "extended" | "free";

export interface BreakDef {
  kind: BreakKind;
  name: string;
  /** How long it takes, in words and in minutes (0 = as long as you like). */
  length: string;
  minutes: number;
  text: string;
  icon: string;
}

export const BREAKS: BreakDef[] = [
  { kind: "micro", name: "Micro Challenge", length: "15 to 30 seconds", minutes: 0.5, text: "One short burst between two tasks.", icon: "Zap" },
  { kind: "quick", name: "Quick Practice", length: "1 minute", minutes: 1, text: "A one-minute test or a drill on your weak keys.", icon: "Timer" },
  { kind: "mini", name: "Mini Game", length: "3 minutes", minutes: 3, text: "A race, a few waves of defence or a handful of facts.", icon: "Gamepad2" },
  { kind: "standard", name: "Standard Mission", length: "5 minutes", minutes: 5, text: "The next campaign mission or a story chapter.", icon: "Flag" },
  { kind: "extended", name: "Extended Training", length: "10 to 20 minutes", minutes: 15, text: "Warm-up, weak keys, a game and a test to see the gain.", icon: "Dumbbell" },
  { kind: "free", name: "Free Play", length: "No limit", minutes: 0, text: "Choose any mode and play as long as you like.", icon: "Infinity" },
];

export const breakDef = (kind: BreakKind) => BREAKS.find((b) => b.kind === kind)!;

/** The kind of session that fits into `minutes` of free time. */
export function breakFor(minutes: number): BreakKind {
  if (!(minutes > 0) || minutes < 1) return "micro";
  if (minutes < 3) return "quick";
  if (minutes < 5) return "mini";
  if (minutes < 10) return "standard";
  return "extended";
}

export interface BreakPlan {
  kind: BreakKind;
  /** Rounds to play in order. Empty for free play. */
  rounds: RoundSpec[];
  /** What it will be, in a sentence. */
  summary: string;
}

/** The rounds for a break of this kind, chosen for the player as they are now. */
export function planBreak(kind: BreakKind, state: TqState, sessions: Session[], rng: Rng): BreakPlan {
  const form = formOf(sessions);
  const wpm = form.wpm || state.profile.placement?.wpm || 25;
  const rec = recommendedDrill(state.keys);
  const drill = (words: number): RoundSpec => ({ mode: "trainer", drill: rec.drill, words });
  const speed = (seconds: number): RoundSpec => ({ mode: "speed", seconds, text: "words", punctuation: false, numbers: false });
  const race: RoundSpec = { mode: "race", trackId: state.profile.equipped.track.replace(/^track:/, ""), level: state.settings.raceLevel, rivals: 3, ghost: state.settings.raceGhost };
  const next = nextLevel(state.campaign);
  const campaign: RoundSpec | null = next ? { mode: "campaign", levelId: next.id } : null;
  switch (kind) {
    case "micro": {
      const seconds = pick(rng, [15, 30]);
      return { kind, rounds: [speed(seconds)], summary: `A ${seconds}-second burst.` };
    }
    case "quick":
      return rng() < 0.5 ? { kind, rounds: [speed(60)], summary: "A one-minute speed test." } : { kind, rounds: [drill(Math.round(wpm * 0.9))], summary: `A one-minute drill. ${rec.reason}` };
    case "mini": {
      const options: BreakPlan[] = [
        { kind, rounds: [race], summary: "A race on the Speed Highway." },
        { kind, rounds: [{ mode: "defender", minutes: 3 }], summary: "Three minutes of Keyboard Defender." },
        { kind, rounds: [{ mode: "knowledge", category: state.settings.knowledgeCategory, count: 3 }], summary: "Three facts to type and remember." },
      ];
      return pick(rng, options);
    }
    case "standard":
      return campaign ? { kind, rounds: [campaign], summary: "The next campaign mission." } : { kind, rounds: [speed(180), race], summary: "A three-minute test, then a race." };
    case "extended": {
      const rounds: RoundSpec[] = [{ mode: "trainer", drill: "warmup", words: Math.round(wpm) }, drill(Math.round(wpm * 2.5)), speed(60)];
      rounds.push(campaign ?? race);
      rounds.push({ mode: "knowledge", category: state.settings.knowledgeCategory, count: 4 });
      rounds.push(speed(60));
      return { kind, rounds, summary: `Warm-up, your weak keys, a test, ${campaign ? "a campaign mission" : "a race"}, some facts, and a second test to see the difference.` };
    }
    case "free":
      return { kind, rounds: [], summary: "Any mode, for as long as you like." };
  }
}

// ------------------------------------------------------------------ certificates

export interface CertDef {
  id: string;
  title: string;
  text: string;
  /** What is typed. */
  kind: "sentences" | "code" | "numbers";
  minutes: number;
  wpm: number;
  accuracy: number;
  color: string;
}

export const CERTS: CertDef[] = [
  { id: "cert-foundations", title: "Touch Typing Foundations", text: "A minute of clean sentences without looking down.", kind: "sentences", minutes: 1, wpm: 20, accuracy: 93, color: "#34d399" },
  { id: "cert-30", title: "30 Words a Minute", text: "Two minutes at a steady thirty.", kind: "sentences", minutes: 2, wpm: 30, accuracy: 95, color: "#22d3ee" },
  { id: "cert-40", title: "40 Words a Minute", text: "Three minutes at the pace of an average office typist.", kind: "sentences", minutes: 3, wpm: 40, accuracy: 95, color: "#38bdf8" },
  { id: "cert-50", title: "50 Words a Minute", text: "Three minutes, faster than most people ever type.", kind: "sentences", minutes: 3, wpm: 50, accuracy: 96, color: "#818cf8" },
  { id: "cert-60", title: "Professional Typist", text: "Three minutes at sixty: the professional standard.", kind: "sentences", minutes: 3, wpm: 60, accuracy: 96, color: "#a78bfa" },
  { id: "cert-75", title: "Advanced Typist", text: "Five minutes at seventy-five.", kind: "sentences", minutes: 5, wpm: 75, accuracy: 97, color: "#f472b6" },
  { id: "cert-90", title: "Expert Typist", text: "Five minutes at ninety. Very few get here.", kind: "sentences", minutes: 5, wpm: 90, accuracy: 97, color: "#fbbf24" },
  { id: "cert-precision", title: "Precision", text: "Three minutes with almost no mistakes at all.", kind: "sentences", minutes: 3, wpm: 30, accuracy: 99, color: "#fb7185" },
  { id: "cert-numbers", title: "Numbers and Symbols", text: "Two minutes of figures, prices, dates and marks.", kind: "numbers", minutes: 2, wpm: 22, accuracy: 95, color: "#fb923c" },
  { id: "cert-code", title: "Programming Proficiency", text: "Three minutes of real code, brackets and all.", kind: "code", minutes: 3, wpm: 28, accuracy: 96, color: "#4ade80" },
];

export const certById = (id: string) => CERTS.find((c) => c.id === id);

export function certPassed(cert: CertDef, wpm: number, accuracy: number, finished: boolean): boolean {
  return finished && wpm >= cert.wpm && accuracy >= cert.accuracy;
}

// ------------------------------------------------------------------ rivals

export interface Rival {
  id: string;
  name: string;
  /** Their speed in a one-minute test, and how steady they are (0 to 1: share of their speed they never fall below). */
  wpm: number;
  steady: number;
  line: string;
  color: string;
}

/** The computer opponents, slowest first: the ladder to climb, and the field in a race. */
export const RIVALS: Rival[] = [
  { id: "pixel", name: "Pixel", wpm: 12, steady: 0.9, line: "Still finding the keys, one at a time.", color: "#94a3b8" },
  { id: "mote", name: "Mote", wpm: 18, steady: 0.88, line: "Slow, but never looks down.", color: "#a3e635" },
  { id: "juno", name: "Juno", wpm: 24, steady: 0.9, line: "Careful and getting quicker.", color: "#4ade80" },
  { id: "brook", name: "Brook", wpm: 30, steady: 0.92, line: "An even pace from start to finish.", color: "#34d399" },
  { id: "kestrel", name: "Kestrel", wpm: 36, steady: 0.86, line: "Fast starts, wobbly finishes.", color: "#2dd4bf" },
  { id: "tamsin", name: "Tamsin", wpm: 42, steady: 0.93, line: "Types the way a metronome ticks.", color: "#22d3ee" },
  { id: "orbit", name: "Orbit", wpm: 48, steady: 0.9, line: "Goes round every obstacle.", color: "#38bdf8" },
  { id: "vesper", name: "Vesper", wpm: 54, steady: 0.91, line: "Better as the evening goes on.", color: "#60a5fa" },
  { id: "quill", name: "Quill", wpm: 60, steady: 0.94, line: "A professional, and it shows.", color: "#818cf8" },
  { id: "halcyon", name: "Halcyon", wpm: 68, steady: 0.92, line: "Calm at speeds that panic others.", color: "#a78bfa" },
  { id: "nyx", name: "Nyx", wpm: 76, steady: 0.9, line: "Rarely seen, never caught.", color: "#c084fc" },
  { id: "sable", name: "Sable", wpm: 85, steady: 0.93, line: "Makes eighty-five look lazy.", color: "#e879f9" },
  { id: "zephyr", name: "Zephyr", wpm: 95, steady: 0.92, line: "Gone before the lights turn green.", color: "#f472b6" },
  { id: "cipher", name: "Cipher", wpm: 108, steady: 0.95, line: "Nobody has seen it miss a key.", color: "#fb7185" },
  { id: "apex", name: "Apex", wpm: 122, steady: 0.96, line: "The top of the ladder.", color: "#fbbf24" },
];

/** How fast each rival of a race should be, as a share of the player's own pace. */
const FIELD: Record<RaceLevel, number[]> = {
  easy: [0.55, 0.66, 0.75, 0.82, 0.88, 0.93],
  normal: [0.72, 0.82, 0.9, 0.96, 1.02, 1.07],
  hard: [0.9, 0.98, 1.05, 1.11, 1.17, 1.23],
  adaptive: [0.78, 0.88, 0.95, 1.01, 1.06, 1.12],
};

export interface Racer {
  id: string;
  name: string;
  wpm: number;
  steady: number;
  color: string;
}

/** The field for a race: `count` rivals whose speeds are spread around the player's own. */
export function raceField(level: RaceLevel, count: number, playerWpm: number, rng: Rng): Racer[] {
  const base = Math.max(14, playerWpm || 28);
  // the fastest shares for a small field, so a race is never a walkover
  const shares = FIELD[level].slice(0, Math.max(1, Math.min(6, count)));
  const used = new Set<string>();
  return shares.map((share) => {
    const wpm = Math.max(8, Math.round(base * share * (0.97 + rng() * 0.06)));
    // the rival whose own speed is nearest carries this car
    const named = [...RIVALS].filter((r) => !used.has(r.id)).sort((a, b) => Math.abs(a.wpm - wpm) - Math.abs(b.wpm - wpm))[0] ?? RIVALS[0];
    used.add(named.id);
    return { id: named.id, name: named.name, wpm, steady: named.steady, color: named.color };
  });
}

/** Rivals with fixed speeds (a campaign race). */
export function fixedField(speeds: number[], bossName?: string): Racer[] {
  const used = new Set<string>();
  return speeds.map((wpm, i) => {
    if (bossName && i === speeds.length - 1) return { id: "boss", name: bossName, wpm, steady: 0.95, color: "#f472b6" };
    const named = [...RIVALS].filter((r) => !used.has(r.id)).sort((a, b) => Math.abs(a.wpm - wpm) - Math.abs(b.wpm - wpm))[0] ?? RIVALS[0];
    used.add(named.id);
    return { id: named.id, name: named.name, wpm, steady: named.steady, color: named.color };
  });
}

/** Where the player stands on the ladder: rivals beaten are those slower than the player's best one-minute speed. */
export function ladder(bestWpm: number): { rival: Rival; beaten: boolean }[] {
  return RIVALS.map((rival) => ({ rival, beaten: bestWpm >= rival.wpm }));
}

// ------------------------------------------------------------------ seasons

const SEASON_NAMES = ["Frostline", "Ember Run", "First Bloom", "Rainfall", "Trailblaze", "Solstice", "Highway Heat", "Harvest", "Equinox", "Nightfall", "Stormfront", "Starlight"];
const SEASON_COLORS = ["#7dd3fc", "#fb923c", "#f9a8d4", "#38bdf8", "#a3e635", "#fbbf24", "#f472b6", "#f59e0b", "#2dd4bf", "#a78bfa", "#60a5fa", "#fde68a"];

export interface SeasonTier {
  n: number;
  text: string;
  have: number;
  need: number;
  coins: number;
  done: boolean;
  claimed: boolean;
}

export interface Season {
  /** "2026-11". */
  id: string;
  name: string;
  color: string;
  /** Last day of it. */
  ends: string;
  tiers: SeasonTier[];
}

/**
 * This month's season: three goals made on this PC from the month and the
 * player's own daily goal, and measured from what was practised this month.
 */
export function seasonOf(day: string, days: DayTotals[], inventory: Inventory, dailyGoalMin: number, practiceDays: number): Season {
  const id = day.slice(0, 7);
  const month = Number(day.slice(5, 7));
  const year = Number(day.slice(0, 4));
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const rng = seeded(`season:${id}`);
  const mine = days.filter((d) => d.day.startsWith(id));
  const weeks = last / 7;
  const planned = Math.max(4, Math.round(Math.min(7, practiceDays || 7) * weeks * 0.6));
  const minutes = Math.max(30, Math.round((dailyGoalMin * planned * (0.8 + rng() * 0.2)) / 10) * 10);
  const accurateDays = mine.filter((d) => d.keystrokes >= 300 && d.accuracy >= 96).length;
  const claimed = inventory.seasons[id]?.tiers ?? 0;
  const goals: [string, number, number, number][] = [
    [`Practise on ${planned} different days this month.`, mine.filter((d) => d.durationMs >= 60_000).length, planned, 150],
    [`Practise for ${minutes} minutes in total this month.`, Math.floor(mine.reduce((n, d) => n + d.durationMs, 0) / 60_000), minutes, 250],
    [`Finish ${int(rng, 5, 8)} days at 96% accuracy or better.`, accurateDays, 0, 400],
  ];
  goals[2][2] = Number(/Finish (\d+)/.exec(goals[2][0])![1]);
  return {
    id,
    name: `${SEASON_NAMES[month - 1]} ${year}`,
    color: SEASON_COLORS[month - 1],
    ends: `${id}-${String(last).padStart(2, "0")}`,
    tiers: goals.map(([text, have, need, coins], i) => ({ n: i + 1, text, have: Math.min(have, need), need, coins, done: have >= need, claimed: claimed > i })),
  };
}

/** Tiers that are finished and not yet collected, in order (a tier can only be collected after the one before it). */
export function seasonDue(season: Season): SeasonTier[] {
  const out: SeasonTier[] = [];
  for (const t of season.tiers) {
    if (t.claimed) continue;
    if (!t.done) break;
    out.push(t);
  }
  return out;
}
