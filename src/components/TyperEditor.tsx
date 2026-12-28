import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Bold, Eraser, Heading, Italic, List, Redo2, RemoveFormatting, Undo2 } from "lucide-react";
import { htmlToMarkup, markupToHtml, prepareText } from "@/lib/typer/engine";
import { linesOf, toggleBullets } from "@/lib/typer/bullets";
import { Button, cx } from "@/components/ui";

export interface TyperEditorHandle {
  /** Bullet the selected lines, or take their bullets away. */
  bullets(): void;
}

const isBulletKey = (e: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean; code: string }) => e.ctrlKey && e.shiftKey && !e.altKey && e.code === "Digit8";

/**
 * The editing pad. It works like a word processor: select with the mouse or
 * Shift+arrows, type over a selection, Backspace and Delete, Ctrl+B / Ctrl+I,
 * Ctrl+Z / Ctrl+Y, and formatting shown as formatting (no ** markers). What is
 * stored and typed is still the marked-up text, converted both ways here.
 * "Type exactly as written" uses a plain text box instead.
 */
export function TyperEditor({ value, onChange, literal, disabled, follow, compact, onBlur, handle }: {
  value: string;
  onChange: (v: string) => void;
  literal: boolean;
  disabled: boolean;
  /** Keep the end of the text in view while it is being filled in. */
  follow?: boolean;
  /** The small pad of the overlay: Bold, Italic and Clear only, and a shorter minimum height. */
  compact?: boolean;
  onBlur?: () => void;
  handle?: Ref<TyperEditorHandle>;
}) {
  const pad = useRef<HTMLDivElement>(null);
  const plainPad = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!follow) return;
    for (const el of [pad.current, plainPad.current]) if (el) el.scrollTop = el.scrollHeight;
  }, [value, follow]);
  /** The markup this pad last produced: an outside change (Clear, loading) is anything else. */
  const emitted = useRef<string | null>(null);
  const [fmt, setFmt] = useState({ bold: false, italic: false, heading: false });

  useEffect(() => {
    const el = pad.current;
    if (!el || literal || value === emitted.current) return;
    el.innerHTML = value ? markupToHtml(value) : "";
    emitted.current = value;
  }, [value, literal]);

  const emit = () => {
    const el = pad.current;
    if (!el) return;
    // an emptied pad can keep a stray <br> or empty block
    const text = el.textContent ? htmlToMarkup(el.innerHTML, { exact: true }) : "";
    if (!el.textContent && el.innerHTML) el.innerHTML = "";
    emitted.current = text;
    onChange(text);
  };
  const refresh = () => {
    const el = pad.current;
    const sel = document.getSelection();
    if (!el || !sel?.anchorNode || !el.contains(sel.anchorNode)) return;
    let block = "";
    try {
      block = String(document.queryCommandValue("formatBlock")).toLowerCase();
    } catch {
      /* not supported: the button just does not light up */
    }
    setFmt({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"), heading: /^h[1-6]$/.test(block) });
  };
  useEffect(() => {
    document.addEventListener("selectionchange", refresh);
    return () => document.removeEventListener("selectionchange", refresh);
  }, []);

  const cmd = (name: string, arg?: string) => {
    pad.current?.focus();
    document.execCommand(name, false, arg);
    emit();
    refresh();
  };

  const bulletPlain = () => {
    const el = plainPad.current;
    if (!el) return;
    const [from, to] = linesOf(value, el.selectionStart, el.selectionEnd);
    const next = toggleBullets(value, from, to, true);
    if (next === value) return;
    el.focus();
    el.select();
    // through the browser's own editing, so Ctrl+Z takes it back in one step
    if (!document.execCommand("insertText", false, next)) onChange(next);
    const at = (n: number) => next.split("\n").slice(0, n).join("\n").length + (n ? 1 : 0);
    const end = at(to) + next.split("\n")[to].length;
    el.setSelectionRange(from === to ? end : at(from), end);
  };
  const bulletRich = () => {
    const el = pad.current;
    if (!el) return;
    // Mark both ends of the selection in a copy of the pad, and see on which lines the marks come out.
    const copy = el.cloneNode(true) as HTMLElement;
    const sel = document.getSelection();
    const range = sel?.rangeCount ? sel.getRangeAt(0) : null;
    const inside = range && el.contains(range.startContainer) && el.contains(range.endContainer) ? range : null;
    const twin = (node: Node): Node => (node === el ? copy : twin(node.parentNode!).childNodes[Array.prototype.indexOf.call(node.parentNode!.childNodes, node)]);
    const [START, END] = ["\ue000", "\ue001"];
    if (inside) {
      const ends = [[twin(inside.endContainer), inside.endOffset, END], [twin(inside.startContainer), inside.startOffset, START]] as const;
      for (const [node, offset, mark] of ends) {
        const r = document.createRange();
        r.setStart(node, offset);
        r.insertNode(document.createTextNode(mark));
      }
    }
    const markup = (html: HTMLElement) => (html.textContent ? htmlToMarkup(html.innerHTML, { exact: true }) : "");
    const now = markup(el);
    const marked = markup(copy).split("\n");
    const all = now.split("\n").length - 1;
    const line = (mark: string) => marked.findIndex((l) => l.includes(mark));
    let from = inside ? Math.min(Math.max(0, line(START)), all) : 0;
    let to = inside ? Math.min(Math.max(from, line(END)), all) : all;
    // a selection that ends right at the start of a line does not cover that line
    if (to > from && marked[to]?.replace(/^(?:#{1,6} |\*{1,3})/, "").startsWith(END)) to -= 1;
    from = Math.min(from, to);
    const next = toggleBullets(now, from, to);
    if (next === now) return;
    el.focus();
    document.execCommand("selectAll");
    document.execCommand("insertHTML", false, markupToHtml(next));
    if (markup(el) !== next || el.children.length !== all + 1) el.innerHTML = markupToHtml(next);
    emitted.current = next;
    onChange(next);
    // keep the same lines selected, so a second press takes the bullets away
    const r = document.createRange();
    r.selectNodeContents(el.children[to]);
    if (from === to) r.collapse(false);
    else r.setStart(el.children[from], 0);
    sel?.removeAllRanges();
    sel?.addRange(r);
    refresh();
  };
  const bullets = () => {
    if (!disabled) (literal ? bulletPlain : bulletRich)();
  };
  useImperativeHandle(handle, () => ({ bullets }));
  const BulletButton = (
    <Button size="sm" variant="ghost" icon={<List size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={bullets} title="Put a bullet before each selected line; press again to remove them (Ctrl+Shift+8)">Bullets</Button>
  );

  if (literal) {
    return (
      <div className={cx("flex flex-col min-h-0 flex-1", compact ? "gap-1" : "gap-2")}>
        {!compact && (
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-muted">Typed exactly as written, symbols included.</span>
            <span className="ml-auto">{BulletButton}</span>
            <Button size="sm" variant="ghost" icon={<Eraser size={14} />} disabled={disabled || !value} onClick={() => onChange("")}>Clear</Button>
          </div>
        )}
        <textarea
          ref={plainPad}
          value={value}
          disabled={disabled}
          spellCheck={false}
          aria-label="Text to type"
          placeholder="Type or paste the text to be typed for you."
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (!isBulletKey(e)) return;
            e.preventDefault();
            bullets();
          }}
          onBlur={onBlur}
          className={cx("typer-pad flex-1 rounded-xl", compact ? "typer-pad-compact min-h-[72px] text-[12px]" : "min-h-[240px] text-[13px]", " bg-hover border border-line focus:border-accent focus:ring-2 focus:ring-[var(--glow)] transition resize-none font-mono", disabled && "opacity-70")}
        />
      </div>
    );
  }

  const tool = (on: boolean) => cx(on && "!text-accent !bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]");
  const placeholder = compact
    ? "Type or paste the text to be typed for you. Ctrl+B and Ctrl+I format it."
    : "Type or paste the text to be typed for you.\n\nSelect text and press Ctrl+B or Ctrl+I, or use the buttons above. Formatting pasted from Word, Google Docs or a web page is kept. It is typed as real formatting, never as symbols.";
  return (
    <div className={cx("flex flex-col min-h-0 flex-1", compact ? "gap-1" : "gap-2")}>
      {!compact && (
      <div className="flex flex-wrap items-center gap-1" role="toolbar" aria-label="Formatting">
        <Button size="sm" variant="ghost" icon={<Bold size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("bold")} title="Bold (Ctrl+B)" aria-pressed={fmt.bold} className={tool(fmt.bold)}>Bold</Button>
        <Button size="sm" variant="ghost" icon={<Italic size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("italic")} title="Italic (Ctrl+I)" aria-pressed={fmt.italic} className={tool(fmt.italic)}>Italic</Button>
        <Button size="sm" variant="ghost" icon={<Heading size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("formatBlock", fmt.heading ? "div" : "h3")} title="Heading (typed bold)" aria-pressed={fmt.heading} className={tool(fmt.heading)}>Heading</Button>
        {BulletButton}
        <Button size="sm" variant="ghost" icon={<RemoveFormatting size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => { cmd("removeFormat"); if (fmt.heading) cmd("formatBlock", "div"); }} title="Remove formatting from the selection">Plain</Button>
        <span className="w-px h-5 bg-line mx-1" />
        <Button size="sm" variant="ghost" icon={<Undo2 size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("undo")} title="Undo (Ctrl+Z)" aria-label="Undo" />
        <Button size="sm" variant="ghost" icon={<Redo2 size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("redo")} title="Redo (Ctrl+Y)" aria-label="Redo" />
        <Button size="sm" variant="ghost" disabled={disabled || !value} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("selectAll")} title="Select everything (Ctrl+A)">Select all</Button>
        <Button size="sm" variant="ghost" className="ml-auto" icon={<Eraser size={14} />} disabled={disabled || !value} onClick={() => onChange("")} title="Clear the text" aria-label="Clear" />
      </div>
      )}
      <div
        ref={pad}
        role="textbox"
        aria-multiline="true"
        aria-label="Text to type"
        contentEditable={!disabled}
        suppressContentEditableWarning
        spellCheck={false}
        data-placeholder={placeholder}
        onBlur={onBlur}
        className={cx("typer-pad typer-rich flex-1 rounded-xl", compact ? "typer-pad-compact min-h-[72px] text-[12px]" : "min-h-[240px]", " bg-hover border border-line focus:border-accent focus:ring-2 focus:ring-[var(--glow)] transition", disabled && "opacity-70")}
        onInput={emit}
        onKeyDown={(e) => {
          if (isBulletKey(e)) {
            e.preventDefault();
            bullets();
          }
          if (e.key === "Tab" && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            document.execCommand("insertText", false, "\t");
          }
        }}
        onPaste={(e) => {
          // Keep only bold, italic and headings from what is pasted; fonts, colours and sizes are dropped.
          e.preventDefault();
          const html = e.clipboardData.getData("text/html");
          const plain = e.clipboardData.getData("text/plain");
          const marked = html ? htmlToMarkup(html) : "";
          if (marked && marked !== prepareText(marked, "strip").text) document.execCommand("insertHTML", false, markupToHtml(marked));
          else document.execCommand("insertText", false, plain || prepareText(marked, "strip").text);
        }}
        onDrop={(e) => e.preventDefault()}
      />
    </div>
  );
}

