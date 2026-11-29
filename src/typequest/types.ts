import type { CodeLanguage, KnowledgeCategory } from "./content/types";
import type { BackspaceRule, ErrorMode } from "./core/engine";
import type { RoundStats } from "./core/stats";

/**
 * What NEXUS TypeQuest keeps between sessions.
 *
 * The state is a handful of documents (see `DOC_KEYS`), each saved as JSON in
 * the NEXUS database, plus one row per round played. Every document carries a
 * version `v` and is passed through its `normalize…` function when loaded, so
 * a document written by an older build, or one that is missing or damaged,
 * always comes out complete.
 */

export type ModeId = "campaign" | "race" | "defender" | "adventure" | "speed" | "code" | "knowledge" | "zen" | "trainer" | "cert";

export const MODE_IDS: ModeId[] = ["campaign", "race", "defender", "adventure", "speed", "code", "knowledge", "zen", "trainer", "cert"];

export const MODE_NAME: Record<ModeId, string> = {
  campaign: "Campaign",
  race: "Speed Highway",
  defender: "Keyboard Defender",
  adventure: "Adventure",
  speed: "Speed Challenge",
  code: "Code Hacker",
  knowledge: "Knowledge",
  zen: "Zen",
  trainer: "Training Lab",
  cert: "Certification",
};

// ------------------------------------------------------------------ key statistics

/** Long-term record of one key. */
export interface KeyStat {
  /** Times typed right at the first attempt, and times a wrong key was pressed instead. */
  h: number;
  m: number;
  /** Recent accuracy (0 to 1) and recent time to reach it (ms): newer rounds weigh more. */
  ea: number;
  es: number;
  /** How many timings `es` rests on (it starts at 0 until the key has been timed). */
  n: number;
  /** Day it was last typed (YYYY-MM-DD). */
  d: string;
}

export interface PairStat {
  n: number;
  m: number;
  /** Recent time for the second letter after the first (ms). */
  es: number;
}

export interface GroupStat {
  h: number;
  m: number;
  ea: number;
}

export interface KeyStats {
  v: 1;
  keys: Record<string, KeyStat>;
  /** Letter pairs, at most a few hundred (the least used are dropped). */
  pairs: Record<string, PairStat>;
  /** "expected>typed" → how often. */
  confusions: Record<string, number>;
  caps: GroupStat;
  punct: GroupStat;
  digits: GroupStat;
  symbols: GroupStat;
}

// ------------------------------------------------------------------ profile

export interface StreakState {
  /** Practice days in a row (days off that were planned do not break it). */
  count: number;
  best: number;
  /** Last day with practice (YYYY-MM-DD), or "". */
  lastDay: string;
  /** Rest days in hand: each covers one missed practice day. */
  rest: number;
  /** Practice days counted towards the next rest day. */
  toRest: number;
}

export interface Avatar {
  icon: string;
  color: string;
  frame: string;
}

export interface Equipped {
  theme: string;
  title: string;
  vehicle: string;
  paint: string;
  trail: string;
  track: string;
  zen: string;
  keyboard: string;
}

export interface Totals {
  sessions: number;
  timeMs: number;
  chars: number;
  keystrokes: number;
  errors: number;
  words: number;
}

export interface Profile {
  v: 1;
  name: string;
  createdAt: number;
  xp: number;
  coins: number;
  /** Highest rank reached, 1 to 10. A rank is never taken away. */
  rank: number;
  avatar: Avatar;
  equipped: Equipped;
  totals: Totals;
  streak: StreakState;
  /** The first-run trial: where the player started from. */
  placement: { at: number; wpm: number; accuracy: number; world: number } | null;
  onboarded: boolean;
}

// ------------------------------------------------------------------ records

export interface Best {
  wpm: number;
  accuracy: number;
  score: number;
  at: number;
  sessionId: string;
}

export interface Records {
  v: 1;
  /** Best counted round per "mode:variant" (for example "speed:60", "race:neon-coast"), by speed. */
  best: Record<string, Best>;
  /** Running totals and maxima by name ("race.wins", "defender.bestWave", "combo.best" …). */
  counters: Record<string, number>;
  /** How many times each exact piece of content was played today, to keep repeats from being farmed. */
  today: { day: string; plays: Record<string, number> };
}

// ------------------------------------------------------------------ campaign

export interface LevelProgress {
  stars: number;
  bestWpm: number;
  bestAccuracy: number;
  plays: number;
  clearedAt: number | null;
}

export interface CampaignState {
  v: 1;
  levels: Record<string, LevelProgress>;
  /** Star milestones whose reward has been collected. */
  claimed: string[];
  /** Worlds opened by the placement trial (worlds up to this number are open without beating the boss before them). */
  placedWorld: number;
}

// ------------------------------------------------------------------ missions

export type MissionKind =
  | "rounds" // finish N rounds (of one mode, or any)
  | "modes" // finish rounds in N different modes
  | "minutes" // practise for N minutes
  | "words" // type N words in rounds of at least 95% accuracy
  | "accuracy" // finish N rounds of at least `seconds` at `accuracy` % or better
  | "speed" // finish N rounds of at least `seconds` at `wpm` or faster
  | "record" // beat N personal bests
  | "weak" // type N characters of the weak keys in `keys` correctly
  | "combo" // reach a combo of N
  | "clean" // type N characters in a row without a mistake
  | "boss" // defeat N campaign bosses
  | "stars" // earn N campaign stars
  | "wave" // reach wave N in Keyboard Defender
  | "race" // finish N races in the top `places`
  | "code" // finish N programming rounds
  | "facts" // learn N new facts
  | "chapter"; // finish N adventure chapters

export interface Mission {
  id: string;
  kind: MissionKind;
  title: string;
  /** What to do, in a sentence. */
  text: string;
  target: number;
  progress: number;
  /** Extra conditions. */
  mode?: ModeId;
  seconds?: number;
  accuracy?: number;
  wpm?: number;
  places?: number;
  /** The weak keys it is about ("weak"), or the modes played so far ("modes", comma-separated). */
  keys?: string;
  xp: number;
  coins: number;
  doneAt: number | null;
}

export interface MissionsState {
  v: 1;
  /** Day the daily missions belong to (YYYY-MM-DD). */
  day: string;
  daily: Mission[];
  /** The reward for finishing all of the day's missions was given. */
  dailyBonus: boolean;
  /** ISO week (YYYY-Www). */
  week: string;
  weekly: Mission[];
  weeklyBonus: boolean;
  /** Days on which every daily mission was finished. */
  perfectDays: number;
}

// ------------------------------------------------------------------ inventory

export interface Certificate {
  id: string;
  title: string;
  at: number;
  wpm: number;
  accuracy: number;
  minutes: number;
  name: string;
}

export interface Inventory {
  v: 1;
  /** Items owned (avatars, vehicles, themes, titles …). */
  owned: string[];
  /** Achievement id → when it was earned. */
  achievements: Record<string, number>;
  /** Trophy id → when it was won. */
  trophies: Record<string, number>;
  certificates: Certificate[];
  /** Knowledge mode: fact id → when it was first typed. */
  facts: Record<string, number>;
  /** Adventure: "story/chapter" → when it was finished. */
  chapters: Record<string, number>;
  /** Programming: snippets finished, by id → times. */
  snippets: Record<string, number>;
  /** Seasonal challenge progress by season id. */
  seasons: Record<string, { tiers: number; at: number }>;
}

// ------------------------------------------------------------------ settings

export type GuideMode = "adaptive" | "always" | "errors" | "off";
export type WindowMode = "window" | "compact" | "floating" | "fullscreen";
export type RaceLevel = "easy" | "normal" | "hard" | "adaptive";

export interface SuggestSettings {
  /** Offer a practice session when there is free time. Never opens the game by itself. */
  enabled: boolean;
  /** Offer one on coming back after this many minutes away. */
  idleMinutes: number;
  /** Also when a break is started in NEXUS, and when a task is finished early. */
  onBreak: boolean;
  afterTask: boolean;
  /** Least time between two offers, and the most offers in a day. */
  cooldownMin: number;
  maxPerDay: number;
  /** Also as a Windows notification (never steals the focus). Off: only inside NEXUS and on the overlay. */
  notify: boolean;
  /** Day (YYYY-MM-DD) for which offers were switched off with "Not today". */
  quietDay: string;
}

export interface TqSettings {
  v: 1;
  // how typing behaves
  errorMode: ErrorMode;
  backspace: BackspaceRule;
  indent: "auto" | "tab";
  // the on-screen keyboard
  guide: GuideMode;
  fingerHints: boolean;
  // sound
  sfxOn: boolean;
  sfx: number;
  musicOn: boolean;
  music: number;
  keySound: "soft" | "click" | "off";
  // looks
  animations: "full" | "reduced" | "off";
  /** 0 to 1: particles, glow, screen shake. */
  intensity: number;
  fps: 30 | 60;
  textScale: number;
  caret: "line" | "block" | "underline";
  // goals
  dailyGoalMin: number;
  /** ISO weekdays (1 = Monday) on which practice is planned. */
  practiceDays: number[];
  missionLevel: "relaxed" | "standard" | "ambitious";
  // window
  windowMode: WindowMode;
  pinned: boolean;
  /** Remembered size of the compact window. */
  compactSize: { w: number; h: number };
  /** What the global shortcut does when the game is in front. */
  shortcutAction: "minimize" | "close";
  // NEXUS
  suggest: SuggestSettings;
  /** A round counts as a break: the NEXUS work clock is paused while one is played. */
  pauseWorkClock: boolean;
  /** Write finished rounds and achievements into the NEXUS history. */
  history: boolean;
  // last choices per mode
  speedSeconds: number;
  speedText: "words" | "sentences" | "mixed";
  speedPunctuation: boolean;
  speedNumbers: boolean;
  raceLevel: RaceLevel;
  raceRivals: number;
  raceGhost: boolean;
  codeLanguage: CodeLanguage;
  knowledgeCategory: KnowledgeCategory | "any";
  zenText: "passages" | "words" | "custom";
  zenCustom: string;
}

// ------------------------------------------------------------------ ghosts, resume

/** A past race, as distance covered at each half second, to race against. */
export interface Ghost {
  at: number;
  wpm: number;
  timeMs: number;
  /** Share of the track covered (0 to 1) every `stepMs`. */
  marks: number[];
  stepMs: number;
}

export interface Ghosts {
  v: 1;
  /** Track id → the best run on it. */
  tracks: Record<string, Ghost>;
}

/** A round that was left before it ended, kept so it can be carried on. */
export interface Resume {
  v: 1;
  at: number;
  mode: ModeId;
  /** What the dashboard shows: "World 3 · Mission 4", "Speed Highway · Neon Coast". */
  label: string;
  /** How far it had got, 0 to 1. */
  progress: number;
  /** Everything the mode needs to put the round back as it was. */
  data: unknown;
}

// ------------------------------------------------------------------ everything together

export interface TqState {
  profile: Profile;
  keys: KeyStats;
  records: Records;
  campaign: CampaignState;
  missions: MissionsState;
  inventory: Inventory;
  settings: TqSettings;
  ghosts: Ghosts;
  resume: Resume | null;
}

export const DOC_KEYS = ["profile", "keys", "records", "campaign", "missions", "inventory", "settings", "ghosts", "resume"] as const;
export type DocKey = (typeof DOC_KEYS)[number];

// ------------------------------------------------------------------ rounds

/** One round as stored (mirrors `TqSession` in src-tauri/core/src/typequest.rs). */
export interface Session {
  id: string;
  startedAt: number;
  endedAt: number;
  day: string;
  mode: ModeId;
  variant: string;
  durationMs: number;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  chars: number;
  keystrokes: number;
  errors: number;
  words: number;
  maxCombo: number;
  score: number;
  xp: number;
  coins: number;
  completed: boolean;
  counted: boolean;
  detail?: SessionDetail | null;
}

/** What is kept about a round so it can be reviewed later. */
export interface SessionDetail {
  /** "Speed Challenge · 60 seconds". */
  title: string;
  stats: Pick<RoundStats, "keys" | "pairs" | "confusions" | "caps" | "punct" | "digits" | "symbols" | "timeline" | "bucketMs" | "missed" | "cleanWords" | "backspaces" | "longestClean">;
  /** The beginning of what was typed. */
  sample: string;
  /** Mode-specific figures: place, wave, stars, lives left … */
  extra: Record<string, number | string | boolean>;
  /** Why the round does not count, when it does not. */
  note?: string;
}

/** Totals of one day (mirrors `TqDay`). */
export interface DayTotals {
  day: string;
  sessions: number;
  durationMs: number;
  chars: number;
  keystrokes: number;
  errors: number;
  words: number;
  bestWpm: number;
  avgWpm: number;
  accuracy: number;
  xp: number;
}

/** What the game is told about the rest of NEXUS. */
export interface NexusContext {
  homeZone: string;
  reducedMotion: boolean;
  hour12: boolean;
}
