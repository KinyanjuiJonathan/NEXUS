import { describe, expect, it } from "vitest";
import { compareTyped, describeChange } from "./labDiff";
import { LAB_SAMPLES } from "./labSamples";
import { looksLikeCode } from "./engine";

describe("Typing Lab comparison", () => {
  it("passes identical text, and an editor's extra or missing last empty line", () => {
    expect(compareTyped("a\n  b", "a\n  b")).toMatchObject({ pass: true, summary: "Matches exactly" });
    expect(compareTyped("a\nb", "a\nb\n").pass).toBe(true);
    expect(compareTyped("a\nb\n", "a\nb").pass).toBe(true);
    expect(compareTyped("a\r\nb", "a\nb").pass).toBe(true);
  });

  it("names doubled indentation and an extra bracket", () => {
    const want = "if (x) {\n    y();\n}";
    const got = "if (x) {\n        y();\n}\n}";
    const r = compareTyped(want, got);
    expect(r.pass).toBe(false);
    const notes = r.lines.filter((l) => l.kind !== "same").map((l) => l.note);
    expect(notes).toContain("4 extra spaces at the start");
    expect(notes).toContain("extra line `}`");
    expect(r.summary).toBe("2 lines differ");
  });

  it("describes changes within a line", () => {
    expect(describeChange("  a", "a")).toBe("2 spaces missing at the start");
    expect(describeChange("foo()", "foo())")).toBe("extra `)` at the end");
    expect(describeChange("foo();", "foo(")).toBe("`);` missing at the end");
    expect(describeChange("x = 1", "x = 2")).toBe("differs from character 5: expected `1`, got `2`");
    expect(describeChange("\tx", "    x")).toBe("tabs and spaces swapped at the start");
  });

  it("tells spaces at line ends apart from real differences", () => {
    const r = compareTyped("a\nb", "a  \nb");
    expect(r.pass).toBe(false);
    expect(r.passIgnoringLineEnds).toBe(true);
    expect(r.summary).toBe("Matches, apart from spaces at line ends");
  });

  it("reports missing and extra lines", () => {
    const r = compareTyped("one\ntwo\nthree", "one\nthree");
    expect(r.lines.find((l) => l.kind === "missing")).toMatchObject({ line: 2, note: "line missing" });
    expect(compareTyped("one", "one\n\n").lines.some((l) => l.note === "extra empty line")).toBe(true);
  });
});

describe("Typing Lab samples", () => {
  it("has unique ids, and code samples that the Auto Typer recognises as code", () => {
    expect(new Set(LAB_SAMPLES.map((s) => s.id)).size).toBe(LAB_SAMPLES.length);
    for (const s of LAB_SAMPLES) expect(looksLikeCode(s.text)).toBe(s.kind === "code");
  });
});
