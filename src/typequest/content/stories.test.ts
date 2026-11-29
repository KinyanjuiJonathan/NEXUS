import { describe, expect, it } from "vitest";
import { STORIES } from "./stories";
import { STORY_GENRES, type StoryBeat, type StoryChapter } from "./types";
import { Report, duplicates, proseProblems } from "./validate";

/** Every way through a chapter, as lists of beats. Throws on a loop or a missing beat. */
function paths(ch: StoryChapter): StoryBeat[][] {
  const byId = new Map(ch.beats.map((b) => [b.id, b]));
  const out: StoryBeat[][] = [];
  const walk = (id: string, trail: StoryBeat[]) => {
    const beat = byId.get(id);
    if (!beat) throw new Error(`beat “${id}” does not exist`);
    if (trail.includes(beat)) throw new Error(`loop through beat “${id}”`);
    const next = [...trail, beat];
    if (beat.choices?.length) for (const c of beat.choices) walk(c.next, next);
    else if (beat.next) walk(beat.next, next);
    else out.push(next);
    if (out.length > 500) throw new Error("too many paths");
  };
  walk(ch.start, []);
  return out;
}

const typedLength = (path: StoryBeat[]) => path.reduce((n, b) => n + b.text.length, 0);

describe("adventure pack", () => {
  it("has a story for every genre, each with several chapters", () => {
    const r = new Report();
    r.check("pack", STORIES.length >= 5, `only ${STORIES.length} stories (need 5)`);
    for (const g of STORY_GENRES) r.check(g, STORIES.some((s) => s.genre === g), "no story in this genre");
    r.add("ids", duplicates(STORIES.map((s) => s.id)).map((id) => `duplicate story id ${id}`));
    for (const s of STORIES) {
      r.check(s.id, s.chapters.length >= 4, `only ${s.chapters.length} chapters (need 4)`);
      r.check(s.id, [1, 2, 3].includes(s.difficulty), "difficulty must be 1, 2 or 3");
      r.add(`${s.id} title`, proseProblems(s.title, 4, 40));
      r.add(`${s.id} tagline`, proseProblems(s.tagline, 20, 110));
      r.add(`${s.id} chapter ids`, duplicates(s.chapters.map((c) => c.id)).map((id) => `duplicate chapter id ${id}`));
      r.add(`${s.id} beat ids`, duplicates(s.chapters.flatMap((c) => c.beats.map((b) => b.id))).map((id) => `duplicate beat id ${id}`));
    }
    expect(r.problems, r.text()).toEqual([]);
  });

  it("every chapter can be played from start to end along every path", () => {
    const r = new Report();
    for (const s of STORIES) {
      for (const ch of s.chapters) {
        const where = `${s.id}/${ch.id}`;
        r.add(`${where} title`, proseProblems(ch.title, 3, 44));
        r.add(`${where} summary`, proseProblems(ch.summary, 20, 130));
        let all: StoryBeat[][] = [];
        try {
          all = paths(ch);
        } catch (e) {
          r.check(where, false, String(e instanceof Error ? e.message : e));
          continue;
        }
        const reached = new Set(all.flat().map((b) => b.id));
        for (const b of ch.beats) r.check(`${where}/${b.id}`, reached.has(b.id), "beat cannot be reached");
        r.check(where, ch.beats.some((b) => b.choices?.length), "chapter has no decision");
        for (const p of all) {
          r.check(where, p.length >= 6 && p.length <= 12, `a path has ${p.length} beats (need 6 to 12)`);
          const n = typedLength(p);
          r.check(where, n >= 550 && n <= 1700, `a path has ${n} typed characters (need 550 to 1700)`);
        }
        for (const b of ch.beats) {
          const at = `${where}/${b.id}`;
          r.add(`${at} text`, proseProblems(b.text, 50, 200));
          if (b.narration != null) r.add(`${at} narration`, proseProblems(b.narration, 10, 220));
          r.check(at, !(b.choices?.length && b.next), "a beat has either choices or next, not both");
          if (b.choices) {
            r.check(at, b.choices.length >= 2 && b.choices.length <= 3, "a decision needs 2 or 3 choices");
            const firsts = b.choices.map((c) => c.text[0]?.toLowerCase());
            r.check(at, new Set(firsts).size === firsts.length, "choices must start with different letters");
            for (const c of b.choices) {
              r.add(`${at} choice “${c.label}”`, proseProblems(c.text, 10, 44));
              r.add(`${at} choice label`, proseProblems(c.label, 3, 40));
              r.check(at, /^[a-z]/i.test(c.text), "a choice must start with a letter");
            }
          }
        }
      }
    }
    expect(r.problems, r.text()).toEqual([]);
  });
});
