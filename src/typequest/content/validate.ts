/**
 * Checks shared by every content pack: each returns a list of problems (empty
 * when the text is fine), so a test can show all of them at once.
 */

/** Characters outside printable ASCII (and, when allowed, outside line breaks). */
export function untypeable(text: string, multiline = false): string[] {
  const bad = new Set<string>();
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x20 && c <= 0x7e) continue;
    if (multiline && ch === "\n") continue;
    bad.add(c === 0x09 ? "TAB" : c === 0x0a ? "NEWLINE" : `${ch} (U+${c.toString(16).toUpperCase().padStart(4, "0")})`);
  }
  return [...bad];
}

/** Problems with a single line of prose the player types. */
export function proseProblems(text: string, min: number, max: number): string[] {
  const out: string[] = [];
  const bad = untypeable(text);
  if (bad.length) out.push(`untypeable characters: ${bad.join(", ")}`);
  if (text !== text.trim()) out.push("leading or trailing space");
  if (/ {2,}/.test(text)) out.push("double space");
  if (text.length < min) out.push(`too short (${text.length} < ${min})`);
  if (text.length > max) out.push(`too long (${text.length} > ${max})`);
  return out;
}

/** Problems with a block of code the player types. */
export function codeProblems(code: string, min: number, max: number, maxLines = 26, maxWidth = 92): string[] {
  const out: string[] = [];
  const bad = untypeable(code, true);
  if (bad.length) out.push(`untypeable characters: ${bad.join(", ")}`);
  if (code.startsWith("\n") || code.endsWith("\n")) out.push("starts or ends with a blank line");
  const lines = code.split("\n");
  if (lines.length > maxLines) out.push(`too many lines (${lines.length} > ${maxLines})`);
  lines.forEach((line, i) => {
    if (line !== line.trimEnd()) out.push(`line ${i + 1}: trailing space`);
    if (line.length > maxWidth) out.push(`line ${i + 1}: too wide (${line.length} > ${maxWidth})`);
    if (/\S {2,}\S/.test(line) && !/["'`].* {2,}.*["'`]/.test(line)) out.push(`line ${i + 1}: run of spaces inside the line`);
  });
  if (lines.some((l, i) => l === "" && lines[i + 1] === "")) out.push("two blank lines in a row");
  const typed = code.replace(/\n +/g, "\n").length;
  if (typed < min) out.push(`too short (${typed} < ${min})`);
  if (typed > max) out.push(`too long (${typed} > ${max})`);
  return out;
}

/** Ids that appear more than once. */
export function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}

/** Collects problems under a label, for one assertion per pack. */
export class Report {
  readonly problems: string[] = [];
  add(where: string, problems: string[]): void {
    for (const p of problems) this.problems.push(`${where}: ${p}`);
  }
  check(where: string, ok: boolean, problem: string): void {
    if (!ok) this.problems.push(`${where}: ${problem}`);
  }
  /** At most `limit` problems, as text for the failure message. */
  text(limit = 40): string {
    const shown = this.problems.slice(0, limit).join("\n");
    return this.problems.length > limit ? `${shown}\n… and ${this.problems.length - limit} more` : shown;
  }
}
