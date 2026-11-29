import { describe, expect, it } from "vitest";
import { FACTS } from "./knowledge";
import { KNOWLEDGE_CATEGORIES, type KnowledgeCategory } from "./types";
import { Report, duplicates, proseProblems } from "./validate";

const PREFIX: Record<KnowledgeCategory, string> = { technology: "tech", science: "sci", history: "hist", finance: "fin", geography: "geo", business: "biz", general: "gen" };

describe("knowledge pack", () => {
  it("has enough facts in every category, at every difficulty", () => {
    const r = new Report();
    r.check("pack", FACTS.length >= 200, `only ${FACTS.length} facts (need 200)`);
    for (const c of KNOWLEDGE_CATEGORIES) {
      const own = FACTS.filter((f) => f.category === c);
      r.check(c, own.length >= 28, `only ${own.length} facts (need 28)`);
      for (const d of [1, 2, 3] as const) r.check(c, own.filter((f) => f.difficulty === d).length >= 6, `fewer than 6 facts of difficulty ${d}`);
    }
    expect(r.problems, r.text()).toEqual([]);
  });

  it("every fact can be typed and has its parts", () => {
    const r = new Report();
    r.add("ids", duplicates(FACTS.map((f) => f.id)).map((id) => `duplicate id ${id}`));
    r.add("texts", duplicates(FACTS.map((f) => f.text)).map((t) => `duplicate text “${t.slice(0, 40)}…”`));
    for (const f of FACTS) {
      r.check(f.id, KNOWLEDGE_CATEGORIES.includes(f.category), `unknown category ${f.category}`);
      r.check(f.id, new RegExp(`^${PREFIX[f.category]}-\\d{3}$`).test(f.id), `id should look like ${PREFIX[f.category]}-001`);
      r.add(`${f.id} text`, proseProblems(f.text, 90, 240));
      r.check(f.id, /^[A-Z0-9"]/.test(f.text), "text should start with a capital letter or a digit");
      r.check(f.id, /[.?!]"?$/.test(f.text), "text should end with a full stop, question mark or exclamation mark");
      r.add(`${f.id} title`, proseProblems(f.title, 5, 42));
      r.add(`${f.id} takeaway`, proseProblems(f.takeaway, 20, 120));
      r.check(f.id, [1, 2, 3].includes(f.difficulty), "difficulty must be 1, 2 or 3");
      r.add(`${f.id} recall question`, proseProblems(f.recall.q, 15, 110));
      r.check(f.id, f.recall.q.endsWith("?"), "the recall question should end with a question mark");
      r.add(`${f.id} recall answer`, proseProblems(f.recall.a, 1, 24));
      r.check(f.id, f.text.toLowerCase().includes(f.recall.a.toLowerCase()), `the recall answer “${f.recall.a}” does not appear in the text`);
      r.check(f.id, !f.recall.q.toLowerCase().includes(f.recall.a.toLowerCase()), "the recall question gives its answer away");
    }
    expect(r.problems, r.text()).toEqual([]);
  });
});
