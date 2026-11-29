import { CODE_LANGUAGES, KNOWLEDGE_CATEGORIES } from "../content/types";
import { DOC_KEYS, type Avatar, type Certificate, type DocKey, type Equipped, type Ghost, type Ghosts, type Inventory, type Profile, type Records, type Resume, type StreakState, type TqSettings, type TqState } from "../types";
import { emptyCampaign, normalizeCampaign } from "./campaign";
import { emptyKeyStats, normalizeKeyStats } from "./keystats";
import { emptyMissions, normalizeMissions } from "./missions";
import { emptyStreak } from "./progression";
import { STARTER_ITEMS, itemById } from "./rewards";

/**
 * A fresh game, and the reading of a saved one.
 *
 * Whatever comes out of the database goes through these functions before the
 * game uses it. Missing fields get their defaults and impossible values are
 * put right, so a document written by an earlier version (or one that was
 * damaged) can never break the game or lose the rest of the progress.
 */

const num = (v: unknown, fallback: number, lo = -Infinity, hi = Infinity): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback);
const str = (v: unknown, fallback: string, max = 200): string => (typeof v === "string" ? v.slice(0, max) : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
const oneOf = <T extends string | number>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

// ------------------------------------------------------------------ profile

export const DEFAULT_AVATAR: Avatar = { icon: "avatar:user", color: "color:nexus", frame: "frame:ring" };
export const DEFAULT_EQUIPPED: Equipped = { theme: "theme:nexus", title: "title:newcomer", vehicle: "vehicle:coupe", paint: "paint:magenta", trail: "trail:classic", track: "track:neon-coast", zen: "zen:dusk", keyboard: "keyboard:classic" };

export function emptyProfile(now: number): Profile {
  return {
    v: 1,
    name: "Player",
    createdAt: now,
    xp: 0,
    coins: 0,
    rank: 1,
    avatar: { ...DEFAULT_AVATAR },
    equipped: { ...DEFAULT_EQUIPPED },
    totals: { sessions: 0, timeMs: 0, chars: 0, keystrokes: 0, errors: 0, words: 0 },
    streak: emptyStreak(),
    placement: null,
    onboarded: false,
  };
}

/** An item id of the right kind, or the default. */
const itemOr = (v: unknown, kind: string, fallback: string): string => (typeof v === "string" && itemById(v)?.kind === kind ? v : fallback);

function normalizeStreak(raw: unknown): StreakState {
  const r = obj(raw);
  const count = Math.round(num(r.count, 0, 0, 100_000));
  return { count, best: Math.max(count, Math.round(num(r.best, 0, 0, 100_000))), lastDay: /^\d{4}-\d{2}-\d{2}$/.test(str(r.lastDay, "")) ? (r.lastDay as string) : "", rest: Math.round(num(r.rest, 0, 0, 3)), toRest: Math.round(num(r.toRest, 0, 0, 4)) };
}

export function normalizeProfile(raw: unknown, now: number): Profile {
  const d = emptyProfile(now);
  const r = obj(raw);
  const av = obj(r.avatar);
  const eq = obj(r.equipped);
  const t = obj(r.totals);
  const p = obj(r.placement);
  const whole = (v: unknown) => Math.round(num(v, 0, 0, Number.MAX_SAFE_INTEGER));
  return {
    v: 1,
    name: str(r.name, d.name, 24).trim() || d.name,
    createdAt: num(r.createdAt, now, 0),
    xp: whole(r.xp),
    coins: whole(r.coins),
    rank: Math.round(num(r.rank, 1, 1, 10)),
    avatar: { icon: itemOr(av.icon, "avatar", DEFAULT_AVATAR.icon), color: itemOr(av.color, "color", DEFAULT_AVATAR.color), frame: itemOr(av.frame, "frame", DEFAULT_AVATAR.frame) },
    equipped: {
      theme: itemOr(eq.theme, "theme", DEFAULT_EQUIPPED.theme),
      title: itemOr(eq.title, "title", DEFAULT_EQUIPPED.title),
      vehicle: itemOr(eq.vehicle, "vehicle", DEFAULT_EQUIPPED.vehicle),
      paint: itemOr(eq.paint, "paint", DEFAULT_EQUIPPED.paint),
      trail: itemOr(eq.trail, "trail", DEFAULT_EQUIPPED.trail),
      track: itemOr(eq.track, "track", DEFAULT_EQUIPPED.track),
      zen: itemOr(eq.zen, "zen", DEFAULT_EQUIPPED.zen),
      keyboard: itemOr(eq.keyboard, "keyboard", DEFAULT_EQUIPPED.keyboard),
    },
    totals: { sessions: whole(t.sessions), timeMs: whole(t.timeMs), chars: whole(t.chars), keystrokes: whole(t.keystrokes), errors: whole(t.errors), words: whole(t.words) },
    streak: normalizeStreak(r.streak),
    placement: r.placement && typeof p.wpm === "number" ? { at: num(p.at, now), wpm: num(p.wpm, 0, 0, 400), accuracy: num(p.accuracy, 0, 0, 100), world: Math.round(num(p.world, 1, 1, 8)) } : null,
    onboarded: bool(r.onboarded, false),
  };
}

// ------------------------------------------------------------------ records

export function emptyRecords(): Records {
  return { v: 1, best: {}, counters: {}, today: { day: "", plays: {} } };
}

export function normalizeRecords(raw: unknown): Records {
  const r = obj(raw);
  const out = emptyRecords();
  for (const [k, v] of Object.entries(obj(r.best))) {
    const b = obj(v);
    if (typeof b.wpm !== "number") continue;
    out.best[k] = { wpm: num(b.wpm, 0, 0, 500), accuracy: num(b.accuracy, 0, 0, 100), score: num(b.score, 0, 0), at: num(b.at, 0), sessionId: str(b.sessionId, "") };
  }
  for (const [k, v] of Object.entries(obj(r.counters))) if (typeof v === "number" && Number.isFinite(v)) out.counters[k] = v;
  const today = obj(r.today);
  out.today.day = str(today.day, "");
  for (const [k, v] of Object.entries(obj(today.plays))) if (typeof v === "number" && v > 0) out.today.plays[k] = Math.round(v);
  return out;
}

// ------------------------------------------------------------------ inventory

export function emptyInventory(): Inventory {
  return { v: 1, owned: [...STARTER_ITEMS], achievements: {}, trophies: {}, certificates: [], facts: {}, chapters: {}, snippets: {}, seasons: {} };
}

const stamps = (raw: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(raw))) if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  return out;
};

export function normalizeInventory(raw: unknown): Inventory {
  const r = obj(raw);
  const owned = new Set<string>(STARTER_ITEMS);
  if (Array.isArray(r.owned)) for (const id of r.owned) if (typeof id === "string" && itemById(id)) owned.add(id);
  const certificates: Certificate[] = [];
  if (Array.isArray(r.certificates)) {
    for (const c of r.certificates) {
      const x = obj(c);
      if (typeof x.id !== "string") continue;
      certificates.push({ id: x.id, title: str(x.title, "Certificate"), at: num(x.at, 0), wpm: num(x.wpm, 0, 0, 500), accuracy: num(x.accuracy, 0, 0, 100), minutes: num(x.minutes, 1, 0, 60), name: str(x.name, "Player", 24) });
    }
  }
  const seasons: Inventory["seasons"] = {};
  for (const [k, v] of Object.entries(obj(r.seasons))) {
    const x = obj(v);
    seasons[k] = { tiers: Math.round(num(x.tiers, 0, 0, 10)), at: num(x.at, 0) };
  }
  return { v: 1, owned: [...owned], achievements: stamps(r.achievements), trophies: stamps(r.trophies), certificates, facts: stamps(r.facts), chapters: stamps(r.chapters), snippets: stamps(r.snippets), seasons };
}

// ------------------------------------------------------------------ settings

export const DEFAULT_SETTINGS: TqSettings = {
  v: 1,
  errorMode: "stop",
  backspace: "word",
  indent: "auto",
  guide: "adaptive",
  fingerHints: true,
  sfxOn: true,
  sfx: 0.5,
  musicOn: false,
  music: 0.35,
  keySound: "soft",
  animations: "full",
  intensity: 0.7,
  fps: 60,
  textScale: 1,
  caret: "line",
  dailyGoalMin: 10,
  practiceDays: [1, 2, 3, 4, 5],
  missionLevel: "standard",
  windowMode: "window",
  pinned: false,
  compactSize: { w: 620, h: 380 },
  shortcutAction: "minimize",
  suggest: { enabled: true, idleMinutes: 10, onBreak: true, afterTask: true, cooldownMin: 60, maxPerDay: 4, notify: false, quietDay: "" },
  pauseWorkClock: true,
  history: true,
  speedSeconds: 60,
  speedText: "words",
  speedPunctuation: false,
  speedNumbers: false,
  raceLevel: "adaptive",
  raceRivals: 3,
  raceGhost: true,
  codeLanguage: "python",
  knowledgeCategory: "any",
  zenText: "passages",
  zenCustom: "",
};

export function normalizeSettings(raw: unknown): TqSettings {
  const r = obj(raw);
  const d = DEFAULT_SETTINGS;
  const s = obj(r.suggest);
  const size = obj(r.compactSize);
  const days = Array.isArray(r.practiceDays) ? [...new Set(r.practiceDays.filter((x): x is number => Number.isInteger(x) && x >= 1 && x <= 7))].sort() : d.practiceDays;
  return {
    v: 1,
    errorMode: oneOf(r.errorMode, ["stop", "fix", "flow"] as const, d.errorMode),
    backspace: oneOf(r.backspace, ["any", "word", "off"] as const, d.backspace),
    indent: oneOf(r.indent, ["auto", "tab"] as const, d.indent),
    guide: oneOf(r.guide, ["adaptive", "always", "errors", "off"] as const, d.guide),
    fingerHints: bool(r.fingerHints, d.fingerHints),
    sfxOn: bool(r.sfxOn, d.sfxOn),
    sfx: num(r.sfx, d.sfx, 0, 1),
    musicOn: bool(r.musicOn, d.musicOn),
    music: num(r.music, d.music, 0, 1),
    keySound: oneOf(r.keySound, ["soft", "click", "off"] as const, d.keySound),
    animations: oneOf(r.animations, ["full", "reduced", "off"] as const, d.animations),
    intensity: num(r.intensity, d.intensity, 0, 1),
    fps: oneOf(r.fps, [30, 60] as const, d.fps),
    textScale: num(r.textScale, d.textScale, 0.7, 1.8),
    caret: oneOf(r.caret, ["line", "block", "underline"] as const, d.caret),
    dailyGoalMin: Math.round(num(r.dailyGoalMin, d.dailyGoalMin, 1, 120)),
    practiceDays: days,
    missionLevel: oneOf(r.missionLevel, ["relaxed", "standard", "ambitious"] as const, d.missionLevel),
    // full screen is never remembered: the game always comes back as a window
    windowMode: oneOf(r.windowMode, ["window", "compact", "floating"] as const, d.windowMode),
    pinned: bool(r.pinned, d.pinned),
    compactSize: { w: Math.round(num(size.w, d.compactSize.w, 420, 1600)), h: Math.round(num(size.h, d.compactSize.h, 280, 1200)) },
    shortcutAction: oneOf(r.shortcutAction, ["minimize", "close"] as const, d.shortcutAction),
    suggest: {
      enabled: bool(s.enabled, d.suggest.enabled),
      idleMinutes: Math.round(num(s.idleMinutes, d.suggest.idleMinutes, 2, 240)),
      onBreak: bool(s.onBreak, d.suggest.onBreak),
      afterTask: bool(s.afterTask, d.suggest.afterTask),
      cooldownMin: Math.round(num(s.cooldownMin, d.suggest.cooldownMin, 10, 600)),
      maxPerDay: Math.round(num(s.maxPerDay, d.suggest.maxPerDay, 1, 20)),
      notify: bool(s.notify, d.suggest.notify),
      quietDay: str(s.quietDay, ""),
    },
    pauseWorkClock: bool(r.pauseWorkClock, d.pauseWorkClock),
    history: bool(r.history, d.history),
    speedSeconds: oneOf(r.speedSeconds, [15, 30, 60, 180, 300] as const, d.speedSeconds as 60),
    speedText: oneOf(r.speedText, ["words", "sentences", "mixed"] as const, d.speedText),
    speedPunctuation: bool(r.speedPunctuation, d.speedPunctuation),
    speedNumbers: bool(r.speedNumbers, d.speedNumbers),
    raceLevel: oneOf(r.raceLevel, ["easy", "normal", "hard", "adaptive"] as const, d.raceLevel),
    raceRivals: Math.round(num(r.raceRivals, d.raceRivals, 1, 6)),
    raceGhost: bool(r.raceGhost, d.raceGhost),
    codeLanguage: oneOf(r.codeLanguage, CODE_LANGUAGES, d.codeLanguage),
    knowledgeCategory: oneOf(r.knowledgeCategory, [...KNOWLEDGE_CATEGORIES, "any"] as const, d.knowledgeCategory),
    zenText: oneOf(r.zenText, ["passages", "words", "custom"] as const, d.zenText),
    zenCustom: str(r.zenCustom, "", 20_000),
  };
}

// ------------------------------------------------------------------ ghosts, resume

export function normalizeGhosts(raw: unknown): Ghosts {
  const out: Ghosts = { v: 1, tracks: {} };
  for (const [k, v] of Object.entries(obj(obj(raw).tracks))) {
    const g = obj(v);
    if (!Array.isArray(g.marks) || g.marks.length < 2 || g.marks.length > 4000) continue;
    const marks = g.marks.filter((x): x is number => typeof x === "number" && Number.isFinite(x)).map((x) => Math.max(0, Math.min(1, x)));
    const ghost: Ghost = { at: num(g.at, 0), wpm: num(g.wpm, 0, 0, 500), timeMs: num(g.timeMs, 0, 0), marks, stepMs: num(g.stepMs, 500, 100, 5000) };
    if (ghost.timeMs > 0) out.tracks[k] = ghost;
  }
  return out;
}

const MODES = ["campaign", "race", "defender", "adventure", "speed", "code", "knowledge", "zen", "trainer", "cert"] as const;

export function normalizeResume(raw: unknown): Resume | null {
  const r = obj(raw);
  if (!MODES.includes(r.mode as (typeof MODES)[number]) || r.data == null) return null;
  return { v: 1, at: num(r.at, 0), mode: r.mode as Resume["mode"], label: str(r.label, "Unfinished round", 120), progress: num(r.progress, 0, 0, 1), data: r.data };
}

// ------------------------------------------------------------------ everything together

export function emptyState(now: number): TqState {
  return { profile: emptyProfile(now), keys: emptyKeyStats(), records: emptyRecords(), campaign: emptyCampaign(), missions: emptyMissions(), inventory: emptyInventory(), settings: { ...DEFAULT_SETTINGS, suggest: { ...DEFAULT_SETTINGS.suggest } }, ghosts: { v: 1, tracks: {} }, resume: null };
}

/** The game's state from its stored documents (any of which may be missing). */
export function stateFromDocs(docs: Record<string, unknown>, now: number): TqState {
  return {
    profile: normalizeProfile(docs.profile, now),
    keys: normalizeKeyStats(docs.keys),
    records: normalizeRecords(docs.records),
    campaign: normalizeCampaign(docs.campaign),
    missions: normalizeMissions(docs.missions),
    inventory: normalizeInventory(docs.inventory),
    settings: normalizeSettings(docs.settings),
    ghosts: normalizeGhosts(docs.ghosts),
    resume: normalizeResume(docs.resume),
  };
}

/** The documents to write for the given parts of the state. */
export function docsOf(state: TqState, keys: readonly DocKey[] = DOC_KEYS): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = state[k];
  return out;
}

/** The parts of the state that differ between two versions of it (by identity: the game never changes a document in place). */
export function changedDocs(before: TqState, after: TqState): DocKey[] {
  return DOC_KEYS.filter((k) => before[k] !== after[k]);
}
