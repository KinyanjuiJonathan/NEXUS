import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { firstSentence } from "@/components/ui";
import { DEFAULT_SETTINGS } from "@/store/store";
import { TOPICS, findTopics } from "./settingsTopics";

describe("the Settings menu", () => {
  it("lists every section of the page exactly once", () => {
    const page = readFileSync(new URL("../views/Settings.tsx", import.meta.url), "utf8");
    const sections = [...page.matchAll(/<Section id="([^"]+)"/g)].map((m) => m[1]);
    expect(TOPICS.map((t) => t.id).sort()).toEqual(sections.sort());
    for (const t of TOPICS) expect(t.now(DEFAULT_SETTINGS), t.id).toMatch(/^[^\n]{2,60}$/);
  });
  it("finds a topic by the words people use", () => {
    const find = (q: string) => findTopics(q).flatMap((g) => g.topics.map((t) => t.id));
    expect(find("click through")).toEqual(["overlay"]);
    expect(find("texas")).toEqual(["zones"]);
    expect(find("release")).toEqual(["about"]);
    expect(find("archive")).toEqual(["smart"]);
    expect(find("zzz")).toEqual([]);
  });
  it("cuts long explanations after the first sentence only", () => {
    expect(firstSentence("Short. Two sentences.").cut).toBe(false);
    const long = "NEXUS covers the whole of the screen it is on. Other screens keep theirs, and F11 switches it on and off whenever you like it.";
    expect(firstSentence(long)).toEqual({ short: "NEXUS covers the whole of the screen it is on.", cut: true });
  });
});
