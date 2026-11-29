import { describe, expect, it } from "vitest";
import { ACHIEVEMENTS, achievementById } from "./achievements";
import { LEVELS, MAX_STARS, WORLDS, bossBeaten, dueMilestones, emptyCampaign, levelById, levelOpen, nextLevel, normalizeCampaign, placementWorld, recordRun, starRules, starsFor, totalStars, worldOpen } from "./campaign";
import { emptyKeyStats } from "./keystats";
import { advanceMissions, currentMissions, dailyMissions, emptyMissions, normalizeMissions, weeklyMissions, type MissionContext, type MissionEvent } from "./missions";
import { accuracyFactor, addDays, comboInfo, dayNumber, emptyStreak, levelInfo, plannedBetween, practiced, repeatFactor, roundXp, streakView, weekOf, weekdayOf, xpToNext, type XpContext } from "./progression";
import { RANKS, disciplineOf, formOf, rankReport, shownDisciplines } from "./ranks";
import { ITEMS, STARTER_ITEMS, itemById, newlyUnlocked, unlockMet } from "./rewards";
import { emptyStats, type RoundStats } from "./stats";
import type { KeyStats, Session } from "../types";

function stats(o: Partial<RoundStats> = {}): RoundStats {
  const wpm = o.wpm ?? 50;
  const durationMs = o.durationMs ?? 60_000;
  const chars = o.chars ?? Math.round((wpm * 5 * durationMs) / 60_000);
  const accuracy = o.accuracy ?? 97;
  const keystrokes = o.keystrokes ?? Math.round(chars / (accuracy / 100));
  return { ...emptyStats(), wpm, rawWpm: wpm + 2, durationMs, chars, accuracy, keystrokes, errors: keystrokes - chars, words: Math.round(chars / 5), consistency: 72, maxCombo: 40, longestClean: 60, ...o };
}

const XP: XpContext = { mode: "speed", completed: true, counted: true, baselineWpm: 0, repeats: 0, improved: false };

let sid = 0;
function session(o: Partial<Session> = {}): Session {
  return { id: `s${++sid}`, startedAt: sid * 1000, endedAt: sid * 1000 + 60_000, day: "2026-11-28", mode: "speed", variant: "60:words", durationMs: 60_000, wpm: 50, rawWpm: 52, accuracy: 96, consistency: 70, chars: 250, keystrokes: 260, errors: 10, words: 50, maxCombo: 30, score: 0, xp: 50, coins: 4, completed: true, counted: true, ...o };
}

/** Key statistics in which every listed character is thoroughly mastered. */
function mastered(chars: string, o: { ea?: number; es?: number } = {}): KeyStats {
  const s = emptyKeyStats();
  for (const c of chars) s.keys[c] = { h: 400, m: 4, ea: o.ea ?? 0.99, es: o.es ?? 200, n: 400, d: "2026-11-28" };
  return s;
}
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const EVERYTHING = LETTERS + "0123456789.,;:'\"?!-()`~@#$%^&*_=+[]{}\\|<>/";
function fullyMastered(): KeyStats {
  const s = mastered(EVERYTHING);
  for (const g of ["caps", "punct", "digits", "symbols"] as const) s[g] = { h: 500, m: 3, ea: 0.99 };
  return s;
}

describe("experience and levels", () => {
  it("levels take more and more experience", () => {
    expect(xpToNext(1)).toBe(80);
    expect(xpToNext(2)).toBeGreaterThan(xpToNext(1));
    expect(levelInfo(0)).toMatchObject({ level: 1, into: 0, need: 80, progress: 0 });
    expect(levelInfo(79).level).toBe(1);
    expect(levelInfo(80)).toMatchObject({ level: 2, into: 0 });
    expect(levelInfo(80 + 126 + 10)).toMatchObject({ level: 3, into: 10 });
    expect(levelInfo(1e9)).toMatchObject({ level: 99, progress: 1 });
    expect(levelInfo(-5).level).toBe(1);
  });

  it("experience follows accuracy steeply", () => {
    expect(accuracyFactor(70)).toBe(0.1);
    expect(accuracyFactor(90)).toBeCloseTo(0.5);
    expect(accuracyFactor(96)).toBeCloseTo(0.95);
    expect(accuracyFactor(100)).toBeCloseTo(1.25);
    const careful = roundXp(stats({ wpm: 40, accuracy: 98 }), XP).xp;
    const sloppy = roundXp(stats({ wpm: 60, accuracy: 82 }), XP).xp;
    expect(careful).toBeGreaterThan(sloppy * 2); // fast and wrong earns far less than slower and right
  });

  it("time alone earns nothing: mashing keys for ten minutes is worth less than one clean minute", () => {
    const mash = roundXp(stats({ durationMs: 600_000, chars: 300, keystrokes: 3000, accuracy: 10, wpm: 6 }), XP).xp;
    const clean = roundXp(stats({ durationMs: 60_000, wpm: 45, accuracy: 97 }), XP).xp;
    expect(mash).toBeLessThan(clean / 4);
  });

  it("rewards beating your own pace and a steady rhythm, never a round that does not count", () => {
    const base = roundXp(stats({ wpm: 50 }), { ...XP, baselineWpm: 0 }).xp;
    expect(roundXp(stats({ wpm: 50 }), { ...XP, baselineWpm: 40 }).xp).toBeGreaterThan(base);
    expect(roundXp(stats({ wpm: 50 }), { ...XP, baselineWpm: 60 }).xp).toBe(base);
    expect(roundXp(stats({ wpm: 50, consistency: 95 }), XP).xp).toBeGreaterThan(roundXp(stats({ wpm: 50, consistency: 60 }), XP).xp);
    expect(roundXp(stats(), { ...XP, counted: false })).toEqual({ xp: 0, parts: [] });
    expect(roundXp(stats({ chars: 4 }), XP).xp).toBe(0);
    expect(roundXp(stats(), { ...XP, completed: false }).xp).toBeLessThan(base);
    expect(roundXp(stats({ durationMs: 3000, chars: 60, wpm: 240, accuracy: 100 }), XP).xp).toBeLessThanOrEqual(6);
  });

  it("pays less for replaying the same content on one day, unless a best was set", () => {
    expect([0, 1, 2, 3, 4, 9].map(repeatFactor)).toEqual([1, 0.85, 0.65, 0.5, 0.4, 0.4]);
    const first = roundXp(stats(), XP).xp;
    const fourth = roundXp(stats(), { ...XP, repeats: 3 }).xp;
    expect(fourth).toBeLessThan(first * 0.6);
    expect(roundXp(stats(), { ...XP, repeats: 3, improved: true }).xp).toBe(first);
  });

  it("explains itself", () => {
    const r = roundXp(stats({ errors: 0, accuracy: 100, keystrokes: 250, consistency: 90 }), { ...XP, baselineWpm: 40 });
    expect(r.parts.map((p) => p.label)).toEqual(expect.arrayContaining(["Faster than your recent pace", "Steady rhythm", "Flawless"]));
    expect(r.parts.reduce((a, p) => a + p.xp, 0)).toBeGreaterThanOrEqual(r.xp - 3);
  });

  it("combo multipliers step up", () => {
    expect(comboInfo(0)).toMatchObject({ tier: 0, mult: 1, next: 20, progress: 0 });
    expect(comboInfo(35)).toMatchObject({ tier: 1, mult: 1.5, next: 50, progress: 0.5 });
    expect(comboInfo(400)).toMatchObject({ tier: 5, mult: 5, next: null, progress: 1 });
  });
});

describe("days and the practice streak", () => {
  it("does date arithmetic without a clock", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(dayNumber("2026-11-29") - dayNumber("2026-11-28")).toBe(1);
    expect(weekdayOf("2026-11-28")).toBe(6); // a Saturday
    expect(weekdayOf("2026-11-30")).toBe(1);
    expect(weekOf("2026-11-28")).toBe("2026-W48");
    expect(weekOf("2027-01-01")).toBe("2026-W53");
    expect(weekOf("2027-01-04")).toBe("2027-W01");
  });

  const all: number[] = [];
  const weekdays = [1, 2, 3, 4, 5];

  it("grows by one for each practice day", () => {
    let s = emptyStreak();
    for (const [day, count] of [["2026-11-23", 1], ["2026-11-23", 1], ["2026-11-24", 2], ["2026-11-25", 3]] as const) {
      s = practiced(s, day, all).streak;
      expect(s.count).toBe(count);
    }
    expect(practiced(emptyStreak(), "2026-11-23", all).event).toBe("started");
    expect(practiced(s, "2026-11-25", all).event).toBe("same");
    expect(s.best).toBe(3);
  });

  it("is not broken by days that are not practice days", () => {
    let s = emptyStreak();
    for (const day of ["2026-11-26", "2026-11-27"]) s = practiced(s, day, weekdays).streak; // Thursday, Friday
    const monday = practiced(s, "2026-11-30", weekdays);
    expect(monday.event).toBe("continued");
    expect(monday.streak.count).toBe(3);
    expect(plannedBetween("2026-11-27", "2026-11-30", weekdays)).toBe(0);
    expect(plannedBetween("2026-11-27", "2026-11-30", all)).toBe(2);
  });

  it("earns rest days that cover missed days", () => {
    let s = emptyStreak();
    for (let i = 0; i < 5; i++) s = practiced(s, addDays("2026-11-01", i), all).streak;
    expect(s).toMatchObject({ count: 5, rest: 1, toRest: 0 });
    const back = practiced(s, "2026-11-07", all); // the 6th was missed
    expect(back).toMatchObject({ event: "rested", restUsed: 1 });
    expect(back.streak).toMatchObject({ count: 6, rest: 0 });
    // never more than three in hand
    for (let i = 0; i < 40; i++) s = practiced(s, addDays("2026-11-06", i), all).streak;
    expect(s.rest).toBe(3);
  });

  it("is never wiped out: without rest days it is halved once, however long the gap", () => {
    let s = emptyStreak();
    for (let i = 0; i < 4; i++) s = practiced(s, addDays("2026-10-01", i), all).streak;
    s = { ...s, count: 30, best: 30, rest: 0 };
    const afterAWeek = practiced(s, addDays(s.lastDay, 8), all);
    expect(afterAWeek.event).toBe("eased");
    expect(afterAWeek.streak.count).toBe(15);
    expect(afterAWeek.streak.best).toBe(30);
    expect(practiced(s, addDays(s.lastDay, 300), all).streak.count).toBe(15); // not 0, and not halved again and again
    expect(practiced({ ...s, count: 1 }, addDays(s.lastDay, 9), all).streak.count).toBe(1);
  });

  it("says how it stands today without changing it", () => {
    const s = { count: 6, best: 9, lastDay: "2026-11-25", rest: 1, toRest: 2 };
    expect(streakView(s, "2026-11-25", all)).toMatchObject({ count: 6, today: true, after: 6 });
    expect(streakView(s, "2026-11-26", all)).toMatchObject({ today: false, missed: 0, covered: true, after: 7 });
    expect(streakView(s, "2026-11-27", all)).toMatchObject({ missed: 1, covered: true, after: 7 });
    expect(streakView(s, "2026-11-29", all)).toMatchObject({ missed: 3, covered: false, after: 3 });
    expect(streakView(emptyStreak(), "2026-11-29", all)).toMatchObject({ count: 0, after: 1 });
  });
});

describe("ranks", () => {
  it("are ten, each asking more than the one before", () => {
    expect(RANKS.map((r) => r.name)).toEqual(["Keyboard Rookie", "Finger Explorer", "Typing Apprentice", "Word Warrior", "Speed Challenger", "Precision Specialist", "Keyboard Elite", "Typing Master", "Keyboard Grandmaster", "Typing Legend"]);
    for (let i = 1; i < RANKS.length; i++) {
      for (const k of ["wpm", "accuracy", "consistency", "letters", "keyboard", "punctuation", "disciplines"] as const) expect(RANKS[i][k]).toBeGreaterThanOrEqual(RANKS[i - 1][k]);
    }
  });

  it("take the form from recent measured rounds, leaving out the slowest third", () => {
    const list = [60, 58, 62, 30, 61, 59].map((wpm) => session({ wpm }));
    const f = formOf(list);
    expect(f.rounds).toBe(6);
    expect(f.wpm).toBe(60.5); // 62 61 60 59: the 58 and the off-day 30 are left out
    // rounds that are too short, abandoned, uncounted, or in modes whose speed is not comparable are not used
    expect(formOf([session({ durationMs: 5000 }), session({ completed: false }), session({ counted: false }), session({ mode: "defender" }), session({ mode: "zen" }), session({ mode: "code", variant: "python" })]).rounds).toBe(0);
  });

  it("speed alone does not make a rank", () => {
    // 95 words a minute, but sloppy, on letters only, in a single mode
    const fast = Array.from({ length: 12 }, () => session({ wpm: 95, accuracy: 89, consistency: 40 }));
    const report = rankReport(fast, mastered(LETTERS, { ea: 0.9 }), 1);
    expect(report.earned).toBeLessThanOrEqual(2);
    const unmet = report.requirements.filter((r) => !r.met).map((r) => r.id);
    expect(unmet).toContain("accuracy");
    expect(report.requirements.find((r) => r.id === "wpm")!.met).toBe(true);
  });

  it("the same speed with accuracy, rhythm, mastery and breadth ranks high", () => {
    const rounds: Session[] = [
      ...Array.from({ length: 6 }, () => session({ wpm: 95, accuracy: 98.5, consistency: 85 })),
      session({ wpm: 92, accuracy: 98, consistency: 84, variant: "60:sentences" }),
      session({ wpm: 90, accuracy: 98, consistency: 83, variant: "300:mixed", durationMs: 300_000, chars: 2250 }),
      session({ mode: "code", variant: "python", wpm: 52, accuracy: 98, consistency: 70 }),
      session({ mode: "race", variant: "neon-coast", wpm: 94, accuracy: 98, consistency: 82 }),
      session({ mode: "defender", variant: "endless", wpm: 60, accuracy: 97, consistency: 60 }),
    ];
    const report = rankReport(rounds, fullyMastered(), 1);
    expect(shownDisciplines(rounds, fullyMastered(), RANKS[9])).toEqual(["words", "sentences", "symbols", "programming", "endurance", "racing", "defence"]);
    expect(report.earned).toBe(10);
    expect(report.next).toBeNull();
  });

  it("a rank once reached is kept, and the report shows what the next one takes", () => {
    const poor = Array.from({ length: 8 }, () => session({ wpm: 18, accuracy: 86, consistency: 30 }));
    const report = rankReport(poor, emptyKeyStats(), 6);
    expect(report.earned).toBe(1);
    expect(report.next?.n).toBe(7);
    expect(report.requirements.map((r) => r.id)).toEqual(["rounds", "wpm", "accuracy", "consistency", "letters", "keyboard", "punctuation", "disciplines"]);
    for (const r of report.requirements) expect(r.progress).toBeGreaterThanOrEqual(0);
    // a new player is told to play measured rounds first
    expect(rankReport([], emptyKeyStats(), 1).requirements[0]).toMatchObject({ id: "rounds", have: 0, need: 5, met: false });
  });

  it("knows what kind of exercise a round was", () => {
    expect(disciplineOf(session({ variant: "60:words" }))).toBe("words");
    expect(disciplineOf(session({ variant: "60:sentences" }))).toBe("sentences");
    expect(disciplineOf(session({ mode: "campaign", variant: "w6-4" }))).toBe("programming");
    expect(disciplineOf(session({ mode: "campaign", variant: "w5-2" }))).toBe("racing");
    expect(disciplineOf(session({ mode: "zen", variant: "" }))).toBeNull();
  });
});

describe("campaign", () => {
  it("has eight worlds of six missions and a boss, in the order asked for", () => {
    expect(WORLDS.map((w) => w.name)).toEqual(["Keyboard Foundations", "Finger Mastery", "Word Explorer", "Sentence City", "Speed Highway", "Programming Universe", "Precision Arena", "Master Typist"]);
    for (const w of WORLDS) {
      expect(w.levels).toHaveLength(7);
      expect(w.levels.filter((l) => l.boss).map((l) => l.index)).toEqual([7]);
      expect(w.levels.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7].map((i) => `w${w.n}-${i}`));
    }
    expect(LEVELS).toHaveLength(56);
    expect(MAX_STARS).toBe(168);
    expect(achievementById("stars-168")!.need).toBe(MAX_STARS);
  });

  it("teaches the whole alphabet in the first world, a few keys at a time", () => {
    const lessons = WORLDS[0].levels.filter((l) => l.source.type === "lesson").map((l) => l.source as { allowed: string; teach: string });
    let known = "";
    for (const l of lessons) {
      for (const k of l.teach) expect(l.allowed).toContain(k); // what is taught can be typed
      for (const k of known) expect(l.allowed).toContain(k); // nothing learned is dropped
      expect(l.teach.length).toBeLessThanOrEqual(8);
      known = l.allowed;
    }
    for (const c of LETTERS) expect(known).toContain(c);
    expect(lessons[0].allowed).toBe("asdfjkl;");
  });

  it("gets harder from world to world", () => {
    // bosses that are fought by typing prose: code is slower by nature, and a race is won on the road
    const prose = WORLDS.map((w) => w.levels[6]).filter((b) => b.discipline !== "programming" && b.discipline !== "racing");
    expect(prose).toHaveLength(6);
    for (let i = 1; i < prose.length; i++) expect(prose[i].par.wpm).toBeGreaterThan(prose[i - 1].par.wpm);
    for (const l of LEVELS) {
      const [one, two, three] = starRules(l);
      expect(one.wpm).toBeLessThanOrEqual(two.wpm);
      expect(two.wpm).toBeLessThanOrEqual(three.wpm);
      expect(one.accuracy).toBeLessThan(two.accuracy);
      expect(three.accuracy).toBeLessThanOrEqual(99.5);
    }
  });

  it("gives stars for speed and accuracy together", () => {
    const l = levelById("w3-1")!; // par 24 wpm at 94%
    expect(starRules(l)).toEqual([{ wpm: 18, accuracy: 90 }, { wpm: 24, accuracy: 94 }, { wpm: 31, accuracy: 96.5 }]);
    expect(starsFor(l, { wpm: 40, accuracy: 89, finished: true })).toBe(0); // fast but inaccurate: not passed
    expect(starsFor(l, { wpm: 18, accuracy: 90, finished: true })).toBe(1);
    expect(starsFor(l, { wpm: 40, accuracy: 94, finished: true })).toBe(2); // speed without the accuracy for three
    expect(starsFor(l, { wpm: 31, accuracy: 97, finished: true })).toBe(3);
    expect(starsFor(l, { wpm: 60, accuracy: 99, finished: false })).toBe(0);
  });

  it("decides races on the road and defence by the wave reached", () => {
    const race = levelById("w5-2")!;
    expect(starsFor(race, { wpm: 30, accuracy: 95, finished: true, place: 1, racers: 4 })).toBe(3);
    expect(starsFor(race, { wpm: 30, accuracy: 95, finished: true, place: 3, racers: 4 })).toBe(1);
    expect(starsFor(race, { wpm: 30, accuracy: 95, finished: true, place: 4, racers: 4 })).toBe(0);
    expect(starsFor(race, { wpm: 99, accuracy: 70, finished: true, place: 1, racers: 4 })).toBe(0);
    const vanta = levelById("w5-7")!;
    expect(starsFor(vanta, { wpm: 50, accuracy: 96, finished: true, place: 2, racers: 2 })).toBe(0); // the boss must be beaten
    expect(starsFor(vanta, { wpm: 50, accuracy: 98, finished: true, place: 1, racers: 2 })).toBe(3);
    const defence = levelById("w8-3")!;
    expect(starsFor(defence, { wpm: 0, accuracy: 95, finished: true, wave: 7 })).toBe(0);
    expect(starsFor(defence, { wpm: 0, accuracy: 95, finished: true, wave: 8 })).toBe(1);
    expect(starsFor(defence, { wpm: 0, accuracy: 95, finished: true, wave: 14 })).toBe(3);
    const boss = levelById("w1-7")!;
    expect(starsFor(boss, { wpm: 60, accuracy: 99, finished: true, bossDefeated: false })).toBe(0);
    expect(starsFor(boss, { wpm: 60, accuracy: 99, finished: true, bossDefeated: true })).toBe(3);
  });

  it("opens missions one after another and worlds by beating the boss", () => {
    let c = emptyCampaign();
    expect(nextLevel(c)?.id).toBe("w1-1");
    expect(levelOpen(c, levelById("w1-2")!)).toBe(false);
    expect(worldOpen(c, 2)).toBe(false);
    for (const l of WORLDS[0].levels.slice(0, 6)) c = recordRun(c, l, { wpm: 20, accuracy: 96, finished: true }, 1).campaign;
    expect(nextLevel(c)?.id).toBe("w1-7");
    expect(worldOpen(c, 2)).toBe(false);
    const failed = recordRun(c, levelById("w1-7")!, { wpm: 30, accuracy: 96, finished: true, bossDefeated: false }, 2);
    expect(failed.stars).toBe(0);
    expect(worldOpen(failed.campaign, 2)).toBe(false);
    const won = recordRun(c, levelById("w1-7")!, { wpm: 16, accuracy: 93, finished: true, bossDefeated: true }, 3);
    expect(won).toMatchObject({ stars: 2, gained: 2, firstClear: true });
    expect(bossBeaten(won.campaign, 1)).toBe(true);
    expect(worldOpen(won.campaign, 2)).toBe(true);
    expect(nextLevel(won.campaign)?.id).toBe("w2-1");
  });

  it("never takes stars away, and keeps the best figures", () => {
    const l = levelById("w3-1")!;
    let c = recordRun(emptyCampaign(), l, { wpm: 35, accuracy: 98, finished: true }, 1).campaign;
    const worse = recordRun(c, l, { wpm: 19, accuracy: 91, finished: true }, 2);
    expect(worse).toMatchObject({ stars: 1, gained: 0, firstClear: false });
    c = worse.campaign;
    expect(c.levels[l.id]).toMatchObject({ stars: 3, bestWpm: 35, bestAccuracy: 98, plays: 2, clearedAt: 1 });
    expect(totalStars(c)).toBe(3);
  });

  it("lets a good typist start further on, but never past a world they would not pass", () => {
    expect(placementWorld(10, 99)).toBe(1);
    expect(placementWorld(60, 85)).toBe(1); // fast but inaccurate: back to the foundations
    expect(placementWorld(20, 94)).toBe(2);
    expect(placementWorld(40, 91)).toBe(3);
    expect(placementWorld(40, 95)).toBe(4);
    expect(placementWorld(90, 99)).toBe(5);
    const c = { ...emptyCampaign(), placedWorld: 4 };
    expect(worldOpen(c, 4)).toBe(true);
    expect(worldOpen(c, 5)).toBe(false);
    expect(nextLevel(c)?.id).toBe("w4-1");
    expect(levelOpen(c, levelById("w2-1")!)).toBe(true); // earlier worlds stay open for their stars
  });

  it("pays star milestones once", () => {
    let c = emptyCampaign();
    for (const l of WORLDS[0].levels.slice(0, 3)) c = recordRun(c, l, { wpm: 60, accuracy: 99, finished: true }, 1).campaign;
    const due = dueMilestones(c);
    expect(due.map((d) => d.id)).toEqual(["w1-s9"]);
    expect(dueMilestones({ ...c, claimed: ["w1-s9"] })).toEqual([]);
  });

  it("reads back whatever was stored", () => {
    expect(normalizeCampaign(undefined)).toEqual(emptyCampaign());
    const c = normalizeCampaign({ levels: { "w1-1": { stars: 9, bestWpm: "x", plays: 2.4 }, nope: { stars: 3 } }, claimed: ["a", 3], placedWorld: 99 });
    expect(c.levels).toEqual({ "w1-1": { stars: 3, bestWpm: 0, bestAccuracy: 0, plays: 2, clearedAt: null } });
    expect(c.claimed).toEqual(["a"]);
    expect(c.placedWorld).toBe(8);
  });
});

describe("missions", () => {
  const ctx: MissionContext = { day: "2026-11-28", week: "2026-W48", seed: 42, level: "standard", form: { wpm: 45, accuracy: 95.2, rounds: 12 }, weakKeys: ["b", "y", "p", "q"], dailyGoalMin: 10, practiceDays: 5, campaignOpen: true, bossWorld: null, bestWave: 6 };
  const event = (o: Partial<MissionEvent> = {}): MissionEvent => ({ at: 99, mode: "speed", counted: true, completed: true, durationMs: 60_000, accuracy: 96, wpm: 48, words: 48, maxCombo: 40, longestClean: 70, keys: {}, records: 0, bossDefeated: false, stars: 0, wave: 0, place: null, facts: 0, chapters: 0, ...o });

  it("are three a day and three a week, the same whenever they are asked for that day", () => {
    const a = dailyMissions(ctx);
    expect(a).toHaveLength(3);
    expect(dailyMissions(ctx)).toEqual(a);
    expect(dailyMissions({ ...ctx, day: "2026-11-29" }).map((x) => x.id)).not.toEqual(a.map((x) => x.id));
    const w = weeklyMissions(ctx);
    expect(w).toHaveLength(3);
    expect(new Set(w.map((x) => x.kind)).size).toBeGreaterThanOrEqual(2);
    for (const mi of [...a, ...w]) {
      expect(mi.target).toBeGreaterThan(0);
      expect(mi.text.length).toBeGreaterThan(10);
      expect(mi.doneAt).toBeNull();
    }
    // one to keep the habit, one about the quality of the typing, one to go and play
    expect(["minutes", "words", "rounds"]).toContain(a[0].kind);
    expect(["accuracy", "clean", "combo", "weak", "speed", "record"]).toContain(a[1].kind);
  });

  it("are sized to the player and to the level they chose", () => {
    const kinds = new Map<string, number[]>();
    for (let d = 1; d <= 28; d++) {
      for (const level of ["relaxed", "ambitious"] as const) {
        const mi = dailyMissions({ ...ctx, level, day: `2026-10-${String(d).padStart(2, "0")}` })[0];
        if (mi.kind === "minutes") kinds.set(level, [...(kinds.get(level) ?? []), mi.target]);
      }
    }
    expect(Math.max(...kinds.get("relaxed")!)).toBeLessThan(Math.min(...kinds.get("ambitious")!));
    // a new player is never asked to beat records or a pace they have not set
    for (let d = 1; d <= 28; d++) {
      const day = `2026-09-${String(d).padStart(2, "0")}`;
      const fresh = dailyMissions({ ...ctx, day, form: { wpm: 0, accuracy: 0, rounds: 0 }, weakKeys: [] });
      expect(fresh.map((x) => x.kind)).not.toContain("record");
      expect(fresh.map((x) => x.kind)).not.toContain("speed");
      expect(fresh.map((x) => x.kind)).not.toContain("weak");
    }
    // the weak-key mission names the player's own keys
    const weak = Array.from({ length: 60 }, (_, i) => dailyMissions({ ...ctx, day: addDays("2026-01-01", i) })[1]).find((x) => x.kind === "weak")!;
    expect(weak.keys).toBe("bypq");
    expect(weak.text).toContain("B, Y, P, Q");
    // a boss that is next in the campaign turns up as a mission
    const boss = Array.from({ length: 30 }, (_, i) => dailyMissions({ ...ctx, bossWorld: 3, day: addDays("2026-02-01", i) })[2]).filter((x) => x.kind === "boss");
    expect(boss.length).toBeGreaterThan(3);
  });

  it("roll over with the day and the week, keeping what is still current", () => {
    let m = currentMissions(emptyMissions(), ctx);
    expect(m.day).toBe("2026-11-28");
    expect(currentMissions(m, ctx)).toBe(m); // nothing to do
    m = advanceMissions(m, event({ durationMs: 30 * 60_000, words: 2000, accuracy: 99 })).state;
    const next = currentMissions(m, { ...ctx, day: "2026-11-29" });
    expect(next.daily).not.toEqual(m.daily);
    expect(next.weekly).toEqual(m.weekly); // same week: the quests carry on
    expect(currentMissions(next, { ...ctx, day: "2026-11-30", week: "2026-W49" }).weekly).not.toEqual(m.weekly);
  });

  it("advance by what was really done", () => {
    const mk = (kind: string, target: number, extra: object = {}) => ({ id: `x:${kind}`, kind, title: kind, text: "", target, progress: 0, xp: 10, coins: 5, doneAt: null, ...extra });
    const state = normalizeMissions({
      day: "d", week: "w", weekly: [],
      daily: [
        mk("minutes", 3), mk("words", 100), mk("accuracy", 1, { seconds: 60, accuracy: 97 }), mk("speed", 1, { seconds: 30, wpm: 50 }), mk("weak", 20, { keys: "by" }),
        mk("combo", 80), mk("clean", 120), mk("rounds", 2, { mode: "trainer" }), mk("modes", 2, { keys: "" }), mk("race", 1, { places: 3, mode: "race" }),
        mk("wave", 5, { mode: "defender" }), mk("facts", 5), mk("chapter", 1), mk("stars", 3), mk("boss", 1), mk("record", 1), mk("code", 1, { mode: "code" }),
      ],
    });
    const get = (s: typeof state, kind: string) => s.daily.find((x) => x.kind === kind)!;
    // one ordinary minute at 96%: time and words move; the 97% and 50 wpm missions do not
    let r = advanceMissions(state, event({ keys: { b: { h: 6, m: 2, ms: 0, n: 0 }, y: { h: 5, m: 0, ms: 0, n: 0 }, e: { h: 30, m: 0, ms: 0, n: 0 } } }));
    expect(get(r.state, "minutes").progress).toBe(1);
    expect(get(r.state, "words").progress).toBe(48);
    expect(get(r.state, "accuracy").progress).toBe(0);
    expect(get(r.state, "speed").progress).toBe(0);
    expect(get(r.state, "weak").progress).toBe(11); // only correct presses of B and Y
    expect(get(r.state, "combo").progress).toBe(40);
    expect(get(r.state, "modes")).toMatchObject({ progress: 1, keys: "speed" });
    expect(r.completed).toEqual([]);
    // words below 95% accuracy are not counted
    r = advanceMissions(r.state, event({ accuracy: 90, words: 500, maxCombo: 90, longestClean: 130, mode: "trainer" }));
    expect(get(r.state, "words").progress).toBe(48);
    expect(r.completed.map((x) => x.kind).sort()).toEqual(["clean", "combo", "modes"]);
    expect(get(r.state, "rounds").progress).toBe(1);
    // a round that does not count moves nothing
    const before = r.state;
    expect(advanceMissions(before, event({ counted: false, accuracy: 100, wpm: 200, durationMs: 600_000 })).state).toEqual(before);
    // the rest, each by its own kind of event
    r = advanceMissions(r.state, event({ accuracy: 98, wpm: 55, words: 60, durationMs: 61_000, records: 1, stars: 3, bossDefeated: true, facts: 5, chapters: 1 }));
    expect(r.completed.map((x) => x.kind).sort()).toEqual(["accuracy", "boss", "chapter", "facts", "minutes", "record", "speed", "stars", "words"]);
    r = advanceMissions(r.state, event({ mode: "race", place: 2 }));
    expect(get(r.state, "race").doneAt).toBe(99);
    r = advanceMissions(r.state, event({ mode: "defender", wave: 5 }));
    expect(get(r.state, "wave").doneAt).toBe(99);
    r = advanceMissions(r.state, event({ mode: "code" }));
    expect(get(r.state, "code").doneAt).toBe(99);
    // finished missions stay as they are
    const done = get(r.state, "combo");
    expect(get(advanceMissions(r.state, event({ maxCombo: 999 })).state, "combo")).toBe(done);
  });

  it("pay a bonus once when all of a day's missions are done", () => {
    const three = normalizeMissions({ day: "d", week: "w", weekly: [], daily: ["a", "b", "c"].map((id) => ({ id, kind: "rounds", title: id, text: "", target: 1, progress: 0, xp: 1, coins: 1, doneAt: null })) });
    const r = advanceMissions(three, event());
    expect(r.completed).toHaveLength(3);
    expect(r.dailyBonus).toBe(true);
    expect(r.state.perfectDays).toBe(1);
    const again = advanceMissions(r.state, event());
    expect(again.dailyBonus).toBe(false);
    expect(again.state.perfectDays).toBe(1);
    expect(again.weeklyBonus).toBe(false); // no quests, no quest bonus
  });
});

describe("rewards and achievements", () => {
  it("every item is obtained by playing: coins, an unlock in the game, or it is a starter", () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const i of ITEMS) {
      const ways = [i.starter, i.price != null, i.unlock != null].filter(Boolean).length;
      expect(ways, i.id).toBe(1);
      if (i.price != null) expect(i.price).toBeGreaterThan(0);
      if (i.unlock?.achievement) expect(achievementById(i.unlock.achievement), `${i.id} needs achievement ${i.unlock.achievement}`).toBeDefined();
      if (i.unlock?.boss) expect(i.unlock.boss).toBeLessThanOrEqual(8);
    }
    // one starter of every kind, so nothing is ever unequipped
    for (const kind of new Set(ITEMS.map((i) => i.kind))) expect(STARTER_ITEMS.some((id) => itemById(id)!.kind === kind), kind).toBe(true);
  });

  it("hands over items as soon as their condition is met", () => {
    const none = { level: 1, rank: 1, bosses: [], stars: 0, achievements: [] };
    expect(newlyUnlocked(STARTER_ITEMS, none)).toEqual([]);
    const got = newlyUnlocked(STARTER_ITEMS, { ...none, level: 5, bosses: [1], achievements: ["streak-7"] }).map((i) => i.id);
    expect(got).toEqual(expect.arrayContaining(["avatar:compass", "title:home-row", "avatar:flame", "track:midnight-city"]));
    expect(newlyUnlocked([...STARTER_ITEMS, ...got], { ...none, level: 5, bosses: [1], achievements: ["streak-7"] })).toEqual([]);
    expect(unlockMet({ rank: 5 }, { ...none, rank: 4 })).toBe(false);
    expect(unlockMet({ rank: 5, level: 3 }, { ...none, rank: 5, level: 3 })).toBe(true);
  });

  it("achievements are distinct and each can be reached", () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(60);
    for (const a of ACHIEVEMENTS) {
      expect(a.need, a.id).toBeGreaterThan(0);
      expect(a.text.length, a.id).toBeGreaterThan(10);
    }
  });
});
