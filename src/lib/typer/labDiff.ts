/**
 * Typing Lab: compare what the Auto Typer typed into an editor with what it was given,
 * line by line, and say in plain words what is different (indentation, an extra bracket,
 * a missing line). Pure, so it can be tested without an editor.
 */

export type DiffKind = "same" | "changed" | "missing" | "extra";

export interface DiffLine {
  kind: DiffKind;
  /** 1-based line number in the expected text (null for an extra line). */
  line: number | null;
  expected: string | null;
  got: string | null;
  /** What is different, for a person to read: "4 extra spaces at the start", "extra `}` at the end". */
  note: string;
}

export interface LabResult {
  /** Exactly the same, every character. */
  pass: boolean;
  /** The same apart from spaces at line ends (which some editors trim by themselves). */
  passIgnoringLineEnds: boolean;
  lines: DiffLine[];
  /** One line for the result badge. */
  summary: string;
}

const split = (t: string) => t.replace(/\r\n?/g, "\n").split("\n");
const lead = (s: string) => s.match(/^[ \t]*/)?.[0] ?? "";
const width = (ws: string) => Array.from(ws).reduce((n, c) => n + (c === "\t" ? 4 : 1), 0);
const show = (s: string) => (s.length > 24 ? `${s.slice(0, 23)}…` : s).replace(/\t/g, "⇥");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What differs between one expected line and the line that was typed instead. */
export function describeChange(expected: string, got: string): string {
  const a = lead(expected);
  const b = lead(got);
  if (expected.trim() === got.trim() && a !== b) {
    const d = width(b) - width(a);
    if (d === 0) return "tabs and spaces swapped at the start";
    return d > 0 ? `${plural(d, "extra space")} at the start` : `${plural(-d, "space")} missing at the start`;
  }
  if (expected.trimEnd() === got.trimEnd()) return "spaces at the end of the line differ";
  if (got.startsWith(expected)) return `extra \`${show(got.slice(expected.length))}\` at the end`;
  if (expected.startsWith(got)) return `\`${show(expected.slice(got.length))}\` missing at the end`;
  // the first place they part
  let i = 0;
  while (i < expected.length && i < got.length && expected[i] === got[i]) i++;
  return `differs from character ${i + 1}: expected \`${show(expected.slice(i, i + 12))}\`, got \`${show(got.slice(i, i + 12))}\``;
}

/** Line-by-line comparison (longest common subsequence), with changed lines paired up. */
export function compareTyped(expectedText: string, gotText: string): LabResult {
  const want = split(expectedText);
  const have = split(gotText);
  // drop one empty last line that an editor adds or removes on its own
  if (want.length > 1 && want[want.length - 1] === "" && have[have.length - 1] !== "") want.pop();
  if (have.length > 1 && have[have.length - 1] === "" && want[want.length - 1] !== "") have.pop();

  const n = want.length;
  const m = have.length;
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = want[i] === have[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);

  const raw: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && want[i] === have[j]) {
      raw.push({ kind: "same", line: i + 1, expected: want[i], got: have[j], note: "" });
      i++;
      j++;
    } else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) {
      raw.push({ kind: "extra", line: null, expected: null, got: have[j], note: "" });
      j++;
    } else {
      raw.push({ kind: "missing", line: i + 1, expected: want[i], got: null, note: "" });
      i++;
    }
  }

  // pair each run of missing lines with the extra lines next to it: those are changed lines
  const lines: DiffLine[] = [];
  for (let k = 0; k < raw.length; ) {
    if (raw[k].kind === "same") {
      lines.push(raw[k++]);
      continue;
    }
    const missing: DiffLine[] = [];
    const extra: DiffLine[] = [];
    while (k < raw.length && raw[k].kind !== "same") (raw[k].kind === "missing" ? missing : extra).push(raw[k++]);
    const pairs = Math.min(missing.length, extra.length);
    for (let p = 0; p < pairs; p++) {
      const e = missing[p].expected ?? "";
      const g = extra[p].got ?? "";
      lines.push({ kind: "changed", line: missing[p].line, expected: e, got: g, note: describeChange(e, g) });
    }
    for (const x of missing.slice(pairs)) lines.push({ ...x, note: "line missing" });
    for (const x of extra.slice(pairs)) lines.push({ ...x, note: x.got?.trim() ? `extra line \`${show(x.got.trim())}\`` : "extra empty line" });
  }

  const differ = lines.filter((l) => l.kind !== "same");
  const pass = differ.length === 0;
  const passIgnoringLineEnds = pass || (differ.every((l) => l.kind === "changed" && l.expected?.trimEnd() === l.got?.trimEnd()));
  const summary = pass ? "Matches exactly" : passIgnoringLineEnds ? "Matches, apart from spaces at line ends" : `${plural(differ.length, "line")} ${differ.length === 1 ? "differs" : "differ"}`;
  return { pass, passIgnoringLineEnds, lines, summary };
}
