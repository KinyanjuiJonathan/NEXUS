import { describe, expect, it } from "vitest";
import { DEFAULT_TYPER } from "./engine";
import { COUNTDOWN_PRESETS, MISTAKE_PRESETS, RECENT_MAX, RECENT_MAX_CHARS, SPEED_PRESETS, addRecent, clampWpm, parseRecent, presetFor, previewOf, ringOffset, secondsLeft, shortClock, withOption } from "./quick";

describe("overlay typer presets", () => {
  it("finds the preset a value belongs to, or none when set by hand", () => {
    expect(presetFor(SPEED_PRESETS, 60)?.label).toBe("Natural");
    expect(presetFor(SPEED_PRESETS, 61)).toBeNull();
    expect(presetFor(MISTAKE_PRESETS, DEFAULT_TYPER.mistakes)?.label).toBe("Human");
    expect(presetFor(COUNTDOWN_PRESETS, DEFAULT_TYPER.countdown)?.label).toBe("3s");
  });

  it("the default settings match a preset in every row", () => {
    expect(presetFor(SPEED_PRESETS, DEFAULT_TYPER.wpm)).not.toBeNull();
    expect(presetFor(MISTAKE_PRESETS, DEFAULT_TYPER.mistakes)).not.toBeNull();
    expect(presetFor(COUNTDOWN_PRESETS, DEFAULT_TYPER.countdown)).not.toBeNull();
  });

  it("keeps the speed within the Auto Typer screen's bounds", () => {
    expect(clampWpm(1)).toBe(5);
    expect(clampWpm(999)).toBe(250);
    expect(clampWpm(72.4)).toBe(72);
    expect(clampWpm(NaN)).toBe(60);
  });

  it("changes one option and keeps the rest", () => {
    const o = withOption(DEFAULT_TYPER, "wpm", 90);
    expect(o.wpm).toBe(90);
    expect({ ...o, wpm: DEFAULT_TYPER.wpm }).toEqual(DEFAULT_TYPER);
  });
});

describe("recent texts", () => {
  it("puts the newest first and drops an earlier copy of the same text", () => {
    let l = addRecent([], "first", 1);
    l = addRecent(l, "second", 2);
    l = addRecent(l, "  first ", 3);
    expect(l.map((r) => r.text)).toEqual(["  first ", "second"]);
    expect(l[0].at).toBe(3);
  });

  it("ignores blank and very long texts", () => {
    expect(addRecent([], "   \n ", 1)).toEqual([]);
    expect(addRecent([], "x".repeat(RECENT_MAX_CHARS + 1), 1)).toEqual([]);
  });

  it("keeps at most a handful", () => {
    let l: ReturnType<typeof addRecent> = [];
    for (let i = 0; i < 20; i++) l = addRecent(l, `text ${i}`, i);
    expect(l).toHaveLength(RECENT_MAX);
    expect(l[0].text).toBe("text 19");
  });

  it("reads stored lists defensively", () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent("not json")).toEqual([]);
    expect(parseRecent('{"a":1}')).toEqual([]);
    expect(parseRecent(JSON.stringify([{ text: "ok", at: 5 }, { text: 3, at: 1 }, null, { text: " ", at: 2 }, { text: "no time" }]))).toEqual([{ text: "ok", at: 5 }]);
  });

  it("previews the first line with words, without formatting markers", () => {
    expect(previewOf("\n\n**Dear** team,\nsecond line")).toBe("Dear team,");
    expect(previewOf("a ".repeat(60), 20)).toHaveLength(20);
    expect(previewOf("a ".repeat(60), 20).endsWith("…")).toBe(true);
  });
});

describe("time left while typing", () => {
  it("scales the planned length by what is left", () => {
    expect(secondsLeft(100, 0)).toBe(100);
    expect(secondsLeft(100, 0.25)).toBe(75);
    expect(secondsLeft(100, 1)).toBe(0);
    expect(secondsLeft(100, 2)).toBe(0);
    expect(secondsLeft(0, 0.5)).toBe(0);
    expect(secondsLeft(NaN, 0.5)).toBe(0);
  });

  it("formats short and long runs", () => {
    expect(shortClock(0)).toBe("0:00");
    expect(shortClock(42)).toBe("0:42");
    expect(shortClock(725)).toBe("12:05");
    expect(shortClock(3730)).toBe("1:02:10");
  });

  it("fills the progress ring", () => {
    expect(ringOffset(0, 100)).toBe(100);
    expect(ringOffset(0.5, 100)).toBe(50);
    expect(ringOffset(1, 100)).toBe(0);
    expect(ringOffset(-1, 100)).toBe(100);
  });
});
