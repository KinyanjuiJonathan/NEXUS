import type { GroupStat, KeyStat, KeyStats, PairStat } from "../types";
import { DIGITS, FINGERS, FINGER_KEYS, KEYS, LETTERS, PUNCTUATION, SYMBOLS, type Finger } from "./layout";
import type { Agg, RoundStats } from "./stats";

/**
 * What is known about each key over time, and what follows from it: how well
 * a key is mastered, which keys, letter pairs and fingers are the weak ones,
 * and which keys get confused. The adaptive trainer, the on-screen keyboard,
 * the ranks and the analytics all read from here.
 *
 * Accuracy comes before speed everywhere: a key that is typed fast but often
 * wrong is not a mastered key.
 */

/** Occurrences after which an older round weighs half as much as a new one. */
const HALF_LIFE = 24;
/** A new key starts from this accuracy, held with the weight of a few occurrences, so one slip does not brand it. */
const PRIOR_ACC = 0.9;
const PRIOR_WEIGHT = 4;
const MAX_PAIRS = 320;
const MAX_CONFUSIONS = 90;

/** Time between keys that counts as fully fluent (the pace of 50 words a minute). */
export const FLUENT_MS = 240;
/** Time between keys at which a key earns nothing for speed. */
export const SLOW_MS = 700;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function emptyGroup(): GroupStat {
  return { h: 0, m: 0, ea: PRIOR_ACC };
}

export function emptyKeyStats(): KeyStats {
  return { v: 1, keys: {}, pairs: {}, confusions: {}, caps: emptyGroup(), punct: emptyGroup(), digits: emptyGroup(), symbols: emptyGroup() };
}

const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** A complete, sane copy of whatever was stored. */
export function normalizeKeyStats(raw: unknown): KeyStats {
  const out = emptyKeyStats();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<KeyStats>;
  for (const [k, v] of Object.entries(r.keys ?? {})) {
    if (!v || typeof v !== "object" || Array.from(k).length !== 1) continue;
    out.keys[k] = { h: Math.max(0, num(v.h)), m: Math.max(0, num(v.m)), ea: clamp01(num(v.ea, PRIOR_ACC)), es: Math.max(0, num(v.es)), n: Math.max(0, num(v.n)), d: typeof v.d === "string" ? v.d : "" };
  }
  for (const [k, v] of Object.entries(r.pairs ?? {})) {
    if (!v || typeof v !== "object" || k.length !== 2) continue;
    out.pairs[k] = { n: Math.max(0, num(v.n)), m: Math.max(0, num(v.m)), es: Math.max(0, num(v.es)) };
  }
  for (const [k, v] of Object.entries(r.confusions ?? {})) if (num(v) > 0 && k.includes(">")) out.confusions[k] = num(v);
  const group = (g: unknown): GroupStat => {
    const x = (g ?? {}) as Partial<GroupStat>;
    return { h: Math.max(0, num(x.h)), m: Math.max(0, num(x.m)), ea: clamp01(num(x.ea, PRIOR_ACC)) };
  };
  out.caps = group(r.caps);
  out.punct = group(r.punct);
  out.digits = group(r.digits);
  out.symbols = group(r.symbols);
  return out;
}

/** How much a round with `n` occurrences moves the recent figure. */
const blend = (n: number) => 1 - 0.5 ** (n / HALF_LIFE);

function mergeGroup(g: GroupStat, r: Agg): GroupStat {
  const n = r.h + r.m;
  if (!n) return g;
  const acc = r.h / n;
  const first = g.h + g.m === 0;
  const ea = first ? (acc * n + PRIOR_ACC * PRIOR_WEIGHT) / (n + PRIOR_WEIGHT) : g.ea + (acc - g.ea) * blend(n);
  return { h: g.h + r.h, m: g.m + r.m, ea: clamp01(ea) };
}

/** The long-term statistics after a round has been added to them. */
export function mergeRound(stats: KeyStats, round: RoundStats, day: string): KeyStats {
  const out: KeyStats = { ...stats, keys: { ...stats.keys }, pairs: { ...stats.pairs }, confusions: {} };

  for (const [k, r] of Object.entries(round.keys)) {
    const n = r.h + r.m;
    if (!n && !r.n) continue;
    const old = out.keys[k];
    const first = !old || old.h + old.m === 0;
    let ea = old?.ea ?? PRIOR_ACC;
    if (n) {
      const acc = r.h / n;
      ea = first ? (acc * n + PRIOR_ACC * PRIOR_WEIGHT) / (n + PRIOR_WEIGHT) : ea + (acc - ea) * blend(n);
    }
    let es = old?.es ?? 0;
    let timed = old?.n ?? 0;
    if (r.n > 0) {
      const mean = r.ms / r.n;
      es = timed === 0 ? mean : es + (mean - es) * blend(r.n);
      timed += r.n;
    }
    out.keys[k] = { h: (old?.h ?? 0) + r.h, m: (old?.m ?? 0) + r.m, ea: clamp01(ea), es: Math.round(es * 10) / 10, n: timed, d: day };
  }

  for (const [k, r] of Object.entries(round.pairs)) {
    const old: PairStat | undefined = out.pairs[k];
    let es = old?.es ?? 0;
    if (r.n > 0) {
      const mean = r.ms / r.n;
      es = !old || old.n === 0 ? mean : es + (mean - es) * blend(r.n);
    }
    out.pairs[k] = { n: (old?.n ?? 0) + r.n, m: (old?.m ?? 0) + r.m, es: Math.round(es * 10) / 10 };
  }
  const pairs = Object.entries(out.pairs);
  if (pairs.length > MAX_PAIRS) {
    // keep the pairs that are typed most, and those that go wrong most
    pairs.sort((a, b) => b[1].n + b[1].m * 4 - (a[1].n + a[1].m * 4));
    out.pairs = Object.fromEntries(pairs.slice(0, MAX_PAIRS));
  }

  // old confusions fade, so the list follows what is going wrong now
  const conf: Record<string, number> = {};
  for (const [k, v] of Object.entries(stats.confusions)) {
    const faded = v * 0.985;
    if (faded >= 0.25) conf[k] = Math.round(faded * 100) / 100;
  }
  for (const [k, v] of Object.entries(round.confusions)) conf[k] = Math.round(((conf[k] ?? 0) + v) * 100) / 100;
  const list = Object.entries(conf).sort((a, b) => b[1] - a[1]).slice(0, MAX_CONFUSIONS);
  out.confusions = Object.fromEntries(list);

  out.caps = mergeGroup(stats.caps, round.caps);
  out.punct = mergeGroup(stats.punct, round.punct);
  out.digits = mergeGroup(stats.digits, round.digits);
  out.symbols = mergeGroup(stats.symbols, round.symbols);
  return out;
}

// ------------------------------------------------------------------ mastery

/** 0 at 82% recent accuracy, 1 at 98.5%. */
function accuracyScore(ea: number): number {
  return clamp01((ea - 0.82) / (0.985 - 0.82));
}

function speedScore(k: KeyStat): number {
  if (k.n <= 0) return 0.5;
  return clamp01((SLOW_MS - k.es) / (SLOW_MS - FLUENT_MS));
}

/** How sure the figures are: a key has to be met a few dozen times before it can count as mastered. */
function confidence(k: KeyStat): number {
  return Math.min(1, (k.h + k.m) / 40);
}

/**
 * Mastery of one key, 0 to 100. Accuracy carries it (a slow but always
 * correct key reaches 70); speed adds the rest, and only on top of accuracy.
 */
export function keyMastery(k: KeyStat | undefined): number {
  if (!k || k.h + k.m === 0) return 0;
  return Math.round(100 * confidence(k) * accuracyScore(k.ea) * (0.7 + 0.3 * speedScore(k)));
}

export type MasteryLevel = "new" | "weak" | "learning" | "solid" | "mastered";

export function masteryLevel(k: KeyStat | undefined): MasteryLevel {
  if (!k || k.h + k.m < 6) return "new";
  const m = keyMastery(k);
  return m >= 80 ? "mastered" : m >= 55 ? "solid" : m >= 28 ? "learning" : "weak";
}

/**
 * How much a key needs practice, 0 to 1. A key that has hardly been met sits
 * in the middle, so it is brought in without pushing aside keys that are
 * known to be weak.
 */
export function keyWeakness(k: KeyStat | undefined): number {
  if (!k || k.h + k.m < 6) return 0.5;
  const sure = confidence(k);
  const need = 0.68 * (1 - accuracyScore(k.ea)) + 0.32 * (1 - speedScore(k));
  return clamp01(need * (0.6 + 0.4 * sure) + 0.2 * (1 - sure));
}

/** The keys among `among` that need practice most, weakest first. */
export function weakKeys(stats: KeyStats, among: string = LETTERS, count = 5, floor = 0.3): string[] {
  return Array.from(among)
    .map((ch) => ({ ch, w: keyWeakness(stats.keys[ch]) }))
    .filter((x) => x.w >= floor)
    .sort((a, b) => b.w - a.w || a.ch.localeCompare(b.ch))
    .slice(0, count)
    .map((x) => x.ch);
}

const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

/** Average mastery of the given characters, 0 to 100 (characters never typed count as 0). */
export function masteryOf(stats: KeyStats, chars: string): number {
  return Math.round(mean(Array.from(chars).map((c) => keyMastery(stats.keys[c]))));
}

export const letterMastery = (stats: KeyStats) => masteryOf(stats, LETTERS);
/** Letters weigh most, then punctuation and digits, then the programmer's symbols. */
export function keyboardMastery(stats: KeyStats): number {
  return Math.round(masteryOf(stats, LETTERS) * 0.6 + masteryOf(stats, PUNCTUATION) * 0.15 + masteryOf(stats, DIGITS) * 0.15 + masteryOf(stats, SYMBOLS) * 0.1);
}

/** 0 to 100 for a group that is tracked as a whole (capitals, punctuation …). */
export function groupMastery(g: GroupStat): number {
  const seen = g.h + g.m;
  if (!seen) return 0;
  return Math.round(100 * Math.min(1, seen / 60) * accuracyScore(g.ea));
}

/** Punctuation and capitals together: what it takes to type real sentences. */
export function punctuationMastery(stats: KeyStats): number {
  return Math.round(groupMastery(stats.punct) * 0.6 + groupMastery(stats.caps) * 0.4);
}

// ------------------------------------------------------------------ fingers

export interface FingerReport {
  finger: Finger;
  /** Keystrokes seen, share right (0 to 100), average time to reach its keys (ms; 0 when unknown). */
  seen: number;
  accuracy: number;
  ms: number;
  /** 0 to 100, from the keys this finger types. */
  mastery: number;
  /** Its weakest key, when one stands out. */
  weakest: string | null;
}

/**
 * An estimate of how each finger is doing, from the keys that belong to it in
 * touch typing. It cannot see which finger really pressed a key: a finger
 * that looks weak may also be one that is not being used for its keys.
 */
export function fingerReport(stats: KeyStats): FingerReport[] {
  return FINGERS.filter((f) => f !== "th").map((finger) => {
    const chars = Array.from(FINGER_KEYS[finger]);
    let h = 0;
    let m = 0;
    let ms = 0;
    let timed = 0;
    let weakest: string | null = null;
    let worst = 0.45;
    const masteries: number[] = [];
    for (const ch of chars) {
      const k = stats.keys[ch];
      // letters decide; the outer symbol keys only count once they have been practised
      const letter = ch >= "a" && ch <= "z";
      if (!k || k.h + k.m === 0) {
        if (letter) masteries.push(0);
        continue;
      }
      h += k.h;
      m += k.m;
      if (k.n > 0) {
        ms += k.es * Math.min(k.n, 200);
        timed += Math.min(k.n, 200);
      }
      if (letter || k.h + k.m >= 12) masteries.push(keyMastery(k));
      const w = keyWeakness(k);
      if (k.h + k.m >= 6 && w > worst) {
        worst = w;
        weakest = ch;
      }
    }
    return { finger, seen: h + m, accuracy: h + m ? Math.round((h / (h + m)) * 1000) / 10 : 0, ms: timed ? Math.round(ms / timed) : 0, mastery: Math.round(mean(masteries)), weakest };
  });
}

// ------------------------------------------------------------------ pairs and confusions

export interface PairReport {
  pair: string;
  n: number;
  ms: number;
  /** Share of times the second letter went wrong, 0 to 1. */
  errorRate: number;
}

/** Letter pairs that are slow or often go wrong, worst first. */
export function hardPairs(stats: KeyStats, count = 8, minSeen = 6): PairReport[] {
  const all = Object.entries(stats.pairs).filter(([, p]) => p.n + p.m >= minSeen);
  if (!all.length) return [];
  const typical = mean(all.filter(([, p]) => p.n > 0).map(([, p]) => p.es)) || FLUENT_MS;
  return all
    .map(([pair, p]) => {
      const errorRate = p.m / (p.n + p.m);
      const slow = p.n > 0 ? Math.max(0, p.es / typical - 1) : 0;
      return { pair, n: p.n + p.m, ms: Math.round(p.es), errorRate, score: errorRate * 2.2 + slow };
    })
    .filter((p) => p.score > 0.18)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ pair, n, ms, errorRate }) => ({ pair, n, ms, errorRate }));
}

export interface Confusion {
  expected: string;
  typed: string;
  count: number;
}

/** Keys pressed in place of others, most frequent first. */
export function topConfusions(stats: KeyStats, count = 6, min = 2): Confusion[] {
  return Object.entries(stats.confusions)
    .filter(([, v]) => v >= min)
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([k, v]) => {
      const [expected, typed] = k.split(">");
      return { expected, typed, count: Math.round(v) };
    });
}

/** Keystrokes of real characters seen so far. */
export function totalSeen(stats: KeyStats): number {
  let n = 0;
  for (const k of Object.values(stats.keys)) n += k.h + k.m;
  return n;
}

/** Characters of each key, with and without Shift, for the keyboard heat map: code → accuracy, mastery, seen. */
export function heatmap(stats: KeyStats): Record<string, { seen: number; accuracy: number; mastery: number; ms: number }> {
  const out: Record<string, { seen: number; accuracy: number; mastery: number; ms: number }> = {};
  for (const key of KEYS) {
    if (!key.base) continue;
    const parts = [stats.keys[key.base], key.shift !== key.base && !(key.base >= "a" && key.base <= "z") ? stats.keys[key.shift] : undefined].filter((x): x is KeyStat => !!x && x.h + x.m > 0);
    if (!parts.length) continue;
    const h = parts.reduce((a, k) => a + k.h, 0);
    const m = parts.reduce((a, k) => a + k.m, 0);
    const main = parts[0];
    out[key.code] = { seen: h + m, accuracy: Math.round((h / (h + m)) * 1000) / 10, mastery: Math.max(...parts.map(keyMastery)), ms: Math.round(main.es) };
  }
  return out;
}
