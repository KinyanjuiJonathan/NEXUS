/** Ready-made texts for the Typing Lab: code in three languages, and the kinds of text that are not code. */

export type LabLanguage = "javascript" | "python" | "html" | "plaintext";

export interface LabSample {
  id: string;
  name: string;
  /** "code" samples should switch code editor mode on (Auto); the others should not. */
  kind: "code" | "text";
  language: LabLanguage;
  text: string;
}

export const LAB_SAMPLES: LabSample[] = [
  {
    id: "js",
    name: "JavaScript function",
    kind: "code",
    language: "javascript",
    text: [
      "function total(items) {",
      "    let sum = 0;",
      "    for (const item of items) {",
      "        if (item.price > 0) {",
      "            sum += item.price * (item.qty ?? 1);",
      "        }",
      "    }",
      "    return { sum, count: items.length };",
      "}",
    ].join("\n"),
  },
  {
    id: "py",
    name: "Python function",
    kind: "code",
    language: "python",
    text: [
      "def greet(names):",
      "    for name in names:",
      "        if name:",
      '            print(f"Hello, {name}!")',
      "        else:",
      "            print('nobody')",
      "    return len(names)",
    ].join("\n"),
  },
  {
    id: "html",
    name: "HTML list",
    kind: "code",
    language: "html",
    text: ["<ul>", "  <li>One</li>", "  <li>Two</li>", "</ul>"].join("\n"),
  },
  {
    id: "form",
    name: "Address form",
    kind: "text",
    language: "plaintext",
    text: ["Full name", "", "Jonathan Kinyanjui", "", "Country or region", "United States", "", "Address line 1", "This field is incomplete."].join("\n"),
  },
  {
    id: "chat",
    name: "Chat message",
    kind: "text",
    language: "plaintext",
    text: ["Hi team,", "", "The report is ready for review. I have attached the figures from finance.", "", "Thanks,", "Jonathan"].join("\n"),
  },
];
