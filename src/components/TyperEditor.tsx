import { useEffect, useRef, useState } from "react";
import { Bold, Eraser, Heading, Italic, Redo2, RemoveFormatting, Undo2 } from "lucide-react";
import { htmlToMarkup, markupToHtml, prepareText } from "@/lib/typer/engine";
import { Button, cx } from "@/components/ui";

/**
 * The editing pad. It works like a word processor: select with the mouse or
 * Shift+arrows, type over a selection, Backspace and Delete, Ctrl+B / Ctrl+I,
 * Ctrl+Z / Ctrl+Y, and formatting shown as formatting (no ** markers). What is
 * stored and typed is still the marked-up text, converted both ways here.
 * "Type exactly as written" uses a plain text box instead.
 */
export function TyperEditor({ value, onChange, literal, disabled, follow, compact, onBlur }: {
  value: string;
  onChange: (v: string) => void;
  literal: boolean;
  disabled: boolean;
  /** Keep the end of the text in view while it is being filled in. */
  follow?: boolean;
  /** The small pad of the overlay: Bold, Italic and Clear only, and a shorter minimum height. */
  compact?: boolean;
  onBlur?: () => void;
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

  if (literal) {
    return (
      <div className={cx("flex flex-col min-h-0 flex-1", compact ? "gap-1" : "gap-2")}>
        {!compact && (
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-muted">Typed exactly as written, symbols included.</span>
            <Button size="sm" variant="ghost" className="ml-auto" icon={<Eraser size={14} />} disabled={disabled || !value} onClick={() => onChange("")}>Clear</Button>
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
        <Button size="sm" variant="ghost" icon={<RemoveFormatting size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => { cmd("removeFormat"); if (fmt.heading) cmd("formatBlock", "div"); }} title="Remove formatting from the selection">Plain</Button>
        <span className="w-px h-5 bg-line mx-1" />
        <Button size="sm" variant="ghost" icon={<Undo2 size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("undo")} title="Undo (Ctrl+Z)" aria-label="Undo" />
        <Button size="sm" variant="ghost" icon={<Redo2 size={14} />} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("redo")} title="Redo (Ctrl+Y)" aria-label="Redo" />
        <Button size="sm" variant="ghost" disabled={disabled || !value} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("selectAll")} title="Select everything (Ctrl+A)">Select all</Button>
        <Button size="sm" variant="ghost" className="ml-auto" icon={<Eraser size={14} />} disabled={disabled || !value} onClick={() => onChange("")}>Clear</Button>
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

