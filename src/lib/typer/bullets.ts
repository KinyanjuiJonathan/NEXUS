/** Bullets for the Auto Typer's text box. A real "•" is typed, which every app shows. 1.1.64. */
export const BULLET = "• ";

// what a line can already start with: "•" and its relatives, "-" or "*" followed by a space
const MARKED = /^(\s*(?:#{1,6} )?(?:\*{1,3}(?=[•◦▪●‣]))?)(?:[•◦▪●‣-]|\\\*) +/; // in the formatted text a typed * is stored as \*
const PLAIN = /^(\s*)(?:[•◦▪●‣*-]) +/;

/**
 * Put a bullet before each of the lines `from`..`to`, or take the bullets away when they all have
 * one. Blank lines between them stay blank; "- " and "* " at the start become "•".
 */
export function toggleBullets(text: string, from: number, to: number, plain = false): string {
  const lines = text.split("\n");
  const re = plain ? PLAIN : MARKED;
  const last = Math.min(to, lines.length - 1);
  const one = from >= last;
  const mine = lines.map((l, i) => i >= from && i <= last && (one || l.trim() !== ""));
  const on = lines.every((l, i) => !mine[i] || (re.test(l) && /^\W*•/.test(l)));
  return lines
    .map((l, i) => {
      if (!mine[i]) return l;
      const bare = l.replace(re, "$1");
      if (on) return bare;
      const lead = (plain ? /^\s*/ : /^\s*(?:#{1,6} )?/).exec(bare)![0];
      return lead + BULLET + bare.slice(lead.length);
    })
    .join("\n");
}

/** Which lines a selection covers. One that ends right at the start of a line does not cover that line. */
export function linesOf(text: string, start: number, end: number): [number, number] {
  const line = (n: number) => text.slice(0, n).split("\n").length - 1;
  const from = line(start);
  const to = line(end > start && text[end - 1] === "\n" ? end - 1 : end);
  return [from, Math.max(from, to)];
}
