import { describe, expect, it } from "vitest";
import { TextEngine } from "./engine";
import { levelById, worldOpen } from "./campaign";
import { levelInfo } from "./progression";
import { itemById } from "./rewards";
import { achievementsOf, applyResult, buyItem, type Catalog, type ResultContext, type RoundResult } from "./round";
import { DEFAULT_SETTINGS, docsOf, emptyState, stateFromDocs } from "./state";
import { emptyStats, type RoundStats } from "./stats";
import type { Session, TqState } from "../types";

const CATALOG: Catalog = { facts: { "tech-001": "technology", "sci-001": "science", "geo-001": "geography" }, stories: { lighthouse: 2 } };
const NOW = Date.UTC(2026, 10, 28, 9, 0, 0);

let n = 0;
function ctx(o: Partial<ResultContext> = {}): ResultContext {
  return { id: `r${++n}`, now: NOW + n * 1000, day: "2026-11-28", week: "2026-W48", hour: 12, sessions: [], catalog: CATALOG, ...o };
}

/** Really type `text` at an even pace, with `slips` wrong keys along the way, and return the round's figures. */
function typed(text: string, gap = 200, slips = 0): RoundStats {
  const e = new TextEngine(text);
  let t = 0;
  let left = slips;
  for (const ch of text) {
    if (left > 0 && ch !== " ") {
      e.press("#", (t += gap));
      left--;
    }
    e.press(ch, (t += gap));
  }
  return e.collector.finish(t);
}

const PROSE = "the quick brown fox jumps over the lazy dog and runs far away from the big red barn while the sun sets slowly behind the tall green hills of home ";

function result(o: Partial<RoundResult> = {}): RoundResult {
  return { mode: "speed", variant: "60:words", title: "Speed Challenge · 60 seconds", startedAt: NOW - 60_000, endedAt: NOW, stats: typed(PROSE.repeat(2)), completed: true, counted: true, sample: PROSE, ...o };
}

const fresh = (): TqState => emptyState(NOW - 86_400_000);

describe("a finished round", () => {
  it("is stored with its figures and moves the whole game on", () => {
    const before = fresh();
    const r = result();
    const out = applyResult(before, r, ctx());
    const s = out.session;
    expect(s).toMatchObject({ mode: "speed", variant: "60:words", day: "2026-11-28", completed: true, counted: true, wpm: r.stats.wpm, accuracy: 100, chars: r.stats.chars });
    expect(s.detail?.title).toBe("Speed Challenge · 60 seconds");
    expect(s.detail?.stats.keys.e.h).toBeGreaterThan(10);
    expect(s.detail?.sample).toBe(PROSE);
    expect(s.xp).toBe(out.summary.xp);
    expect(s.coins).toBe(out.summary.coins);

    expect(out.summary.xp).toBeGreaterThan(40);
    expect(out.state.profile.xp).toBe(out.summary.xp);
    expect(out.state.profile.coins).toBe(out.summary.coins);
    expect(out.state.profile.totals).toMatchObject({ sessions: 1, chars: r.stats.chars, words: r.stats.words, errors: 0 });
    expect(out.state.profile.streak).toMatchObject({ count: 1, lastDay: "2026-11-28" });
    expect(out.summary.streak).toMatchObject({ event: "started", count: 1 });
    expect(out.state.keys.keys.e.h).toBeGreaterThan(10);
    expect(out.state.records.best["speed:60:words"]).toMatchObject({ wpm: r.stats.wpm, sessionId: s.id });
    expect(out.state.records.counters).toMatchObject({ rounds: 1, "rounds.speed": 1, flawless: 1, words: r.stats.words });
    expect(out.state.missions.daily).toHaveLength(3);
    expect(out.state.missions.weekly).toHaveLength(3);
    // nothing of the state before was changed in place
    expect(before.profile.xp).toBe(0);
    expect(before.keys.keys).toEqual({});
    expect(out.changed).toEqual(expect.arrayContaining(["profile", "keys", "records", "missions", "inventory"]));
    expect(out.changed).not.toContain("settings");
    expect(out.changed).not.toContain("campaign");
    // the first flawless round is an achievement, with its coins
    expect(out.summary.achievements.map((a) => a.id)).toContain("flawless-1");
    expect(out.summary.coinParts.map((p) => p.label)).toContain("Achievement: Clean Sheet");
    expect(out.summary.coins).toBe(out.summary.coinParts.reduce((a, p) => a + p.coins, 0));
  });

  it("goes into the NEXUS history, unless that is switched off", () => {
    const out = applyResult(fresh(), result(), ctx());
    expect(out.activity[0]).toMatchObject({ kind: "typing_session", title: "TypeQuest · Speed Challenge · 60 seconds", refId: out.session.id });
    expect(out.activity[0].detail).toMatch(/^60(\.\d)? WPM · 100% accuracy · \d+ (s|min)/);
    expect(out.activity[1]).toMatchObject({ kind: "typing_milestone" });
    const quiet = { ...fresh(), settings: { ...DEFAULT_SETTINGS, history: false } };
    expect(applyResult(quiet, result(), ctx()).activity).toEqual([]);
    // a few seconds of typing are not worth an entry
    expect(applyResult(fresh(), result({ stats: typed("the cat sat") }), ctx()).activity).toEqual([]);
  });

  it("that does not count leaves progress, statistics and records alone", () => {
    const before = fresh();
    const out = applyResult(before, result({ counted: false, note: "The Auto Typer was typing." }), ctx());
    expect(out.session).toMatchObject({ counted: false, xp: 0, coins: 0 });
    expect(out.session.detail?.note).toBe("The Auto Typer was typing.");
    expect(out.summary.xp).toBe(0);
    expect(out.state.profile.xp).toBe(0);
    expect(out.state.profile.totals.sessions).toBe(0);
    expect(out.state.profile.streak.count).toBe(0);
    expect(out.state.keys).toBe(before.keys);
    expect(out.state.records.best).toEqual({});
    expect(out.state.records.counters).toEqual({});
    expect(out.summary.achievements).toEqual([]);
    expect(out.activity).toEqual([]);
  });

  it("left unfinished still teaches the key statistics, for less experience", () => {
    const full = applyResult(fresh(), result(), ctx());
    const part = applyResult(fresh(), result({ completed: false }), ctx());
    expect(part.session.completed).toBe(false);
    expect(part.summary.xp).toBeLessThan(full.summary.xp);
    expect(part.summary.xp).toBeGreaterThan(0);
    expect(part.state.keys.keys.e.h).toBeGreaterThan(10);
    expect(part.state.records.best).toEqual({}); // no personal best from an abandoned round
    expect(part.state.records.counters.rounds).toBeUndefined();
  });

  it("clears a round that was waiting to be carried on", () => {
    const before: TqState = { ...fresh(), resume: { v: 1, at: 1, mode: "speed", label: "Speed Challenge", progress: 0.4, data: {} } };
    const out = applyResult(before, result(), ctx());
    expect(out.state.resume).toBeNull();
    expect(out.changed).toContain("resume");
  });
});

describe("records and repeats", () => {
  it("notes a personal best when one is beaten, not when one is first set", () => {
    let state = fresh();
    const slow = applyResult(state, result({ stats: typed(PROSE.repeat(2), 300) }), ctx());
    expect(slow.summary.records).toEqual([]);
    state = slow.state;
    const fast = applyResult(state, result({ stats: typed(PROSE.repeat(2), 150) }), ctx({ sessions: [slow.session] }));
    expect(fast.summary.records.join(" | ")).toMatch(/Best 1-minute test: 80(\.\d)? WPM \(was 40(\.\d)?\)/);
    const best = fast.state.records.best["speed:60:words"].wpm;
    expect(best).toBeCloseTo(80, 0);
    const worse = applyResult(fast.state, result({ stats: typed(PROSE.repeat(2), 250) }), ctx());
    expect(worse.summary.records).toEqual([]);
    expect(worse.state.records.best["speed:60:words"].wpm).toBe(best);
  });

  it("pays less for the same mission again on the same day, and in full the next day", () => {
    const play = (state: TqState, c: Partial<ResultContext> = {}) => applyResult(state, result({ mode: "adventure", variant: "lighthouse/ch1", title: "Adventure", contentKey: "adventure:lighthouse/ch1", chapter: { story: "lighthouse", chapter: "ch1" } }), ctx(c));
    const first = play(fresh());
    const second = play(first.state);
    const third = play(second.state);
    const held = (o: typeof first) => o.summary.xpParts.find((p) => p.label === "Played before today")?.xp ?? 0;
    expect(first.summary.newChapter).toBe(true);
    expect(second.summary.newChapter).toBe(false);
    expect(held(first)).toBe(0);
    expect(held(second)).toBeLessThan(-5);
    expect(held(third)).toBeLessThan(held(second) * 2); // more is held back each time
    expect(third.state.records.today).toEqual({ day: "2026-11-28", plays: { "adventure:lighthouse/ch1": 3 } });
    const tomorrow = play(third.state, { day: "2026-11-29" });
    expect(tomorrow.summary.xpParts.map((p) => p.label)).not.toContain("Played before today");
    expect(tomorrow.state.records.today.plays).toEqual({ "adventure:lighthouse/ch1": 1 });
  });
});

describe("campaign rounds", () => {
  const level = (id: string, run: object, o: Partial<RoundResult> = {}) => result({ mode: "campaign", variant: id, title: `Campaign · ${levelById(id)!.title}`, contentKey: `campaign:${id}`, level: { id, run: { wpm: 30, accuracy: 97, finished: true, ...run } }, ...o });

  it("earn stars and their coins, once per star", () => {
    const one = applyResult(fresh(), level("w1-1", { wpm: 7, accuracy: 89 }), ctx());
    expect(one.summary.stars).toMatchObject({ earned: 1, gained: 1, firstClear: true, best: 1 });
    expect(one.summary.coinParts).toContainEqual({ label: "1 new star", coins: 14 });
    const three = applyResult(one.state, level("w1-1", { wpm: 30, accuracy: 99 }), ctx());
    expect(three.summary.stars).toMatchObject({ earned: 3, gained: 2, firstClear: false, best: 3 });
    expect(three.summary.coinParts).toContainEqual({ label: "2 new stars", coins: 28 });
    const again = applyResult(three.state, level("w1-1", { wpm: 30, accuracy: 99 }), ctx());
    expect(again.summary.stars).toMatchObject({ gained: 0, best: 3 });
    expect(again.summary.coinParts.some((p) => /star/.test(p.label))).toBe(false);
    expect(again.changed).toContain("campaign"); // the play count
  });

  it("a beaten boss opens the next world and hands over its trophy and title", () => {
    let state = fresh();
    for (let i = 1; i <= 6; i++) state = applyResult(state, level(`w1-${i}`, {}), ctx()).state;
    expect(worldOpen(state.campaign, 2)).toBe(false);
    const lost = applyResult(state, level("w1-7", { bossDefeated: false }), ctx());
    expect(lost.summary.bossDefeated).toBeNull();
    expect(lost.summary.stars?.earned).toBe(0);
    const won = applyResult(lost.state, level("w1-7", { bossDefeated: true }), ctx());
    expect(won.summary.bossDefeated?.boss?.name).toBe("The Gatekeeper");
    expect(worldOpen(won.state.campaign, 2)).toBe(true);
    expect(won.state.inventory.trophies["world-1"]).toBeGreaterThan(0);
    expect(won.summary.items.map((i) => i.id)).toContain("title:home-row");
    expect(won.state.inventory.owned).toContain("title:home-row");
    expect(won.summary.achievements.map((a) => a.id)).toContain("boss-1");
    expect(won.summary.coinParts.map((p) => p.label)).toContain("The Gatekeeper defeated");
    expect(won.activity.map((a) => a.title + " " + a.detail).join(" ")).toMatch(/The Gatekeeper defeated/);
    // beating it again is not a first defeat
    const rematch = applyResult(won.state, level("w1-7", { bossDefeated: true }), ctx());
    expect(rematch.summary.bossDefeated).toBeNull();
  });

  it("the placement trial opens the world that fits, never further", () => {
    const out = applyResult(fresh(), result({ placement: true, stats: typed(PROSE.repeat(2), 300) }), ctx()); // 40 wpm, flawless
    expect(out.summary.placedWorld).toBe(4);
    expect(out.state.campaign.placedWorld).toBe(4);
    expect(out.state.profile.placement).toMatchObject({ accuracy: 100, world: 4 });
    expect(out.state.profile.placement!.wpm).toBeCloseTo(40, 0);
    expect(out.state.profile.onboarded).toBe(true);
    // a worse trial later never closes a world again
    const again = applyResult(out.state, result({ placement: true, stats: typed(PROSE, 900) }), ctx());
    expect(again.state.campaign.placedWorld).toBe(4);
  });
});

describe("progression from rounds", () => {
  it("levels up, with coins for each level", () => {
    const state = { ...fresh(), profile: { ...fresh().profile, xp: 75 } };
    const out = applyResult(state, result(), ctx());
    expect(out.summary.levelBefore.level).toBe(1);
    expect(out.summary.levelAfter.level).toBeGreaterThanOrEqual(2);
    expect(out.summary.coinParts).toContainEqual({ label: "Level 2", coins: 60 });
    expect(levelInfo(out.state.profile.xp).level).toBe(out.summary.levelAfter.level);
  });

  it("ranks up when everything the rank asks for is met, and never down", () => {
    let state = fresh();
    const sessions: Session[] = [];
    let rank = 1;
    for (let i = 0; i < 8; i++) {
      const out = applyResult(state, result({ stats: typed(PROSE.repeat(2), 240) }), ctx({ sessions: [...sessions] }));
      state = out.state;
      sessions.unshift(out.session);
      expect(out.summary.rankAfter).toBeGreaterThanOrEqual(rank);
      rank = out.summary.rankAfter;
    }
    expect(rank).toBeGreaterThanOrEqual(2); // 50 wpm, flawless, even, letters practised
    expect(state.profile.rank).toBe(rank);
    // a terrible round does not take it away
    const bad = applyResult(state, result({ stats: typed(PROSE, 900, 40) }), ctx({ sessions }));
    expect(bad.state.profile.rank).toBe(rank);
  });

  it("pays out missions the round completes, and the bonus for all three", () => {
    const base = fresh();
    const mk = (id: string, kind: string, target: number) => ({ id, kind, title: `M ${id}`, text: "", target, progress: 0, xp: 50, coins: 40, doneAt: null });
    const state: TqState = { ...base, missions: { v: 1, day: "2026-11-28", week: "2026-W48", dailyBonus: false, weeklyBonus: false, perfectDays: 0, daily: [mk("2026-11-28:a", "rounds", 1), mk("2026-11-28:b", "combo", 50), mk("2026-11-28:c", "words", 40)] as never, weekly: [mk("2026-W48:a", "rounds", 3)] as never } };
    const out = applyResult(state, result(), ctx());
    expect(out.summary.missions.map((m) => m.id)).toEqual(["2026-11-28:a", "2026-11-28:b", "2026-11-28:c"]);
    expect(out.summary.dailyBonus).toBe(true);
    expect(out.summary.xpParts.map((p) => p.label)).toEqual(expect.arrayContaining(["Mission: M 2026-11-28:a", "All daily missions"]));
    expect(out.summary.coinParts).toContainEqual({ label: "All daily missions", coins: 100 });
    expect(out.state.missions.perfectDays).toBe(1);
    expect(out.state.records.counters["missions.daily"]).toBe(3);
    expect(out.state.missions.weekly[0].progress).toBe(1);
    // the next day brings new missions before the round is counted
    const next = applyResult(out.state, result(), ctx({ day: "2026-11-29" }));
    expect(next.state.missions.day).toBe("2026-11-29");
    expect(next.state.missions.daily.map((m) => m.id)).toEqual(["2026-11-29:a", "2026-11-29:b", "2026-11-29:c"]);
    expect(next.state.missions.weekly[0].progress).toBe(2);
  });

  it("keeps the streak going from day to day", () => {
    let state = fresh();
    for (const day of ["2026-11-25", "2026-11-26", "2026-11-27"]) state = applyResult(state, result(), ctx({ day })).state;
    expect(state.profile.streak).toMatchObject({ count: 3, best: 3 });
    expect(Object.keys(state.inventory.achievements)).toContain("streak-3");
    // a handful of keys is not practice
    const tiny = applyResult(state, result({ stats: typed("hello") }), ctx({ day: "2026-11-28" }));
    expect(tiny.state.profile.streak.lastDay).toBe("2026-11-27");
  });
});

describe("mode results", () => {
  it("racing counts wins, podiums, nitro and the ghost, and keeps only a faster ghost", () => {
    const ghost = (timeMs: number) => ({ at: NOW, wpm: 50, timeMs, marks: [0, 0.5, 1], stepMs: 500 });
    const race = (place: number, timeMs: number, o: object = {}) => result({ mode: "race", variant: "neon-coast", title: "Speed Highway", race: { trackId: "neon-coast", place, racers: 4, level: "hard", beatGhost: false, nitros: 3, timeMs, ghost: ghost(timeMs), ...o } });
    const a = applyResult(fresh(), race(1, 40_000), ctx());
    expect(a.state.records.counters).toMatchObject({ "race.races": 1, "race.wins": 1, "race.hardWins": 1, "race.podiums": 1, "race.nitro": 3 });
    expect(a.summary.achievements.map((x) => x.id)).toEqual(expect.arrayContaining(["race-win-1", "race-hard"]));
    expect(a.state.ghosts.tracks["neon-coast"].timeMs).toBe(40_000);
    const slower = applyResult(a.state, race(4, 55_000, { beatGhost: false }), ctx());
    expect(slower.state.ghosts.tracks["neon-coast"].timeMs).toBe(40_000);
    expect(slower.state.records.counters["race.wins"]).toBe(1);
    const faster = applyResult(slower.state, race(2, 35_000, { beatGhost: true }), ctx());
    expect(faster.state.ghosts.tracks["neon-coast"].timeMs).toBe(35_000);
    expect(faster.state.records.counters).toMatchObject({ "race.ghost": 1, "race.podiums": 2 });
    expect(faster.changed).toContain("ghosts");
  });

  it("defence keeps the best wave and score", () => {
    const run = (wave: number, score: number) => result({ mode: "defender", variant: "endless", title: "Keyboard Defender", score, defender: { wave, kills: wave * 8, bosses: wave >= 5 ? 1 : 0, powerups: 2 } });
    const a = applyResult(fresh(), run(6, 5200), ctx());
    expect(a.state.records.counters).toMatchObject({ "defender.bestWave": 6, "defender.bestScore": 5200, "defender.kills": 48, "defender.bosses": 1 });
    expect(a.summary.achievements.map((x) => x.id)).toEqual(expect.arrayContaining(["wave-5", "defender-boss"]));
    expect(a.activity[0].detail).toMatch(/^wave 6 · 5,200 points/);
    const b = applyResult(a.state, run(3, 9000), ctx());
    expect(b.state.records.counters["defender.bestWave"]).toBe(6);
    expect(b.summary.records).toContain("Best defence: 9,000 points");
  });

  it("knowledge collects facts once, adventure chapters once, programming its snippets", () => {
    const know = (facts: string[]) => result({ mode: "knowledge", variant: "any", title: "Knowledge", facts, recall: { asked: 3, right: 2 } });
    const a = applyResult(fresh(), know(["tech-001", "sci-001"]), ctx());
    expect(a.summary.newFacts).toBe(2);
    expect(Object.keys(a.state.inventory.facts)).toEqual(["tech-001", "sci-001"]);
    expect(a.state.records.counters["recall.right"]).toBe(2);
    expect(a.summary.xpParts.map((p) => p.label)).toEqual(expect.arrayContaining(["2 new facts", "Recall"]));
    const b = applyResult(a.state, know(["tech-001", "geo-001"]), ctx());
    expect(b.summary.newFacts).toBe(1);
    expect(achievementsOf(b.state, CATALOG).find((x) => x.def.id === "facts-all")).toMatchObject({ have: 1, progress: 1 });
    expect(Object.keys(b.state.inventory.achievements)).toContain("facts-all");

    const story = (chapter: string) => result({ mode: "adventure", variant: `lighthouse/${chapter}`, title: "Adventure", chapter: { story: "lighthouse", chapter } });
    let s = applyResult(fresh(), story("ch1"), ctx());
    expect(s.summary.newChapter).toBe(true);
    expect(Object.keys(s.state.inventory.achievements)).toContain("chapter-1");
    expect(Object.keys(s.state.inventory.achievements)).not.toContain("story-1");
    s = applyResult(s.state, story("ch2"), ctx());
    expect(Object.keys(s.state.inventory.achievements)).toEqual(expect.arrayContaining(["story-1", "stories-all"]));

    const code = applyResult(fresh(), result({ mode: "code", variant: "python", title: "Code Hacker", snippets: [{ id: "py-01", language: "python" }, { id: "js-03", language: "javascript" }], hack: { stealth: true } }), ctx());
    expect(code.state.inventory.snippets).toEqual({ "py-01": 1, "js-03": 1 });
    expect(code.state.records.counters["hack.stealth"]).toBe(1);
    expect(achievementsOf(code.state, CATALOG).find((x) => x.def.id === "langs-8")!.have).toBe(2);
  });

  it("a passed certification test gives a certificate, kept with the best result", () => {
    const cert = (gap: number, passed = true) => result({ mode: "cert", variant: "cert-40", title: "Certification", stats: typed(PROSE.repeat(2), gap), cert: { id: "cert-40", title: "40 WPM", passed, minutes: 3 } });
    const a = applyResult(fresh(), cert(250), ctx());
    expect(a.summary.certificate).toMatchObject({ id: "cert-40", name: "Player", minutes: 3 });
    expect(a.summary.certificate!.wpm).toBeCloseTo(48, 0);
    expect(a.state.inventory.certificates).toHaveLength(1);
    const failed = applyResult(a.state, cert(150, false), ctx());
    expect(failed.summary.certificate).toBeNull();
    const better = applyResult(a.state, cert(200), ctx());
    expect(better.state.inventory.certificates).toHaveLength(1);
    const kept = better.state.inventory.certificates[0].wpm;
    expect(kept).toBeCloseTo(60, 0);
    const worse = applyResult(better.state, cert(300), ctx());
    expect(worse.state.inventory.certificates[0].wpm).toBe(kept);
  });

  it("counts late and early rounds, and Zen time", () => {
    const late = applyResult(fresh(), result({ mode: "zen", variant: "", title: "Zen" }), ctx({ hour: 23 }));
    expect(late.state.records.counters).toMatchObject({ night: 1, "rounds.zen": 1 });
    expect(late.state.records.counters["zen.ms"]).toBeGreaterThan(50_000);
    expect(late.state.records.best).toEqual({}); // no records in Zen: no pressure
    const early = applyResult(fresh(), result(), ctx({ hour: 5 }));
    expect(early.state.records.counters.early).toBe(1);
  });
});

describe("the saved state", () => {
  it("round-trips through its documents", () => {
    const out = applyResult(fresh(), result(), ctx());
    const docs = JSON.parse(JSON.stringify(docsOf(out.state)));
    expect(Object.keys(docs).sort()).toEqual(["campaign", "ghosts", "inventory", "keys", "missions", "profile", "records", "resume", "settings"]);
    expect(stateFromDocs(docs, NOW)).toEqual(out.state);
    expect(Object.keys(docsOf(out.state, ["profile", "keys"]))).toEqual(["profile", "keys"]);
  });

  it("comes out complete from nothing, and from damaged documents", () => {
    const empty = stateFromDocs({}, NOW);
    expect(empty).toEqual(emptyState(NOW));
    const odd = stateFromDocs({ profile: { xp: -50, coins: "lots", rank: 44, name: "   ", avatar: { icon: "vehicle:coupe" }, equipped: { theme: "theme:nope" } }, settings: { sfx: 7, fps: 144, practiceDays: [0, 1, 1, 9, 3], windowMode: "fullscreen", suggest: { idleMinutes: 0 } }, inventory: { owned: ["nope", "avatar:zap"] }, resume: { mode: "chess" }, records: 5, keys: "x", ghosts: { tracks: { a: { marks: [1] } } } }, NOW);
    expect(odd.profile).toMatchObject({ xp: 0, coins: 0, rank: 10, name: "Player" });
    expect(odd.profile.avatar.icon).toBe("avatar:user"); // an item of the wrong kind is not accepted
    expect(odd.profile.equipped.theme).toBe("theme:nexus");
    expect(odd.settings).toMatchObject({ sfx: 1, fps: 60, practiceDays: [1, 3], windowMode: "window" });
    expect(odd.settings.suggest.idleMinutes).toBe(2);
    expect(odd.inventory.owned).toContain("avatar:zap");
    expect(odd.inventory.owned).not.toContain("nope");
    expect(odd.inventory.owned).toContain("theme:nexus"); // starter items are always there
    expect(odd.resume).toBeNull();
    expect(odd.ghosts.tracks).toEqual({});
  });

  it("items are bought with coins and only once", () => {
    const zap = itemById("avatar:zap")!;
    const poor = fresh();
    expect(buyItem(poor, zap)).toBe(poor);
    const rich = { ...poor, profile: { ...poor.profile, coins: 500 } };
    const bought = buyItem(rich, zap);
    expect(bought.profile.coins).toBe(380);
    expect(bought.inventory.owned).toContain("avatar:zap");
    expect(buyItem(bought, zap)).toBe(bought);
    expect(buyItem(rich, itemById("avatar:crown")!)).toBe(rich); // not for sale: it is earned
  });
});

describe("empty rounds", () => {
  it("nothing typed changes nothing that matters", () => {
    const out = applyResult(fresh(), result({ stats: emptyStats(), completed: false }), ctx());
    expect(out.summary.xp).toBe(0);
    expect(out.state.profile.totals.sessions).toBe(0);
    expect(out.session.counted).toBe(false);
  });
});
