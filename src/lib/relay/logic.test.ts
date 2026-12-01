import { describe, expect, it } from "vitest";
import { DEFAULT_RELAY, blocker, buildPrompt, isAnswer, newLines, readConfig, tidy, withoutEcho } from "./logic";

describe("relay: new messages in a chat that scrolls", () => {
  it("takes everything on the first reading", () => {
    expect(newLines([], ["Hi", "Are you there?"])).toEqual(["Hi", "Are you there?"]);
  });
  it("takes only what came after the last reading", () => {
    expect(newLines(["Hi", "Are you there?"], ["Hi", "Are you there?", "I need the invoice"])).toEqual(["I need the invoice"]);
  });
  it("follows the chat as it scrolls up", () => {
    expect(newLines(["a", "b", "c"], ["b", "c", "d", "e"])).toEqual(["d", "e"]);
  });
  it("finds nothing new when nothing changed", () => {
    expect(newLines(["a", "b"], ["a", "b"])).toEqual([]);
  });
  it("is not fooled by a repeated line", () => {
    expect(newLines(["ok", "see you", "ok"], ["see you", "ok", "when?"])).toEqual(["when?"]);
  });
  it("keeps unseen lines when the old bottom line is gone", () => {
    expect(newLines(["a", "b"], ["a", "x", "y"])).toEqual(["x", "y"]);
  });
  it("ignores spacing and capitals when matching", () => {
    expect(newLines(["Hello  there"], ["hello there", "new"])).toEqual(["new"]);
  });
});

describe("relay: tidying and echoes", () => {
  it("drops times and day labels", () => {
    expect(tidy(["Today", "Can you send it? 10:42 AM", "10:43", "Thanks ✓✓"])).toEqual(["Can you send it?", "Thanks ✓✓"]);
  });
  it("drops the reply that was just sent", () => {
    expect(withoutEcho(["Sure, I will send it", "today.", "Great"], "Sure, I will send it today.")).toEqual(["Great"]);
  });
  it("keeps everything when nothing was sent", () => {
    expect(withoutEcho(["a line"], "")).toEqual(["a line"]);
  });
});

describe("relay: what is sent", () => {
  it("puts the instruction before the message", () => {
    expect(buildPrompt("Reply politely:", " hello ")).toBe("Reply politely:\n\nhello");
    expect(buildPrompt("  ", "hello")).toBe("hello");
  });
  it("tells an answer from the question that was pasted", () => {
    expect(isAnswer("Reply politely:\n\nhello", "Reply politely:\n\nhello")).toBe(false);
    expect(isAnswer("", "x")).toBe(false);
    expect(isAnswer("Hello! How can I help?", "hello")).toBe(true);
  });
});

describe("relay: saved settings", () => {
  it("survives damaged values", () => {
    expect(readConfig(null)).toEqual(DEFAULT_RELAY);
    expect(readConfig({ region: { x: 1, y: 2, w: 0, h: 9 }, ask: { x: "a" }, enterAsk: "yes" })).toEqual(DEFAULT_RELAY);
  });
  it("keeps good values", () => {
    const c = readConfig({ region: { x: 1, y: 2, w: 300, h: 200 }, ask: { x: 10.4, y: 20 }, reply: { x: 5, y: 6 }, prefix: "p", watch: false, enterReply: true });
    expect(c).toEqual({ region: { x: 1, y: 2, w: 300, h: 200 }, ask: { x: 10, y: 20 }, reply: { x: 5, y: 6 }, prefix: "p", watch: false, enterAsk: false, enterReply: true });
  });
  it("says what a step still needs", () => {
    expect(blocker("capture", DEFAULT_RELAY)).toMatch(/message area/);
    expect(blocker("send", DEFAULT_RELAY)).toMatch(/answering/);
    expect(blocker("answer", { ...DEFAULT_RELAY, reply: { x: 1, y: 1 } })).toBeNull();
  });
});
