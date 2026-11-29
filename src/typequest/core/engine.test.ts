import { describe, expect, it } from "vitest";
import { Mark, TargetEngine, TextEngine, type KeyOutcome } from "./engine";
import { Collector, accuracyOf, consistencyOf, wpmOf } from "./stats";

/** Type `keys` one after another, `gap` ms apart, starting at `t0`. Returns the outcomes and the time of the last key. */
function type(e: TextEngine, keys: string | string[], t0 = 0, gap = 200): { out: KeyOutcome[]; t: number } {
  const list = typeof keys === "string" ? Array.from(keys) : keys;
  const out: KeyOutcome[] = [];
  let t = t0;
  list.forEach((k, i) => {
    t = t0 + i * gap;
    out.push(e.press(k, t));
  });
  return { out, t };
}

describe("speed and accuracy", () => {
  it("uses the five-characters-per-word convention", () => {
    expect(wpmOf(250, 60_000)).toBe(50); // 250 characters in a minute
    expect(wpmOf(100, 30_000)).toBe(40);
    expect(wpmOf(100, 0)).toBe(0);
  });

  it("counts a corrected mistake as a mistake", () => {
    expect(accuracyOf(100, 5)).toBe(95);
    expect(accuracyOf(0, 0)).toBe(100);
    const e = new TextEngine("cat", { errorMode: "fix", backspace: "any" });
    type(e, ["c", "x", "Backspace", "a", "t"]);
    const s = e.collector.finish(1000);
    expect(e.done).toBe(true);
    expect(e.standingErrors).toBe(0);
    expect(s.keystrokes).toBe(4); // c x a t: Backspace is not a keystroke
    expect(s.errors).toBe(1);
    expect(s.accuracy).toBe(75);
    expect(s.chars).toBe(3);
    expect(s.backspaces).toBe(1);
  });

  it("measures typing time from the first key and leaves pauses out", () => {
    const e = new TextEngine("abcdefghij");
    e.press("a", 10_000);
    e.press("b", 10_500);
    e.collector.pause(11_000);
    expect(e.collector.elapsed(60_000)).toBe(1000);
    e.collector.resume(60_000);
    e.press("c", 60_500);
    expect(e.collector.elapsed(60_500)).toBe(1500);
  });

  it("does not let a long gap count as typing time in untimed play", () => {
    const c = new Collector({ gapCapMs: 5000 });
    const e = new TextEngine("ab cd", {}, c);
    e.press("a", 0);
    e.press("b", 1000);
    e.press(" ", 61_000); // a minute away from the keyboard
    expect(c.elapsed(61_000)).toBe(6000);
    // while still away, the clock stops at the cap
    expect(new Collector({ gapCapMs: 5000 }).elapsed(999)).toBe(0);
  });

  it("gives the round's figures", () => {
    const e = new TextEngine("the cat sat on the mat");
    const { t } = type(e, "the cat sat on the mat", 0, 240); // 22 chars
    const s = e.collector.finish(t, 12_000); // told it lasted 12 s
    expect(s.chars).toBe(22);
    expect(s.wpm).toBe(22); // 22 chars / 5 = 4.4 words in 0.2 min
    expect(s.accuracy).toBe(100);
    expect(s.words).toBe(6);
    expect(s.cleanWords).toBe(6);
    expect(s.maxCombo).toBe(22);
    expect(s.consistency).toBeGreaterThan(99); // perfectly even
    expect(s.timeline.length).toBeGreaterThan(0);
  });

  it("rates an even rhythm above an uneven one", () => {
    const even = Array.from({ length: 40 }, () => 200);
    const uneven = Array.from({ length: 40 }, (_, i) => (i % 2 ? 80 : 520));
    expect(consistencyOf(even)).toBe(100);
    expect(consistencyOf(uneven)).toBeLessThan(65);
    expect(consistencyOf([200, 210])).toBe(0); // too little to judge
  });
});

describe("typing a text", () => {
  it("stop mode: a wrong key does not move the cursor, and the place is remembered", () => {
    const e = new TextEngine("ab");
    expect(e.press("x", 0)).toMatchObject({ kind: "wrong", advanced: false, expected: "a", typed: "x" });
    expect(e.pos).toBe(0);
    expect(e.press("x", 100)).toMatchObject({ kind: "wrong" });
    expect(e.press("a", 200)).toMatchObject({ kind: "correct", firstTry: false });
    expect(e.marks[0]).toBe(Mark.Fixed);
    expect(e.press("b", 300)).toMatchObject({ kind: "correct", firstTry: true, done: true });
    expect(e.marks[1]).toBe(Mark.Correct);
    const s = e.collector.finish(300);
    expect(s.errors).toBe(2);
    expect(s.keystrokes).toBe(4);
    expect(s.keys.a).toMatchObject({ h: 0, m: 2 }); // never right first time
    expect(s.keys.b).toMatchObject({ h: 1, m: 0 });
    expect(s.confusions["a>x"]).toBe(2);
    expect(e.press("Backspace", 400)).toEqual({ kind: "none" }); // nothing to erase in stop mode
  });

  it("flow mode: mistakes stay and Backspace does nothing", () => {
    const e = new TextEngine("abc", { errorMode: "flow" });
    type(e, ["a", "x", "Backspace", "c"]);
    expect(e.done).toBe(true);
    expect([...e.marks]).toEqual([Mark.Correct, Mark.Wrong, Mark.Correct]);
    expect(e.standingErrors).toBe(1);
    expect(e.collector.finish(1000).chars).toBe(2);
  });

  it("fix mode: Backspace inside the word, and back into a word only while it has a mistake", () => {
    const e = new TextEngine("go on up", { errorMode: "fix", backspace: "word" });
    type(e, "go ");
    expect(e.press("Backspace", 1000)).toEqual({ kind: "none" }); // "go" is right: it is closed
    type(e, "ox ", 1100); // "ox" for "on"
    expect(e.pos).toBe(6);
    expect(e.press("Backspace", 2000)).toEqual({ kind: "back", pos: 5 }); // the space
    expect(e.press("Backspace", 2100)).toEqual({ kind: "back", pos: 4 }); // the wrong x
    type(e, "n up", 2200);
    expect(e.done).toBe(true);
    expect(e.standingErrors).toBe(0);
    const s = e.collector.finish(4000);
    expect(s.words).toBe(3);
    expect(s.cleanWords).toBe(2); // "on" was corrected, so it is not a clean word
    expect(s.missed).toEqual(["on"]);
    expect(s.chars).toBe(8);
  });

  it("fix mode with free Backspace can go back over correct words; with none it cannot go back at all", () => {
    const any = new TextEngine("a b", { errorMode: "fix", backspace: "any" });
    type(any, "a b".slice(0, 2));
    expect(any.press("Backspace", 900)).toEqual({ kind: "back", pos: 1 });
    expect(any.press("Backspace", 950)).toEqual({ kind: "back", pos: 0 });
    expect(any.press("Backspace", 990)).toEqual({ kind: "none" });
    expect(any.collector.chars).toBe(0);
    const off = new TextEngine("ab", { errorMode: "fix", backspace: "off" });
    type(off, "x");
    expect(off.press("Backspace", 500)).toEqual({ kind: "none" });
  });

  it("reports each finished word and whether it was clean", () => {
    const e = new TextEngine("hi yo");
    const { out } = type(e, ["h", "i", " ", "y", "x", "o"]);
    expect(out[2]).toMatchObject({ kind: "correct", word: { text: "hi", clean: true } });
    expect(out[5]).toMatchObject({ kind: "correct", done: true, word: { text: "yo", clean: false } });
  });

  it("keeps a combo of first-try keys and breaks it on a mistake", () => {
    const e = new TextEngine("abcdef");
    type(e, ["a", "b", "c", "x", "d", "e", "f"]);
    const s = e.collector.finish(2000);
    expect(s.maxCombo).toBe(3);
    expect(e.collector.combo).toBe(2); // e f: the corrected d does not count
    expect(s.longestClean).toBe(3);
  });

  it("ignores keys that type nothing", () => {
    const e = new TextEngine("a");
    for (const k of ["Shift", "ArrowLeft", "F5", "Control", "Dead", "Escape", "CapsLock", "Tab"]) expect(e.press(k, 0)).toEqual({ kind: "none" });
    expect(e.collector.keystrokes).toBe(0);
    expect(e.collector.started).toBe(false);
  });

  it("tracks capitals under their letter and Shift on its own", () => {
    const e = new TextEngine("Go, 2 go!");
    type(e, ["g", "G", "o", ",", " ", "2", " ", "g", "o", "1", "!"]);
    const s = e.collector.finish(3000);
    expect(s.keys.g).toMatchObject({ h: 1, m: 1 }); // G fumbled once, g typed right
    expect(s.caps).toEqual({ h: 0, m: 1 });
    expect(s.punct).toEqual({ h: 1, m: 1 }); // the comma right, the ! fumbled
    expect(s.digits).toEqual({ h: 1, m: 0 });
    expect(s.confusions["g>g"]).toBeUndefined(); // same key: a Shift slip, not a confusion of letters
  });

  it("measures how long each key and letter pair takes", () => {
    const e = new TextEngine("that");
    e.press("t", 0);
    e.press("h", 150);
    e.press("a", 450);
    e.press("t", 5450); // a pause: says nothing about the key
    const s = e.collector.finish(5450);
    expect(s.keys.h).toMatchObject({ ms: 150, n: 1 });
    expect(s.keys.a).toMatchObject({ ms: 300, n: 1 });
    expect(s.keys.t).toMatchObject({ h: 2, n: 0 });
    expect(s.pairs.th).toEqual({ n: 1, ms: 150, m: 0 });
    expect(s.pairs.at).toBeUndefined();
  });

  it("can grow while it is being typed", () => {
    const e = new TextEngine("ab ");
    type(e, "ab ");
    expect(e.done).toBe(true);
    e.append("cd");
    expect(e.done).toBe(false);
    type(e, "cd", 1000);
    expect(e.done).toBe(true);
    expect(e.collector.words).toBe(2);
  });

  it("can be saved part-way and carried on", () => {
    const e = new TextEngine("one two", { errorMode: "stop" });
    type(e, ["o", "n", "x", "e", " "]);
    e.collector.pause(2000);
    const copy = TextEngine.restore(JSON.parse(JSON.stringify(e.snapshot())));
    expect(copy.pos).toBe(4);
    expect(copy.collector.errors).toBe(1);
    expect(copy.collector.paused).toBe(true);
    type(copy, "two", 900_000);
    expect(copy.done).toBe(true);
    const s = copy.collector.finish(900_400);
    expect(s.words).toBe(2);
    expect(s.cleanWords).toBe(1);
    expect(s.durationMs).toBe(2000 + 400); // up to the pause, then the rest: the long break in between is not typing time
  });
});

describe("carrying on later", () => {
  it("a round saved with its clock stopped continues in a new session, whatever the clock says there", () => {
    const e = new TextEngine("one two three", { errorMode: "stop" });
    type(e, "one two", 50_000, 250); // keys at 50.0 s … 51.5 s of this session's clock
    const saved = JSON.parse(JSON.stringify(e.snapshot(52_000))); // left half a second later
    // a new session: its clock starts again near zero
    const again = TextEngine.restore(saved);
    expect(again.pos).toBe(7);
    expect(again.collector.paused).toBe(true);
    expect(again.collector.elapsed(123)).toBe(2000);
    type(again, " three", 900, 200); // 0.9 s … 1.9 s
    expect(again.done).toBe(true);
    const s = again.collector.finish(1900);
    expect(s.durationMs).toBe(2000 + 1000);
    expect(s.chars).toBe(13);
    expect(s.words).toBe(3);
    // the first key after carrying on is not timed against the last one before
    expect(s.keys[" "].n).toBe(1);
  });

  it("freezing before the first key changes nothing", () => {
    const e = new TextEngine("ab");
    expect(TextEngine.restore(e.snapshot(5000)).collector.started).toBe(false);
  });
});

describe("typing code", () => {
  const code = "if x:\n    y = 1\n\nz()";

  it("fills indentation in automatically, as an editor does", () => {
    const e = new TextEngine(code, { indent: "auto" });
    type(e, ["i", "f", " ", "x", ":", "Enter"]);
    expect(e.expected).toBe("y"); // four spaces stepped over
    expect([...e.marks.slice(6, 10)]).toEqual([Mark.Auto, Mark.Auto, Mark.Auto, Mark.Auto]);
    type(e, ["y", " ", "=", " ", "1", "Enter", "Enter", "z", "(", ")"], 2000);
    expect(e.done).toBe(true);
    const s = e.collector.finish(5000);
    expect(s.chars).toBe(code.length - 4); // the indentation was not typed
    expect(s.accuracy).toBe(100);
    expect(s.symbols.h).toBe(1); // =
    expect(s.punct.h).toBe(3); // : ( )
  });

  it("or takes one Tab per level of indentation", () => {
    const e = new TextEngine(code, { indent: "tab", tabSize: 4 });
    type(e, ["i", "f", " ", "x", ":", "Enter"]);
    expect(e.expected).toBe(" ");
    expect(e.press("Tab", 2000)).toMatchObject({ kind: "correct", ch: "\t" });
    expect(e.expected).toBe("y");
    expect(e.collector.keystrokes).toBe(7); // one key for the whole level
    expect(e.collector.chars).toBe(10);
    expect(e.press("Tab", 2100)).toEqual({ kind: "none" }); // not at the start of a line
  });

  it("starts after the indentation when the first line is indented", () => {
    const e = new TextEngine("  a", { indent: "auto" });
    expect(e.pos).toBe(2);
    expect(new TextEngine("  a", { indent: "tab" }).pos).toBe(0);
  });

  it("gives indentation back when the line break before it is erased", () => {
    const e = new TextEngine("a\n  b", { errorMode: "fix", backspace: "any", indent: "auto" });
    type(e, ["a", "Enter"]);
    expect(e.pos).toBe(4);
    expect(e.press("Backspace", 900)).toEqual({ kind: "back", pos: 1 });
    expect([...e.marks]).toEqual([Mark.Correct, Mark.Pending, Mark.Pending, Mark.Pending, Mark.Pending]);
    type(e, ["Enter", "b"], 1000);
    expect(e.done).toBe(true);
  });
});

describe("several words on screen", () => {
  it("locks on with the first letter and finishes the word", () => {
    const e = new TargetEngine();
    e.add(1, "cat");
    e.add(2, "dog");
    expect(e.press("d", 0)).toMatchObject({ kind: "hit", id: 2, typed: 1, fresh: true, done: false });
    expect(e.locked).toBe(2);
    expect(e.press("c", 100)).toMatchObject({ kind: "miss", id: 2, expected: "o" }); // locked: c does not switch
    expect(e.press("o", 200)).toMatchObject({ kind: "hit", id: 2, typed: 2 });
    expect(e.press("g", 300)).toMatchObject({ kind: "hit", id: 2, done: true });
    expect(e.locked).toBeNull();
    expect(e.size).toBe(1);
    const s = e.collector.finish(300);
    expect(s.words).toBe(1);
    expect(s.cleanWords).toBe(0);
    expect(s.errors).toBe(1);
    expect(s.chars).toBe(3);
  });

  it("lets the game choose between words with the same first letter", () => {
    const e = new TargetEngine();
    e.add(1, "sun");
    e.add(2, "sea");
    const out = e.press("s", 0, (c) => c.find((t) => t.id === 2)!);
    expect(out).toMatchObject({ kind: "hit", id: 2 });
  });

  it("counts a key that starts no word as a mistake, and lets go with Backspace", () => {
    const e = new TargetEngine();
    e.add(1, "moon");
    expect(e.press("z", 0)).toEqual({ kind: "miss", id: null, expected: null });
    e.press("m", 100);
    expect(e.press("Backspace", 200)).toEqual({ kind: "released", id: 1 });
    expect(e.get(1)!.typed).toBe(0);
    expect(e.collector.errors).toBe(1);
    expect(e.initials().has("m")).toBe(true);
  });

  it("drops the lock when its word disappears", () => {
    const e = new TargetEngine();
    e.add(1, "star");
    e.press("s", 0);
    e.remove(1);
    expect(e.locked).toBeNull();
  });
});
