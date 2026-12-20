import { describe, expect, it } from "vitest";
import { DEFAULT_TYPER, SHIFT_MAP, buildPlan, looksLikeCode, seeded, type TyperOptions } from "./engine";

const UNSHIFT: Record<string, string> = Object.fromEntries(Object.entries(SHIFT_MAP).map(([sym, key]) => [key, sym]));
const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'" };
const CLOSERS = new Set([")", "]", "}", '"', "'"]);

interface EditorKind {
  /** Indent new lines and close brackets and quotes, as VS Code, LeetCode or CodePen do. */
  smart: boolean;
  /** Home on an indented line stops at the indentation first (VS Code); otherwise it goes to the start. */
  smartHome: boolean;
}

/**
 * A model text box. Plain, it inserts exactly what is typed. Smart, it behaves like a code
 * editor: Enter copies the line's indentation (one level more after an opening bracket or a
 * colon, and a bracket pair opened on Enter is split over three lines), opening brackets and
 * quotes are closed, a typed closer steps over the one the editor put there, Backspace inside
 * an empty pair removes both, and the selection is replaced by what is typed.
 */
function play(events: { down: boolean; key: string }[], kind: EditorKind) {
  let text = "";
  let cur = 0;
  let anchor: number | null = null;
  let shift = false;
  const lineStart = (p: number) => text.lastIndexOf("\n", p - 1) + 1;
  const lineEnd = (p: number) => {
    const i = text.indexOf("\n", p);
    return i < 0 ? text.length : i;
  };
  const sel = () => (anchor === null || anchor === cur ? null : ([Math.min(anchor, cur), Math.max(anchor, cur)] as const));
  const removeSel = () => {
    const s = sel();
    if (s) {
      text = text.slice(0, s[0]) + text.slice(s[1]);
      cur = s[0];
    }
    anchor = null;
    return !!s;
  };
  const insert = (s: string, caretAt = s.length) => {
    text = text.slice(0, cur) + s + text.slice(cur);
    cur += caretAt;
  };
  const select = (to: number) => {
    if (anchor === null) anchor = cur;
    cur = to;
  };

  for (const e of events) {
    if (e.key === "<shift>") {
      shift = e.down;
      continue;
    }
    if (!e.down) continue;
    expect(e.key).not.toBe("<mod>");
    if (e.key === "<home>" || e.key === "<end>") {
      expect(shift).toBe(true); // only ever used to select
      if (e.key === "<end>") select(lineEnd(cur));
      else {
        const start = lineStart(cur);
        const indentEnd = start + (text.slice(start, lineEnd(cur)).match(/^[ \t]*/)?.[0].length ?? 0);
        const blank = indentEnd === lineEnd(cur);
        select(kind.smartHome && !blank && cur !== indentEnd ? indentEnd : start);
      }
      continue;
    }
    if (e.key === "<left>" || e.key === "<right>") {
      anchor = null;
      cur += e.key === "<left>" ? -1 : 1;
      expect(cur).toBeGreaterThanOrEqual(0);
      expect(cur).toBeLessThanOrEqual(text.length);
      continue;
    }
    if (e.key === "<backspace>") {
      if (removeSel()) continue;
      expect(cur).toBeGreaterThan(0);
      const before = text[cur - 1];
      const both = kind.smart && PAIRS[before] && text[cur] === PAIRS[before];
      text = text.slice(0, cur - 1) + text.slice(cur + (both ? 1 : 0));
      cur -= 1;
      continue;
    }
    if (e.key === "<delete>") {
      if (!removeSel()) text = text.slice(0, cur) + text.slice(cur + 1);
      continue;
    }
    if (e.key === "<enter>") {
      removeSel();
      if (!kind.smart) {
        insert("\n");
        continue;
      }
      const start = lineStart(cur);
      const indent = text.slice(start, cur).match(/^[ \t]*/)?.[0] ?? "";
      const before = text[cur - 1];
      const deeper = before === "{" || before === "[" || before === "(" || before === ":";
      const inner = indent + (deeper ? "    " : "");
      if (deeper && before !== ":" && text[cur] === PAIRS[before]) insert(`\n${inner}\n${indent}`, inner.length + 1);
      else insert(`\n${inner}`);
      continue;
    }
    let c = e.key === "<tab>" ? "\t" : e.key;
    if (shift && c.length === 1) c = UNSHIFT[c] ?? c.toUpperCase();
    const replaced = removeSel();
    if (kind.smart && !replaced && CLOSERS.has(c) && text[cur] === c) {
      cur += 1; // step over the closer the editor put there
      continue;
    }
    if (kind.smart && !replaced && PAIRS[c]) {
      const next = text[cur];
      const prev = text[cur - 1] ?? " ";
      const quote = c === '"' || c === "'";
      const nextOk = next === undefined || /\s/.test(next) || CLOSERS.has(next);
      if (nextOk && !(quote && /\w/.test(prev))) {
        insert(c + PAIRS[c], 1);
        continue;
      }
    }
    insert(c);
  }
  expect(shift).toBe(false);
  return text;
}

const PLAIN: EditorKind = { smart: false, smartHome: false };
const VSCODE: EditorKind = { smart: true, smartHome: true };
const SIMPLE_CODE: EditorKind = { smart: true, smartHome: false };

const JS = [
  "function total(items) {",
  "    let sum = 0;",
  "    for (const item of items) {",
  '        if (item.price > 0) sum += item.price * (item.qty ?? 1);',
  "    }",
  "    return { sum, count: items.length };",
  "}",
  "",
  'console.log(total([{ price: 2, qty: 3 }, { price: "x" }]));',
].join("\n");

const PY = [
  "def greet(names):",
  "    for name in names:",
  "        if name:",
  "            print(f\"Hello, {name}!\")",
  "        else:",
  "            print('nobody')",
  "    return len(names)",
].join("\n");

const HTML = ["<ul>", "  <li>One</li>", "  <li>Two</li>", "</ul>"].join("\n");

const opts = (o: Partial<TyperOptions> = {}): TyperOptions => ({ ...DEFAULT_TYPER, format: "literal", mistakes: 0, ...o });

describe("code editor mode", () => {
  it("recognises code, and leaves prose, forms and addresses alone", () => {
    expect(looksLikeCode(JS)).toBe(true);
    expect(looksLikeCode(PY)).toBe(true);
    expect(looksLikeCode(HTML)).toBe(true);
    expect(looksLikeCode("Full name\n\nJonathan Kinyanjui\n\nCountry or region\nUnited States\n\nAddress line 1\nThis field is incomplete.")).toBe(false);
    expect(looksLikeCode("Hi team,\n\nThe report is ready. Thanks,\nJonathan")).toBe(false);
    expect(looksLikeCode("x = 1;")).toBe(false); // one line: nothing to indent
  });

  it("shows the problem it solves: without it, a code editor doubles the indentation and brackets", () => {
    const plan = buildPlan(JS, opts({ code: "off" }), seeded(3));
    expect(plan.codeSafe).toBe(false);
    expect(play(plan.events, PLAIN)).toBe(JS);
    expect(play(plan.events, VSCODE)).not.toBe(JS);
  });

  for (const [name, src] of [["JavaScript", JS], ["Python", PY], ["HTML", HTML]] as const) {
    it(`types ${name} exactly, with or without the editor's auto-indent and auto-closing`, () => {
      for (const seed of [1, 2, 3, 4]) {
        const plan = buildPlan(src, opts(), seeded(seed));
        expect(plan.codeSafe).toBe(true);
        expect(play(plan.events, PLAIN)).toBe(src);
        expect(play(plan.events, VSCODE)).toBe(src);
        expect(play(plan.events, SIMPLE_CODE)).toBe(src);
      }
    });
  }

  it("stays exact with typos and their fixes, and with chat lines on", () => {
    for (const seed of [5, 6, 7]) {
      const plan = buildPlan(JS, opts({ mistakes: 6, newline: "shift" }), seeded(seed));
      expect(play(plan.events, PLAIN)).toBe(JS);
      expect(play(plan.events, VSCODE)).toBe(JS);
    }
  });

  it("can be forced on or off", () => {
    expect(buildPlan("Dear Sam,\nThanks.", opts({ code: "on" }), seeded(1)).codeSafe).toBe(true);
    expect(buildPlan(JS, opts({ code: "off" }), seeded(1)).codeSafe).toBe(false);
    const plan = buildPlan("Dear Sam,\nSee you soon.", opts({ code: "on" }), seeded(2));
    expect(play(plan.events, PLAIN)).toBe("Dear Sam,\nSee you soon.");
  });

  it("adds no extra keys to text that is not code", () => {
    const plan = buildPlan("Line one\nLine two", opts(), seeded(1));
    expect(plan.codeSafe).toBe(false);
    expect(plan.events.some((e) => e.key === "<home>" || e.key === "<end>")).toBe(false);
  });
});
