import { describe, expect, it } from "vitest";
import ts from "typescript";
import { SNIPPETS } from "./code";
import { CODE_LANGUAGES, type CodeLanguage } from "./types";
import { Report, codeProblems, duplicates, proseProblems } from "./validate";

const PREFIX: Record<CodeLanguage, string> = { python: "py", javascript: "js", typescript: "ts", htmlcss: "web", sql: "sql", powershell: "ps", json: "json", terminal: "sh" };
/** Typed characters (indentation not counted) allowed at each difficulty. */
const LENGTH: Record<1 | 2 | 3 | 4, [number, number]> = { 1: [20, 90], 2: [70, 180], 3: [150, 330], 4: [280, 560] };

function syntaxErrors(code: string, lang: "javascript" | "typescript"): string[] {
  const out = ts.transpileModule(code, {
    reportDiagnostics: true,
    fileName: lang === "typescript" ? "snippet.ts" : "snippet.js",
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, allowJs: true },
  });
  return (out.diagnostics ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
}

describe("programming pack", () => {
  it("has enough snippets for every language, at every difficulty", () => {
    const r = new Report();
    for (const lang of CODE_LANGUAGES) {
      const own = SNIPPETS.filter((s) => s.language === lang);
      r.check(lang, own.length >= 14, `only ${own.length} snippets (need 14)`);
      for (const d of [1, 2, 3, 4] as const) r.check(lang, own.filter((s) => s.difficulty === d).length >= 3, `fewer than 3 snippets of difficulty ${d}`);
    }
    expect(r.problems, r.text()).toEqual([]);
  });

  it("every snippet can be typed and is laid out consistently", () => {
    const r = new Report();
    r.add("ids", duplicates(SNIPPETS.map((s) => s.id)).map((id) => `duplicate id ${id}`));
    r.add("code", duplicates(SNIPPETS.map((s) => s.code)).map((c) => `duplicate code “${c.slice(0, 30)}…”`));
    for (const s of SNIPPETS) {
      r.check(s.id, CODE_LANGUAGES.includes(s.language), `unknown language ${s.language}`);
      r.check(s.id, new RegExp(`^${PREFIX[s.language]}-\\d{2}$`).test(s.id), `id should look like ${PREFIX[s.language]}-01`);
      r.check(s.id, [1, 2, 3, 4].includes(s.difficulty), "difficulty must be 1 to 4");
      const [min, max] = LENGTH[s.difficulty] ?? [0, 0];
      r.add(`${s.id} code`, codeProblems(s.code, min, max));
      r.add(`${s.id} title`, proseProblems(s.title, 3, 44));
      r.add(`${s.id} concept`, proseProblems(s.concept, 15, 130));
      const unit = s.language === "python" ? 4 : 2;
      s.code.split("\n").forEach((line, i) => {
        const indent = line.length - line.trimStart().length;
        r.check(s.id, indent % unit === 0, `line ${i + 1}: indentation of ${indent} is not a multiple of ${unit}`);
      });
    }
    expect(r.problems, r.text()).toEqual([]);
  });

  it("JSON parses, and JavaScript and TypeScript have no syntax errors", () => {
    const r = new Report();
    for (const s of SNIPPETS) {
      if (s.language === "json") {
        try {
          JSON.parse(s.code);
        } catch (e) {
          r.check(s.id, false, `not valid JSON: ${String(e)}`);
        }
      } else if (s.language === "javascript" || s.language === "typescript") {
        r.add(s.id, syntaxErrors(s.code, s.language));
      }
    }
    expect(r.problems, r.text()).toEqual([]);
  });
});
