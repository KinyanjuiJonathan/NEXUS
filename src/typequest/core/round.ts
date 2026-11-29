import type { Certificate, DocKey, Ghost, Mission, ModeId, RaceLevel, Session, SessionDetail, TqState } from "../types";
import { MODE_NAME } from "../types";
import { achievementProgress, newlyEarned, TIER_COINS, type AchievementContext, type AchievementDef } from "./achievements";
import { WORLDS, bossBeaten, bossCoins, bossesBeaten, dueMilestones, levelById, nextLevel, placementWorld, recordRun, starCoins, totalStars, worldStars, type LevelDef, type LevelRun } from "./campaign";
import { fingerReport, groupMastery, keyboardMastery, letterMastery, masteryOf, mergeRound, punctuationMastery, weakKeys } from "./keystats";
import { advanceMissions, currentMissions, DAILY_BONUS, WEEKLY_BONUS, type MissionContext, type MissionEvent } from "./missions";
import { levelCoins, levelInfo, practiced, roundCoins, roundXp, type LevelInfo, type StreakEvent, type XpPart } from "./progression";
import { formOf, rankDef, rankReport } from "./ranks";
import { newlyUnlocked, type ItemDef } from "./rewards";
import { changedDocs } from "./state";
import type { RoundStats } from "./stats";

/**
 * What a finished round does to the game: one function, `applyResult`, takes
 * the state before and the round, and gives the state after together with
 * everything there is to celebrate. It touches nothing outside its
 * arguments, so every rule of the progression can be tested, and the store
 * can write the result in a single database transaction.
 */

/** What the content packs contain, as far as the progression needs to know. */
export interface Catalog {
  /** Fact id → its subject. */
  facts: Record<string, string>;
  /** Story id → number of chapters. */
  stories: Record<string, number>;
}

export interface RoundResult {
  mode: ModeId;
  /** What exactly was played: a mission id, "60:words", a track, a language … (kept with the round). */
  variant: string;
  /** For the history: "Speed Challenge · 60 seconds". */
  title: string;
  startedAt: number;
  endedAt: number;
  stats: RoundStats;
  /** False when the round was left before its end. */
  completed: boolean;
  /** False when the round must not count (the Auto Typer was typing, or the input was not typed by hand). */
  counted: boolean;
  note?: string;
  score?: number;
  /** The beginning of the text, for the review. */
  sample?: string;
  /** Names the exact content when playing it again the same day should earn less (a mission, a chapter, a snippet set). */
  contentKey?: string;
  extra?: Record<string, number | string | boolean>;
  level?: { id: string; run: LevelRun };
  race?: { trackId: string; place: number; racers: number; level: RaceLevel; beatGhost: boolean; nitros: number; timeMs: number; ghost: Ghost | null };
  defender?: { wave: number; kills: number; bosses: number; powerups: number };
  /** Ids of the facts typed, and how the recall questions went. */
  facts?: string[];
  recall?: { asked: number; right: number };
  chapter?: { story: string; chapter: string };
  snippets?: { id: string; language: string }[];
  hack?: { stealth: boolean };
  cert?: { id: string; title: string; passed: boolean; minutes: number };
  /** This was the placement trial. */
  placement?: boolean;
}

export interface ResultContext {
  /** Id for the stored round. */
  id: string;
  now: number;
  /** Today and this week in the user's home time zone, and the hour there (0 to 23). */
  day: string;
  week: string;
  hour: number;
  /** Recent rounds, newest first (without this one). */
  sessions: Session[];
  catalog: Catalog;
}

export interface ActivityNote {
  id: string;
  at: number;
  kind: "typing_session" | "typing_milestone";
  title: string;
  detail: string;
  refId: string | null;
}

export interface CoinPart {
  label: string;
  coins: number;
}

export interface Summary {
  xp: number;
  xpParts: XpPart[];
  coins: number;
  coinParts: CoinPart[];
  levelBefore: LevelInfo;
  levelAfter: LevelInfo;
  rankBefore: number;
  rankAfter: number;
  stars: { level: LevelDef; earned: number; gained: number; firstClear: boolean; best: number } | null;
  bossDefeated: LevelDef | null;
  /** Personal bests set, in words. */
  records: string[];
  achievements: AchievementDef[];
  missions: Mission[];
  dailyBonus: boolean;
  weeklyBonus: boolean;
  items: ItemDef[];
  streak: { event: StreakEvent; count: number; restUsed: number };
  certificate: Certificate | null;
  newFacts: number;
  newChapter: boolean;
  /** The world the placement trial opened, when this was it. */
  placedWorld: number | null;
}

export interface Outcome {
  state: TqState;
  session: Session;
  changed: DocKey[];
  activity: ActivityNote[];
  summary: Summary;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** The key a personal best is kept under, and what to call it. */
function bestKey(r: RoundResult): { key: string; label: string } | null {
  switch (r.mode) {
    case "speed": {
      const secs = Number.parseInt(r.variant, 10) || 0;
      return { key: `speed:${r.variant}`, label: `${secs >= 60 ? `${secs / 60}-minute` : `${secs}-second`} test` };
    }
    case "race":
      return r.race ? { key: `race:${r.race.trackId}`, label: "race on this track" } : null;
    case "code":
      return { key: `code:${r.variant}`, label: "programming round" };
    case "campaign":
      return { key: `campaign:${r.variant}`, label: "mission" };
    case "defender":
      return { key: "defender", label: "defence" };
    case "zen":
    case "cert":
      return null;
    default:
      return { key: r.mode, label: `${MODE_NAME[r.mode]} round` };
  }
}

/** Modes whose speed can be compared from round to round (prose typed straight through). */
const MEASURED: ModeId[] = ["speed", "campaign", "trainer", "knowledge", "adventure", "cert", "race"];

/** What the achievements are judged on, from the state. */
export function achievementContext(state: TqState, catalog: Catalog): AchievementContext {
  const { keys, campaign, inventory, profile, records, missions } = state;
  const fingers = fingerReport(keys);
  const storiesDone = Object.entries(catalog.stories).filter(([id, chapters]) => chapters > 0 && Object.keys(inventory.chapters).filter((k) => k.startsWith(`${id}/`)).length >= chapters).length;
  const categories = new Set(Object.keys(inventory.facts).map((id) => catalog.facts[id]).filter(Boolean));
  return {
    counters: records.counters,
    level: levelInfo(profile.xp).level,
    rank: profile.rank,
    streakBest: profile.streak.best,
    letters: letterMastery(keys),
    keyboard: keyboardMastery(keys),
    punctuation: punctuationMastery(keys),
    digits: groupMastery(keys.digits),
    symbols: groupMastery(keys.symbols),
    homeRow: masteryOf(keys, "asdfjkl"),
    weakestFinger: fingers.length ? Math.min(...fingers.map((f) => f.mastery)) : 0,
    stars: totalStars(campaign),
    bosses: bossesBeaten(campaign),
    worldStars: WORLDS.map((w) => worldStars(campaign, w)),
    facts: Object.keys(inventory.facts).filter((id) => id in catalog.facts).length,
    factsTotal: Object.keys(catalog.facts).length,
    factCategories: categories.size,
    chapters: Object.keys(inventory.chapters).length,
    stories: storiesDone,
    storiesTotal: Object.keys(catalog.stories).length,
    snippets: Object.keys(inventory.snippets).length,
    languages: new Set(Object.keys(inventory.snippets).map((id) => id.split("-")[0])).size,
    certificates: inventory.certificates.length,
    perfectDays: missions.perfectDays,
  };
}

/** What sizes today's missions, from the state. */
export function missionContext(state: TqState, day: string, week: string, sessions: Session[]): MissionContext {
  const form = formOf(sessions);
  const next = nextLevel(state.campaign);
  return {
    day,
    week,
    seed: state.profile.createdAt,
    level: state.settings.missionLevel,
    form: { wpm: form.wpm, accuracy: form.accuracy, rounds: form.rounds },
    weakKeys: weakKeys(state.keys, undefined, 5, 0.34).filter((k) => (state.keys.keys[k]?.h ?? 0) + (state.keys.keys[k]?.m ?? 0) >= 6),
    dailyGoalMin: state.settings.dailyGoalMin,
    practiceDays: state.settings.practiceDays.length || 7,
    campaignOpen: !!next,
    bossWorld: next?.boss ? next.world : null,
    bestWave: state.records.counters["defender.bestWave"] ?? 0,
  };
}

/** The state with today's missions and this week's quests in place (new ones when the day or week has turned). */
export function withCurrentMissions(state: TqState, day: string, week: string, sessions: Session[]): TqState {
  const missions = currentMissions(state.missions, missionContext(state, day, week, sessions));
  return missions === state.missions ? state : { ...state, missions };
}

const detailOf = (r: RoundResult): SessionDetail => ({
  title: r.title,
  stats: {
    keys: r.stats.keys,
    pairs: r.stats.pairs,
    confusions: r.stats.confusions,
    caps: r.stats.caps,
    punct: r.stats.punct,
    digits: r.stats.digits,
    symbols: r.stats.symbols,
    timeline: r.stats.timeline,
    bucketMs: r.stats.bucketMs,
    missed: r.stats.missed,
    cleanWords: r.stats.cleanWords,
    backspaces: r.stats.backspaces,
    longestClean: r.stats.longestClean,
  },
  sample: (r.sample ?? "").slice(0, 400),
  extra: r.extra ?? {},
  ...(r.note ? { note: r.note } : {}),
});

function duration(ms: number): string {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
}

/** Apply a finished round to the game. */
export function applyResult(before: TqState, r: RoundResult, ctx: ResultContext): Outcome {
  const { now, day } = ctx;
  const stats: RoundStats = r.stats;
  const coinParts: CoinPart[] = [];
  const addCoins = (label: string, coins: number) => {
    if (coins > 0) coinParts.push({ label, coins });
  };
  let bonusXp = 0;
  const xpExtra: XpPart[] = [];
  const addXp = (label: string, xp: number) => {
    if (xp > 0) {
      bonusXp += xp;
      xpExtra.push({ label, xp });
    }
  };

  let state = withCurrentMissions(before, day, ctx.week, ctx.sessions);
  const real = r.counted && stats.keystrokes > 0;

  // ---- how often this exact content was played today
  const today = state.records.today.day === day ? state.records.today : { day, plays: {} };
  const repeats = r.contentKey ? (today.plays[r.contentKey] ?? 0) : 0;

  // ---- campaign
  let stars: Summary["stars"] = null;
  let bossDefeated: LevelDef | null = null;
  let campaign = state.campaign;
  const level = r.level ? levelById(r.level.id) : undefined;
  if (level && r.level && real) {
    const rec = recordRun(campaign, level, r.level.run, now);
    campaign = rec.campaign;
    stars = { level, earned: rec.stars, gained: rec.gained, firstClear: rec.firstClear, best: campaign.levels[level.id].stars };
    addCoins(`${rec.gained} new star${rec.gained === 1 ? "" : "s"}`, rec.gained * starCoins(level));
    if (level.boss && rec.firstClear) {
      bossDefeated = level;
      addCoins(`${level.boss.name} defeated`, bossCoins(level));
      addXp("Boss defeated", 60 + level.world * 20);
    }
  }

  // ---- personal bests
  const records: string[] = [];
  let best = state.records.best;
  let improved = false;
  const bk = bestKey(r);
  const eligible = real && r.completed && stats.durationMs >= 10_000;
  if (bk && eligible) {
    const old = best[bk.key];
    const score = r.score ?? 0;
    const better = r.mode === "defender" ? !old || score > old.score : !old || stats.wpm > old.wpm;
    if (better) {
      improved = !!old;
      best = { ...best, [bk.key]: { wpm: stats.wpm, accuracy: stats.accuracy, score, at: now, sessionId: ctx.id } };
      if (old) records.push(r.mode === "defender" ? `Best defence: ${score.toLocaleString("en")} points` : `Best ${bk.label}: ${round1(stats.wpm)} WPM (was ${round1(old.wpm)})`);
    }
  }

  // ---- experience for the round itself
  const form = formOf(ctx.sessions);
  const baseline = MEASURED.includes(r.mode) ? form.wpm : 0;
  const xpRound = roundXp(stats, { mode: r.mode, completed: r.completed, counted: real, baselineWpm: form.rounds >= 3 ? baseline : 0, repeats, improved: improved || !!stars?.gained });

  // ---- counters
  const counters = { ...state.records.counters };
  const add = (k: string, v = 1) => {
    counters[k] = (counters[k] ?? 0) + v;
  };
  const max = (k: string, v: number) => {
    if (v > (counters[k] ?? 0)) {
      const old = counters[k] ?? 0;
      counters[k] = v;
      return old;
    }
    return null;
  };
  if (real) {
    add("words", stats.words);
    add("chars", stats.chars);
    add("ms", stats.durationMs);
    if (max("combo.best", stats.maxCombo) != null && stats.maxCombo >= 50 && (counters["rounds"] ?? 0) > 0) records.push(`Longest combo: ${stats.maxCombo}`);
    max("clean.best", stats.longestClean);
    if (r.mode === "zen") add("zen.ms", stats.durationMs);
    if (r.completed) {
      add("rounds");
      add(`rounds.${r.mode}`);
      if (ctx.hour >= 22 || ctx.hour < 4) add("night");
      else if (ctx.hour >= 4 && ctx.hour < 7) add("early");
      if (stats.errors === 0 && stats.chars >= 100) add("flawless");
      if (stats.accuracy >= 98 && stats.chars >= 150) add("acc98");
      if (stats.durationMs >= 45_000) max("steady.best", stats.consistency);
      if (stats.durationMs >= 295_000 && stats.accuracy >= 95) add("endurance5");
      if (MEASURED.includes(r.mode) && stats.accuracy >= 90 && stats.durationMs >= 28_000) {
        const old = max("wpm.best", stats.wpm);
        if (old != null && old > 0) records.push(`Fastest round yet: ${round1(stats.wpm)} WPM`);
      }
      if (MEASURED.includes(r.mode) && stats.accuracy >= 95 && stats.durationMs >= 55_000) max("wpm.best60", stats.wpm);
    }
    if (r.race && r.completed) {
      add("race.races");
      if (r.race.place === 1) {
        add("race.wins");
        if (r.race.level === "hard") add("race.hardWins");
      }
      if (r.race.place <= 3) add("race.podiums");
      if (r.race.beatGhost) add("race.ghost");
      add("race.nitro", r.race.nitros);
    }
    if (r.defender) {
      max("defender.bestWave", r.defender.wave);
      max("defender.bestScore", r.score ?? 0);
      add("defender.kills", r.defender.kills);
      add("defender.bosses", r.defender.bosses);
      add("defender.powerups", r.defender.powerups);
    }
    if (r.recall) add("recall.right", r.recall.right);
    if (r.hack?.stealth && r.completed) add("hack.stealth");
  }

  // ---- facts, chapters, snippets, certificates
  let inventory = state.inventory;
  let newFacts = 0;
  let newChapter = false;
  let certificate: Certificate | null = null;
  if (real && r.completed) {
    const facts = { ...inventory.facts };
    for (const id of r.facts ?? []) {
      if (!(id in facts)) {
        facts[id] = now;
        newFacts++;
      }
    }
    const chapters = { ...inventory.chapters };
    if (r.chapter) {
      const key = `${r.chapter.story}/${r.chapter.chapter}`;
      if (!(key in chapters)) {
        chapters[key] = now;
        newChapter = true;
        addXp("New chapter", 25);
      }
    }
    const snippets = { ...inventory.snippets };
    for (const s of r.snippets ?? []) snippets[s.id] = (snippets[s.id] ?? 0) + 1;
    let certificates = inventory.certificates;
    if (r.cert?.passed) {
      certificate = { id: r.cert.id, title: r.cert.title, at: now, wpm: stats.wpm, accuracy: stats.accuracy, minutes: r.cert.minutes, name: state.profile.name };
      // a certificate is kept once, with the best result
      const old = certificates.find((c) => c.id === r.cert!.id);
      if (!old) addXp("Certificate earned", 150);
      if (!old || stats.wpm > old.wpm) certificates = [...certificates.filter((c) => c.id !== r.cert!.id), certificate];
      else certificate = null;
    }
    if (newFacts) addXp(`${newFacts} new fact${newFacts === 1 ? "" : "s"}`, newFacts * 4);
    if (r.recall?.right) addXp("Recall", r.recall.right * 3);
    inventory = { ...inventory, facts, chapters, snippets, certificates };
  }
  if (bossDefeated) inventory = { ...inventory, trophies: { ...inventory.trophies, [`world-${bossDefeated.world}`]: now } };

  // ---- key statistics (a round that does not count teaches nothing about the player)
  const keys = real ? mergeRound(state.keys, stats, day) : state.keys;

  // ---- missions
  const event: MissionEvent = {
    at: now,
    mode: r.mode,
    counted: real,
    completed: r.completed,
    durationMs: stats.durationMs,
    accuracy: stats.accuracy,
    wpm: stats.wpm,
    words: stats.words,
    maxCombo: stats.maxCombo,
    longestClean: stats.longestClean,
    keys: stats.keys,
    records: records.length,
    bossDefeated: !!bossDefeated,
    stars: stars?.gained ?? 0,
    wave: r.defender?.wave ?? 0,
    place: r.race?.place ?? null,
    facts: newFacts,
    chapters: newChapter ? 1 : 0,
  };
  const adv = advanceMissions(state.missions, event);
  for (const mi of adv.completed) {
    addXp(`Mission: ${mi.title}`, mi.xp);
    addCoins(`Mission: ${mi.title}`, mi.coins);
    if (mi.id.includes("-W")) add("missions.weekly");
    else add("missions.daily");
  }
  if (adv.dailyBonus) {
    addXp("All daily missions", DAILY_BONUS.xp);
    addCoins("All daily missions", DAILY_BONUS.coins);
  }
  if (adv.weeklyBonus) {
    addXp("All weekly quests", WEEKLY_BONUS.xp);
    addCoins("All weekly quests", WEEKLY_BONUS.coins);
    add("missions.weeks");
  }

  // ---- streak: a real spell of practice, not a single key
  let streak = state.profile.streak;
  let streakEvent: StreakEvent = "same";
  let restUsed = 0;
  if (real && (stats.durationMs >= 15_000 || stats.chars >= 80)) {
    const s = practiced(streak, day, state.settings.practiceDays);
    streak = s.streak;
    streakEvent = s.event;
    restUsed = s.restUsed;
  }

  // ---- experience, level
  const xp = xpRound.xp + bonusXp;
  const levelBefore = levelInfo(state.profile.xp);
  const levelAfter = levelInfo(state.profile.xp + xp);
  for (let l = levelBefore.level + 1; l <= levelAfter.level; l++) addCoins(`Level ${l}`, levelCoins(l));
  addCoins("Round", roundCoins(xpRound.xp));

  // ---- the stored round
  const session: Session = {
    id: ctx.id,
    startedAt: r.startedAt,
    endedAt: Math.max(r.startedAt, r.endedAt),
    day,
    mode: r.mode,
    variant: r.variant,
    durationMs: stats.durationMs,
    wpm: stats.wpm,
    rawWpm: stats.rawWpm,
    accuracy: stats.accuracy,
    consistency: stats.consistency,
    chars: stats.chars,
    keystrokes: stats.keystrokes,
    errors: stats.errors,
    words: stats.words,
    maxCombo: stats.maxCombo,
    score: Math.round(r.score ?? 0),
    xp,
    coins: 0,
    completed: r.completed,
    counted: real,
    detail: detailOf(r),
  };

  // ---- rank: judged on the rounds including this one
  const rankBefore = state.profile.rank;
  const report = rankReport([session, ...ctx.sessions], keys, rankBefore);
  const rankAfter = Math.max(rankBefore, report.earned);
  for (let n = rankBefore + 1; n <= rankAfter; n++) addCoins(`Rank: ${rankDef(n).name}`, 80 + n * 40);

  // ---- placement trial
  let placedWorld: number | null = null;
  let placement = state.profile.placement;
  if (r.placement && real && r.completed) {
    placedWorld = placementWorld(stats.wpm, stats.accuracy);
    placement = { at: now, wpm: stats.wpm, accuracy: stats.accuracy, world: placedWorld };
    if (placedWorld > campaign.placedWorld) campaign = { ...campaign, placedWorld };
  }

  // ---- put the state together so far (achievements and items are judged on it)
  const totals = state.profile.totals;
  state = {
    ...state,
    campaign,
    keys,
    inventory,
    missions: adv.state,
    // untouched when a round that does not count was played on content that is not tracked
    records: real || r.contentKey ? { v: 1, best, counters, today: r.contentKey ? { day, plays: { ...today.plays, [r.contentKey]: repeats + 1 } } : today } : state.records,
    profile: {
      ...state.profile,
      xp: state.profile.xp + xp,
      rank: rankAfter,
      streak,
      placement,
      onboarded: state.profile.onboarded || !!r.placement,
      totals: real
        ? { sessions: totals.sessions + 1, timeMs: totals.timeMs + stats.durationMs, chars: totals.chars + stats.chars, keystrokes: totals.keystrokes + stats.keystrokes, errors: totals.errors + stats.errors, words: totals.words + stats.words }
        : totals,
    },
    // whatever was waiting to be carried on has now been played to its end, or given up
    resume: null,
  };
  // ---- ghost of a race
  if (r.race?.ghost && real && r.completed) {
    const old = state.ghosts.tracks[r.race.trackId];
    if (!old || r.race.ghost.timeMs < old.timeMs) state = { ...state, ghosts: { v: 1, tracks: { ...state.ghosts.tracks, [r.race.trackId]: r.race.ghost } } };
  }

  // ---- star milestones
  const due = dueMilestones(state.campaign);
  if (due.length) {
    for (const d of due) addCoins(`${d.stars} stars in ${WORLDS[d.world - 1].name}`, d.coins);
    state = { ...state, campaign: { ...state.campaign, claimed: [...state.campaign.claimed, ...due.map((d) => d.id)] } };
  }

  // ---- achievements
  const earned = newlyEarned(state.inventory.achievements, achievementContext(state, ctx.catalog));
  if (earned.length) {
    const achievements = { ...state.inventory.achievements };
    for (const a of earned) {
      achievements[a.id] = now;
      addCoins(`Achievement: ${a.name}`, TIER_COINS[a.tier]);
    }
    state = { ...state, inventory: { ...state.inventory, achievements } };
  }

  // ---- items that are now unlocked
  const items = newlyUnlocked(state.inventory.owned, {
    level: levelAfter.level,
    rank: rankAfter,
    bosses: WORLDS.filter((w) => bossBeaten(state.campaign, w.n)).map((w) => w.n),
    stars: totalStars(state.campaign),
    achievements: Object.keys(state.inventory.achievements),
  });
  if (items.length) state = { ...state, inventory: { ...state.inventory, owned: [...state.inventory.owned, ...items.map((i) => i.id)] } };

  // ---- coins
  const coins = coinParts.reduce((n, p) => n + p.coins, 0);
  if (coins) state = { ...state, profile: { ...state.profile, coins: state.profile.coins + coins } };
  session.coins = coins;

  // ---- for the NEXUS history
  const activity: ActivityNote[] = [];
  if (state.settings.history && real && stats.durationMs >= 10_000) {
    const what = r.mode === "defender" && r.defender ? `wave ${r.defender.wave} · ${(r.score ?? 0).toLocaleString("en")} points` : `${round1(stats.wpm)} WPM · ${round1(stats.accuracy)}% accuracy`;
    activity.push({ id: `tq-${ctx.id}`, at: now, kind: "typing_session", title: `TypeQuest · ${r.title}`, detail: `${what} · ${duration(stats.durationMs)}${r.completed ? "" : " · not finished"}`, refId: ctx.id });
    const milestones: string[] = [];
    if (rankAfter > rankBefore) milestones.push(`Rank: ${rankDef(rankAfter).name}`);
    if (levelAfter.level > levelBefore.level) milestones.push(`Level ${levelAfter.level}`);
    if (bossDefeated?.boss) milestones.push(`${bossDefeated.boss.name} defeated`);
    if (certificate) milestones.push(`Certificate: ${certificate.title}`);
    for (const a of earned) milestones.push(`Achievement: ${a.name}`);
    if (milestones.length) activity.push({ id: `tq-${ctx.id}-m`, at: now + 1, kind: "typing_milestone", title: `TypeQuest · ${milestones[0]}`, detail: milestones.slice(1).join(" · "), refId: ctx.id });
  }

  return {
    state,
    session,
    changed: changedDocs(before, state),
    activity,
    summary: {
      xp,
      xpParts: [...xpRound.parts, ...xpExtra],
      coins,
      coinParts,
      levelBefore,
      levelAfter,
      rankBefore,
      rankAfter,
      stars,
      bossDefeated,
      records,
      achievements: earned,
      missions: adv.completed,
      dailyBonus: adv.dailyBonus,
      weeklyBonus: adv.weeklyBonus,
      items,
      streak: { event: streakEvent, count: streak.count, restUsed },
      certificate,
      newFacts,
      newChapter,
      placedWorld,
    },
  };
}

/** Buying an item with coins. Returns the state unchanged when it cannot be bought. */
export function buyItem(state: TqState, item: ItemDef): TqState {
  if (item.price == null || state.inventory.owned.includes(item.id) || state.profile.coins < item.price) return state;
  return { ...state, profile: { ...state.profile, coins: state.profile.coins - item.price }, inventory: { ...state.inventory, owned: [...state.inventory.owned, item.id] } };
}

/** Every achievement with how far along it is. */
export function achievementsOf(state: TqState, catalog: Catalog) {
  return achievementProgress(state.inventory.achievements, achievementContext(state, catalog));
}
