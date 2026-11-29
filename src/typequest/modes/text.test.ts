import { describe, expect, it } from "vitest";
import { LEVELS } from "../core/campaign";
import { CERTS } from "../core/plans";
import { seeded } from "../core/rng";
import { emptyState } from "../core/state";
import { emptyStats } from "../core/stats";
import { DRILLS } from "../core/texts";
import type { RoundSpec } from "../spec";
import type { KeyStats } from "../types";
import { guideFor, planText, typeable, type TextOutcome } from "./text";

const ctx = () => ({ state: emptyState(1_700_000_000_000), sessions: [], rng: seeded(5) });
const outcome = (o: Partial<TextOutcome> = {}): TextOutcome => ({ stats: { ...emptyStats(), wpm: 45, accuracy: 97, chars: 300, keystrokes: 310, durationMs: 80_000 }, completed: true, startedAt: 1, endedAt: 2, taint: null, failed: null, bossDefeated: false, text: "what was typed", ...o });
const ascii = (text: string) => /^[\x20-\x7e\n]*$/.test(text);

/** Key statistics in which every letter has the same mastery. */
function keysAt(accuracy: number, ms: number): KeyStats {
  const k = emptyState(1).keys;
  for (const ch of "abcdefghijklmnopqrstuvwxyz") k.keys[ch] = { h: 200, m: 0, ea: accuracy, es: ms, n: 200, d: "2026-11-01" };
  return k;
}

describe("plans for the rounds that are typed from start to end", () => {
  it("plans a speed test with a clock and more text to come", () => {
    const plan = planText({ mode: "speed", seconds: 30, text: "words", punctuation: false, numbers: false }, ctx())!;
    expect(plan.seconds).toBe(30);
    expect(plan.resumable).toBe(false);
    expect(plan.passage.text.length).toBeGreaterThan(200);
    expect(/^[a-z ]+$/.test(plan.passage.text)).toBe(true);
    expect(plan.more!().length).toBeGreaterThan(100);
    const r = plan.toResult(outcome());
    expect(r).toMatchObject({ mode: "speed", variant: "30:words", completed: true, counted: true });
  });

  it("marks a round that must not count, and one that ended early", () => {
    const plan = planText({ mode: "speed", seconds: 60, text: "sentences", punctuation: true, numbers: false }, ctx())!;
    expect(plan.toResult(outcome({ taint: "The NEXUS Auto Typer was typing." }))).toMatchObject({ counted: false, note: "The NEXUS Auto Typer was typing." });
    expect(plan.toResult(outcome({ completed: false })).completed).toBe(false);
  });

  it("plans every campaign mission that is typed, in typeable characters", () => {
    for (const level of LEVELS) {
      const plan = planText({ mode: "campaign", levelId: level.id }, ctx());
      if (level.source.type === "race" || level.source.type === "defender") {
        expect(plan).toBeNull();
        continue;
      }
      expect(plan, level.id).not.toBeNull();
      expect(plan!.passage.text.length, level.id).toBeGreaterThan(20);
      expect(ascii(plan!.passage.text), level.id).toBe(true);
      expect(plan!.goals.length).toBeGreaterThan(0);
      if (level.boss) {
        expect(plan!.boss?.name).toBe(level.boss.name);
        expect(plan!.more, level.id).toBeTypeOf("function");
        expect(plan!.resumable).toBe(false);
      }
      const r = plan!.toResult(outcome({ bossDefeated: !!level.boss }));
      expect(r.level).toMatchObject({ id: level.id, run: { wpm: 45, accuracy: 97, finished: true } });
      expect(r.contentKey).toBe(`campaign:${level.id}`);
    }
  });

  it("does not let a failed mission count as finished", () => {
    const level = LEVELS.find((l) => l.maxErrors)!;
    const plan = planText({ mode: "campaign", levelId: level.id }, ctx())!;
    expect(plan.maxErrors).toBe(level.maxErrors);
    const r = plan.toResult(outcome({ failed: "errors" }));
    expect(r.completed).toBe(false);
    expect(r.level?.run.finished).toBe(false);
  });

  it("plans a drill for every kind", () => {
    for (const d of DRILLS) {
      const plan = planText({ mode: "trainer", drill: d.id, words: 30 }, ctx())!;
      expect(plan.passage.text.length, d.id).toBeGreaterThan(40);
      expect(ascii(plan.passage.text), d.id).toBe(true);
      // a drill is about accuracy: mistakes have to be put right
      expect(plan.rules.errorMode).toBe("stop");
      expect(plan.resumable).toBe(true);
    }
  });

  it("gives Code Hacker a trace that leaves room for a careful beginner", () => {
    const spec: RoundSpec = { mode: "code", language: "python", difficulty: 2, snippets: 2, hack: true };
    const plan = planText(spec, ctx())!;
    expect(plan.skin).toBe("terminal");
    expect(plan.passage.code).toBe(true);
    expect(plan.passage.snippets).toHaveLength(2);
    const typed = plan.passage.text.replace(/\n +/g, "\n").length;
    // slower than 13 words a minute would still make it
    expect(plan.trace!.seconds).toBeGreaterThan(typed / 1.2);
    expect(plan.toResult(outcome({ stats: { ...outcome().stats, accuracy: 98.5 } })).hack).toEqual({ stealth: true });
    expect(plan.toResult(outcome({ stats: { ...outcome().stats, accuracy: 96 } })).hack).toEqual({ stealth: false });
    expect(plan.toResult(outcome({ failed: "trace" })).snippets).toEqual([]);
    expect(planText({ ...spec, hack: false }, ctx())!.trace).toBeUndefined();
  });

  it("plans every certification test without help on screen", () => {
    for (const c of CERTS) {
      const plan = planText({ mode: "cert", certId: c.id }, ctx())!;
      expect(plan.seconds).toBe(c.minutes * 60);
      expect(plan.guide).toBe("none");
      expect(ascii(plan.passage.text), c.id).toBe(true);
      expect(plan.toResult(outcome({ stats: { ...outcome().stats, wpm: c.wpm, accuracy: c.accuracy } })).cert).toMatchObject({ id: c.id, passed: true });
      expect(plan.toResult(outcome({ stats: { ...outcome().stats, wpm: c.wpm - 1, accuracy: 100 } })).cert?.passed).toBe(false);
    }
    expect(planText({ mode: "cert", certId: "nope" }, ctx())).toBeNull();
  });

  it("keeps Zen endless, and uses the player's own text when there is enough of it", () => {
    const plan = planText({ mode: "zen", text: "passages" }, ctx())!;
    expect(plan.endless).toBe(true);
    expect(plan.seconds).toBeNull();
    expect(plan.toResult(outcome({ completed: false })).completed).toBe(true);
    const c = ctx();
    c.state.settings.zenCustom = "  My own “curly” text — with a long dash… and more than twenty characters.  ";
    expect(planText({ mode: "zen", text: "custom" }, c)!.passage.text).toBe('My own "curly" text - with a long dash... and more than twenty characters.');
    c.state.settings.zenCustom = "too short";
    expect(planText({ mode: "zen", text: "custom" }, c)!.passage.text.length).toBeGreaterThan(40);
  });

  it("leaves the games with their own screen to them", () => {
    expect(planText({ mode: "race", trackId: "track:neon-coast", level: "easy", rivals: 2, ghost: false }, ctx())).toBeNull();
    expect(planText({ mode: "defender" }, ctx())).toBeNull();
    expect(planText({ mode: "adventure", storyId: "a-message-in-pencil", chapterId: "ch1" }, ctx())).toBeNull();
    expect(planText({ mode: "knowledge", category: "any", count: 3 }, ctx())).toBeNull();
  });
});

describe("the on-screen keyboard fades as the keys are learned", () => {
  const s = emptyState(1).settings;
  it("shows everything to a beginner and nothing to someone who knows the keys", () => {
    expect(guideFor(s, emptyState(1).keys)).toBe("full");
    expect(guideFor(s, keysAt(0.9, 420))).not.toBe("full");
    expect(guideFor(s, keysAt(0.995, 150))).toBe("none");
  });

  it("goes through the steps in order", () => {
    const order = ["full", "plain", "errors", "none"];
    const steps = [keysAt(0.6, 900), keysAt(0.9, 500), keysAt(0.96, 330), keysAt(0.995, 150)].map((k) => order.indexOf(guideFor(s, k)));
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    expect(steps[steps.length - 1]).toBe(3);
  });

  it("follows the setting, and the first lessons always show it", () => {
    expect(guideFor({ ...s, guide: "off" }, emptyState(1).keys, true)).toBe("none");
    expect(guideFor({ ...s, guide: "always" }, keysAt(0.995, 150))).toBe("full");
    expect(guideFor({ ...s, guide: "errors" }, emptyState(1).keys)).toBe("errors");
    expect(guideFor(s, keysAt(0.995, 150), true)).toBe("full");
  });
});

describe("text someone brings along", () => {
  it("is made typeable on a plain keyboard", () => {
    expect(typeable("‘single’ and “double”")).toBe("'single' and \"double\"");
    expect(typeable("a – b — c")).toBe("a - b - c");
    expect(typeable("line one\n\n  line two\ttabbed")).toBe("line one line two tabbed");
    expect(typeable("café ☕ naïve")).toBe("cafe naive");
  });
});
