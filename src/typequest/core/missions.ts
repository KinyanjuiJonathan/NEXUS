import type { Mission, MissionKind, MissionsState, ModeId } from "../types";
import { MODE_NAME } from "../types";
import { pick, seeded, shuffle, type Rng } from "./rng";
import type { KeyAgg } from "./stats";

/**
 * Daily missions and weekly quests.
 *
 * Three missions a day and three quests a week, made on this PC from the
 * date (so a day's missions do not change when the game is reopened) and
 * sized to the player: targets follow their own recent speed and accuracy,
 * their weak keys, how far they are in the campaign and the daily practice
 * time they chose. Finishing one pays out at once; finishing all of a day's
 * or a week's pays a bonus.
 */

export interface MissionContext {
  day: string;
  week: string;
  /** Makes the choice different from player to player (the time the profile was created). */
  seed: number;
  level: "relaxed" | "standard" | "ambitious";
  /** Recent form: zero rounds for a new player. */
  form: { wpm: number; accuracy: number; rounds: number };
  /** Weakest letters, weakest first. */
  weakKeys: string[];
  dailyGoalMin: number;
  /** Planned practice days in a week. */
  practiceDays: number;
  /** A campaign mission is open and unfinished; and the next one is a boss (with the world it is in). */
  campaignOpen: boolean;
  bossWorld: number | null;
  bestWave: number;
}

export const DAILY_BONUS = { xp: 80, coins: 100 };
export const WEEKLY_BONUS = { xp: 300, coins: 400 };

const SCALE = { relaxed: 0.7, standard: 1, ambitious: 1.4 } as const;
const round5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);
const round50 = (v: number) => Math.max(50, Math.round(v / 50) * 50);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type Draft = Omit<Mission, "id" | "progress" | "doneAt" | "xp" | "coins">;

function m(kind: MissionKind, title: string, text: string, target: number, extra: Partial<Draft> = {}): Draft {
  return { kind, title, text, target, ...extra };
}

const keyList = (keys: string) => Array.from(keys).map((k) => k.toUpperCase()).join(", ");

/** Something to keep the habit: time, words or rounds. */
function habit(rng: Rng, c: MissionContext, f: number): Draft {
  const minutes = clamp(Math.round(c.dailyGoalMin * f), 3, 40);
  const words = clamp(round50((150 + c.form.wpm * 6) * f), 100, 2000);
  const rounds = clamp(Math.round(4 * f), 3, 7);
  return pick(rng, [
    m("minutes", "Daily practice", `Practise touch typing for ${minutes} minutes.`, minutes),
    m("minutes", "Daily practice", `Practise touch typing for ${minutes} minutes.`, minutes),
    m("words", "Word count", `Type ${words} words in rounds of 95% accuracy or better.`, words),
    m("rounds", "Keep playing", `Finish ${rounds} rounds in any mode.`, rounds),
  ]);
}

/** Something about the quality of the typing. */
function skill(rng: Rng, c: MissionContext, f: number): Draft {
  const options: Draft[] = [];
  const acc = clamp(Math.ceil(c.form.rounds ? c.form.accuracy : 92) + (c.level === "relaxed" ? 0 : 1), 93, 98);
  options.push(m("accuracy", "Clean minute", `Finish a round of a minute or more at ${acc}% accuracy or better.`, 1, { seconds: 60, accuracy: acc }));
  const clean = round5((50 + c.form.wpm * 2.5) * f);
  options.push(m("clean", "No slips", `Type ${clean} characters in a row without a mistake.`, clean));
  const combo = round5(clamp((30 + c.form.wpm) * f, 25, 200));
  options.push(m("combo", "Combo builder", `Reach a combo of ${combo}.`, combo));
  if (c.weakKeys.length >= 3) {
    const keys = c.weakKeys.slice(0, 5).join("");
    const n = round5(100 * f);
    // the personal one: offered twice as often
    const weak = m("weak", "Weak spot workout", `Type your weak keys (${keyList(keys)}) correctly ${n} times. Training Lab brings them up most.`, n, { keys });
    options.push(weak, weak);
  }
  if (c.form.rounds >= 5) {
    const wpm = Math.max(15, Math.round(c.form.wpm * (c.level === "ambitious" ? 1.1 : 1.04)));
    options.push(m("speed", "Push the pace", `Reach ${wpm} WPM at 90% accuracy or better in a round of 30 seconds or more.`, 1, { seconds: 30, wpm, accuracy: 90 }));
  }
  if (c.form.rounds >= 10) options.push(m("record", "New best", "Beat one of your personal records.", 1));
  return pick(rng, options);
}

/** Something to go and play. */
function play(rng: Rng, c: MissionContext, f: number): Draft {
  const options: Draft[] = [];
  const races = clamp(Math.round(2 * f), 1, 4);
  options.push(m("race", "Podium finish", `Finish ${races === 1 ? "a race" : `${races} races`} in the top three on the Speed Highway.`, races, { places: 3, mode: "race" }));
  const wave = clamp(Math.round((c.bestWave || 3) * (c.level === "relaxed" ? 0.8 : 1)) + (c.level === "ambitious" ? 1 : 0), 3, 30);
  options.push(m("wave", "Hold the line", `Reach wave ${wave} in Keyboard Defender.`, wave, { mode: "defender" }));
  const code = clamp(Math.round(2 * f), 1, 4);
  options.push(m("code", "Write some code", `Finish ${code === 1 ? "a programming round" : `${code} programming rounds`}.`, code, { mode: "code" }));
  const facts = clamp(Math.round(5 * f), 3, 10);
  options.push(m("facts", "Learn something", `Learn ${facts} new facts in Knowledge mode.`, facts, { mode: "knowledge" }));
  options.push(m("chapter", "Turn the page", "Finish a chapter in Adventure mode.", 1, { mode: "adventure" }));
  options.push(m("rounds", "Lab session", "Finish 2 rounds in the Training Lab.", 2, { mode: "trainer" }));
  if (c.bossWorld != null) {
    const boss = m("boss", "Boss fight", `Defeat the boss of world ${c.bossWorld}.`, 1, { mode: "campaign" });
    options.push(boss, boss, boss);
  } else if (c.campaignOpen) {
    const stars = clamp(Math.round(3 * f), 2, 6);
    const s = m("stars", "Star hunt", `Earn ${stars} campaign stars.`, stars, { mode: "campaign" });
    options.push(s, s);
  }
  return pick(rng, options);
}

const finish = (id: string, d: Draft, xp: number, coins: number): Mission => ({ ...d, id, progress: 0, doneAt: null, xp, coins });

/** The three missions of a day. */
export function dailyMissions(c: MissionContext): Mission[] {
  const rng = seeded(`${c.day}:${c.seed}:daily`);
  const f = SCALE[c.level];
  return [finish(`${c.day}:a`, habit(rng, c, f), 45, 35), finish(`${c.day}:b`, skill(rng, c, f), 55, 45), finish(`${c.day}:c`, play(rng, c, f), 55, 45)];
}

/** The three quests of a week. */
export function weeklyMissions(c: MissionContext): Mission[] {
  const rng = seeded(`${c.week}:${c.seed}:weekly`);
  const f = SCALE[c.level];
  const days = clamp(c.practiceDays || 7, 1, 7);
  const minutes = clamp(round5(c.dailyGoalMin * days * 0.8 * f), 10, 240);
  const words = clamp(round50((150 + c.form.wpm * 6) * days * 0.7 * f), 400, 12_000);
  const acc = clamp(Math.ceil(c.form.rounds ? c.form.accuracy : 93), 93, 97);
  const pool: Draft[] = [
    m("minutes", "A week of practice", `Practise for ${minutes} minutes this week.`, minutes),
    m("words", "Weekly word count", `Type ${words} words this week in rounds of 95% accuracy or better.`, words),
    m("accuracy", "Accuracy habit", `Finish 10 rounds of 30 seconds or more at ${acc}% accuracy or better.`, 10, { seconds: 30, accuracy: acc }),
    m("modes", "Variety week", "Finish rounds in 5 different game modes.", 5, { keys: "" }),
    m("race", "Race week", "Finish 5 races in the top three.", 5, { places: 3, mode: "race" }),
    m("facts", "Curious week", `Learn ${clamp(Math.round(15 * f), 8, 30)} new facts.`, clamp(Math.round(15 * f), 8, 30), { mode: "knowledge" }),
    m("code", "Code week", "Finish 6 programming rounds.", 6, { mode: "code" }),
  ];
  if (c.campaignOpen) pool.push(m("stars", "Campaign push", `Earn ${clamp(Math.round(9 * f), 5, 15)} campaign stars.`, clamp(Math.round(9 * f), 5, 15), { mode: "campaign" }));
  if (c.form.rounds >= 10) pool.push(m("record", "Raise the bar", "Beat 3 of your personal records.", 3));
  // always time or words first, then two others of different kinds
  const first = pick(rng, pool.slice(0, 2));
  const rest = shuffle(rng, pool.slice(2));
  const chosen = [first, rest[0], rest.find((x) => x.kind !== rest[0].kind) ?? rest[1]];
  return chosen.map((d, i) => finish(`${c.week}:${"abc"[i]}`, d, 180, 160));
}

export function emptyMissions(): MissionsState {
  return { v: 1, day: "", daily: [], dailyBonus: false, week: "", weekly: [], weeklyBonus: false, perfectDays: 0 };
}

const KINDS: MissionKind[] = ["rounds", "modes", "minutes", "words", "accuracy", "speed", "record", "weak", "combo", "clean", "boss", "stars", "wave", "race", "code", "facts", "chapter"];

function normalizeMission(raw: unknown): Mission | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Mission>;
  if (typeof r.id !== "string" || !KINDS.includes(r.kind as MissionKind) || typeof r.target !== "number" || !(r.target > 0)) return null;
  const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    id: r.id,
    kind: r.kind as MissionKind,
    title: typeof r.title === "string" ? r.title : "Mission",
    text: typeof r.text === "string" ? r.text : "",
    target: r.target,
    progress: Math.max(0, num(r.progress)),
    ...(r.mode ? { mode: r.mode } : {}),
    ...(r.seconds != null ? { seconds: num(r.seconds) } : {}),
    ...(r.accuracy != null ? { accuracy: num(r.accuracy) } : {}),
    ...(r.wpm != null ? { wpm: num(r.wpm) } : {}),
    ...(r.places != null ? { places: num(r.places) } : {}),
    ...(typeof r.keys === "string" ? { keys: r.keys } : {}),
    xp: Math.max(0, num(r.xp)),
    coins: Math.max(0, num(r.coins)),
    doneAt: typeof r.doneAt === "number" ? r.doneAt : null,
  };
}

export function normalizeMissions(raw: unknown): MissionsState {
  const out = emptyMissions();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<MissionsState>;
  const list = (v: unknown) => (Array.isArray(v) ? v.map(normalizeMission).filter((x): x is Mission => !!x) : []);
  return {
    v: 1,
    day: typeof r.day === "string" ? r.day : "",
    daily: list(r.daily),
    dailyBonus: !!r.dailyBonus,
    week: typeof r.week === "string" ? r.week : "",
    weekly: list(r.weekly),
    weeklyBonus: !!r.weeklyBonus,
    perfectDays: typeof r.perfectDays === "number" && r.perfectDays > 0 ? Math.round(r.perfectDays) : 0,
  };
}

/** The missions for today and this week: new ones are made when the day or the week has changed. */
export function currentMissions(state: MissionsState, c: MissionContext): MissionsState {
  let out = state;
  if (out.day !== c.day || !out.daily.length) out = { ...out, day: c.day, daily: dailyMissions(c), dailyBonus: false };
  if (out.week !== c.week || !out.weekly.length) out = { ...out, week: c.week, weekly: weeklyMissions(c), weeklyBonus: false };
  return out;
}

/** What a finished round means for the missions. */
export interface MissionEvent {
  at: number;
  mode: ModeId;
  counted: boolean;
  completed: boolean;
  durationMs: number;
  accuracy: number;
  wpm: number;
  words: number;
  maxCombo: number;
  longestClean: number;
  keys: Record<string, KeyAgg>;
  /** Personal bests set by this round. */
  records: number;
  bossDefeated: boolean;
  /** Campaign stars gained. */
  stars: number;
  wave: number;
  place: number | null;
  /** Facts met for the first time, and chapters finished for the first time. */
  facts: number;
  chapters: number;
}

function advance(mi: Mission, e: MissionEvent): Mission {
  if (mi.doneAt != null || !e.counted) return mi;
  const modeOk = !mi.mode || mi.mode === e.mode;
  const longEnough = e.durationMs >= (mi.seconds ?? 0) * 1000;
  let p = mi.progress;
  let keys = mi.keys;
  switch (mi.kind) {
    case "rounds":
      if (e.completed && modeOk) p += 1;
      break;
    case "modes": {
      if (!e.completed) break;
      const seen = new Set((mi.keys ?? "").split(",").filter(Boolean));
      seen.add(e.mode);
      keys = [...seen].join(",");
      p = seen.size;
      break;
    }
    case "minutes":
      p += e.durationMs / 60_000;
      break;
    case "words":
      if (e.accuracy >= 95) p += e.words;
      break;
    case "accuracy":
      if (e.completed && longEnough && e.accuracy >= (mi.accuracy ?? 0)) p += 1;
      break;
    case "speed":
      if (e.completed && longEnough && e.wpm >= (mi.wpm ?? 0) && e.accuracy >= (mi.accuracy ?? 90)) p += 1;
      break;
    case "record":
      p += e.records;
      break;
    case "weak":
      for (const k of mi.keys ?? "") p += e.keys[k]?.h ?? 0;
      break;
    case "combo":
      p = Math.max(p, e.maxCombo);
      break;
    case "clean":
      p = Math.max(p, e.longestClean);
      break;
    case "boss":
      if (e.bossDefeated) p += 1;
      break;
    case "stars":
      p += e.stars;
      break;
    case "wave":
      if (e.mode === "defender") p = Math.max(p, e.wave);
      break;
    case "race":
      if (e.mode === "race" && e.completed && e.place != null && e.place <= (mi.places ?? 3)) p += 1;
      break;
    case "code":
      if (e.mode === "code" && e.completed) p += 1;
      break;
    case "facts":
      p += e.facts;
      break;
    case "chapter":
      p += e.chapters;
      break;
  }
  if (p === mi.progress && keys === mi.keys) return mi;
  const done = p >= mi.target - 1e-9;
  return { ...mi, progress: Math.min(mi.target, Math.round(p * 100) / 100), ...(keys !== undefined ? { keys } : {}), doneAt: done ? e.at : null };
}

export interface MissionAdvance {
  state: MissionsState;
  /** Missions and quests finished by this round. */
  completed: Mission[];
  /** All of the day's missions (or the week's quests) are now done: the bonus is due. */
  dailyBonus: boolean;
  weeklyBonus: boolean;
}

/** The missions after a round. */
export function advanceMissions(state: MissionsState, e: MissionEvent): MissionAdvance {
  const completed: Mission[] = [];
  const step = (list: Mission[]) =>
    list.map((mi) => {
      const next = advance(mi, e);
      if (next.doneAt != null && mi.doneAt == null) completed.push(next);
      return next;
    });
  const daily = step(state.daily);
  const weekly = step(state.weekly);
  const dailyBonus = !state.dailyBonus && daily.length > 0 && daily.every((x) => x.doneAt != null);
  const weeklyBonus = !state.weeklyBonus && weekly.length > 0 && weekly.every((x) => x.doneAt != null);
  return {
    state: { ...state, daily, weekly, dailyBonus: state.dailyBonus || dailyBonus, weeklyBonus: state.weeklyBonus || weeklyBonus, perfectDays: state.perfectDays + (dailyBonus ? 1 : 0) },
    completed,
    dailyBonus,
    weeklyBonus,
  };
}

/** Where a mission is best worked on, for its "Go" button. */
export function missionMode(mi: Mission): ModeId | null {
  if (mi.mode) return mi.mode;
  switch (mi.kind) {
    case "weak":
      return "trainer";
    case "accuracy":
    case "speed":
    case "clean":
    case "combo":
      return "speed";
    default:
      return null;
  }
}

/** "3 of 5", "12 of 15 min". */
export function missionProgressText(mi: Mission): string {
  const have = mi.kind === "minutes" ? Math.floor(mi.progress) : Math.round(mi.progress);
  if (mi.doneAt != null) return "Done";
  if (mi.target === 1) return "Not yet";
  return `${Math.min(have, mi.target)} of ${mi.target}${mi.kind === "minutes" ? " min" : ""}`;
}

export const missionModeName = (mi: Mission) => {
  const mode = missionMode(mi);
  return mode ? MODE_NAME[mode] : "Any mode";
};
