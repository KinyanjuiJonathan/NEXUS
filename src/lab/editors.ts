import type { LabLanguage } from "@/lib/typer/labSamples";

/**
 * The editors of the Typing Lab. Each one is set up the way the sites that use it set it up,
 * so the Auto Typer meets the same auto-indenting, bracket closing and suggestions it meets there.
 */

export type EditorId = "monaco" | "codemirror" | "plain";

export interface LabEditor {
  setValue(text: string): void;
  getValue(): string;
  focus(): void;
  setLanguage(language: LabLanguage): void;
  dispose(): void;
  /** The editor object itself, for checks in development. */
  raw?: unknown;
}

export const EDITORS: { id: EditorId; name: string; like: string }[] = [
  { id: "monaco", name: "VS Code editor", like: "Monaco: vscode.dev, LeetCode, StackBlitz" },
  { id: "codemirror", name: "CodeMirror", like: "Replit, Jupyter, CodePen-style editors" },
  { id: "plain", name: "Plain text box", like: "Chats, forms, email" },
];

/** Monaco, the editor of VS Code, with its defaults: auto-indent, closing brackets and quotes, suggestions accepted with Enter. */
export async function createMonaco(el: HTMLElement, language: LabLanguage): Promise<LabEditor> {
  const [monaco, { default: EditorWorker }] = await Promise.all([import("monaco-editor/editor/editor.api"), import("monaco-editor/editor/editor.worker?worker")]);
  await Promise.all([
    import("monaco-editor/languages/definitions/javascript/register"),
    import("monaco-editor/languages/definitions/python/register"),
    import("monaco-editor/languages/definitions/html/register"),
  ]);
  (self as unknown as { MonacoEnvironment: { getWorker: () => Worker } }).MonacoEnvironment = { getWorker: () => new EditorWorker() };
  const editor = monaco.editor.create(el, {
    value: "",
    language,
    theme: document.documentElement.classList.contains("light") ? "vs" : "vs-dark",
    automaticLayout: true,
    minimap: { enabled: false },
    fontSize: 13,
    lineNumbersMinChars: 3,
    scrollBeyondLastLine: false,
    detectIndentation: false,
    tabSize: 4,
    insertSpaces: true,
    // the defaults of VS Code, spelled out: these are what doubled the indentation and brackets
    autoIndent: "full",
    autoClosingBrackets: "languageDefined",
    autoClosingQuotes: "languageDefined",
    autoClosingOvertype: "auto",
    quickSuggestions: true,
    acceptSuggestionOnEnter: "on",
  });
  return {
    setValue: (t) => editor.setValue(t),
    getValue: () => editor.getModel()?.getValue(monaco.editor.EndOfLinePreference.LF) ?? "",
    focus: () => {
      editor.focus();
      const model = editor.getModel();
      if (model) editor.setPosition({ lineNumber: model.getLineCount(), column: model.getLineMaxColumn(model.getLineCount()) });
    },
    setLanguage: (l) => {
      const model = editor.getModel();
      if (model) monaco.editor.setModelLanguage(model, l);
    },
    dispose: () => editor.dispose(),
    raw: editor,
  };
}

/** CodeMirror 6 with its basic setup: indentation, closing brackets and tags, completion. */
export async function createCodeMirror(el: HTMLElement, language: LabLanguage): Promise<LabEditor> {
  const [{ EditorView, basicSetup }, { EditorState, Compartment }, js, py, html, { oneDark }] = await Promise.all([
    import("codemirror"),
    import("@codemirror/state"),
    import("@codemirror/lang-javascript"),
    import("@codemirror/lang-python"),
    import("@codemirror/lang-html"),
    import("@codemirror/theme-one-dark"),
  ]);
  const langOf = (l: LabLanguage) => (l === "javascript" ? js.javascript() : l === "python" ? py.python() : l === "html" ? html.html() : []);
  const lang = new Compartment();
  const dark = !document.documentElement.classList.contains("light");
  const view = new EditorView({
    parent: el,
    state: EditorState.create({
      doc: "",
      extensions: [basicSetup, lang.of(langOf(language)), dark ? oneDark : [], EditorView.theme({ "&": { height: "100%", fontSize: "13px" }, ".cm-scroller": { fontFamily: "ui-monospace, Consolas, monospace" } })],
    }),
  });
  return {
    setValue: (t) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: t } }),
    getValue: () => view.state.doc.toString(),
    focus: () => {
      view.focus();
      view.dispatch({ selection: { anchor: view.state.doc.length } });
    },
    setLanguage: (l) => view.dispatch({ effects: lang.reconfigure(langOf(l)) }),
    dispose: () => view.destroy(),
  };
}

/** A plain text box, as in a chat, a form or an email. */
export function createPlain(el: HTMLElement): LabEditor {
  const area = document.createElement("textarea");
  area.spellcheck = false;
  area.className = "lab-plain";
  area.setAttribute("aria-label", "Plain text box");
  el.appendChild(area);
  return {
    setValue: (t) => (area.value = t),
    getValue: () => area.value,
    focus: () => {
      area.focus();
      area.selectionStart = area.selectionEnd = area.value.length;
    },
    setLanguage: () => {},
    dispose: () => area.remove(),
  };
}
