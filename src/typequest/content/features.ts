import type { SentenceFeature } from "./types";

/** What typing this sentence exercises, read off its text. */
export function featuresOf(text: string): SentenceFeature[] {
  const f: SentenceFeature[] = [];
  if (text.includes(",")) f.push("comma");
  if (text.includes("?")) f.push("question");
  if (text.includes("!")) f.push("exclaim");
  if (text.includes("'")) f.push("apostrophe");
  if (text.includes('"')) f.push("quotes");
  if (text.includes(":")) f.push("colon");
  if (text.includes(";")) f.push("semicolon");
  if (/ - |\w-\w/.test(text)) f.push("dash");
  if (/\d/.test(text)) f.push("numbers");
  if (text.includes("(")) f.push("parens");
  // capitals beyond the one that starts the sentence, ignoring the pronoun "I"
  if (/[A-Z]/.test(text.slice(1).replace(/\bI\b/g, "").replace(/([.?!] +)[A-Z]/g, "$1"))) f.push("caps");
  return f.length ? f : ["plain"];
}

/** 1 = short and simple … 3 = long or with several kinds of punctuation. */
export function levelOf(text: string): 1 | 2 | 3 {
  const kinds = featuresOf(text).filter((x) => x !== "plain").length;
  const score = text.length / 45 + kinds * 0.9;
  return score < 2 ? 1 : score < 3.6 ? 2 : 3;
}
