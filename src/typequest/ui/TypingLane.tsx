import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { Mark, type TextEngine } from "../core/engine";
import { cx } from "./kit";

/**
 * The text being typed.
 *
 * Every key press must show at once, so this does not go through React: the
 * characters are laid out once, and each key press only touches the two or
 * three of them that changed and moves the caret. Typing stays instant
 * however long the text is.
 */

export interface LaneHandle {
  /** Show the engine's current state (after a key press, or after text was added). */
  sync(): void;
  /** Flash the character under the cursor: a wrong key was pressed. */
  miss(): void;
}

interface Props {
  engine: TextEngine;
  /** Code keeps its line breaks and shows more lines. */
  code?: boolean;
  /** Lines visible at once. */
  lines?: number;
  caret?: "line" | "block" | "underline";
  /** A glow on each correct character. */
  pop?: boolean;
  className?: string;
}

const CLASS: Record<number, string> = { [Mark.Pending]: "tq-ch", [Mark.Correct]: "tq-ch ok", [Mark.Fixed]: "tq-ch fx", [Mark.Wrong]: "tq-ch bad", [Mark.Auto]: "tq-ch auto" };

export const TypingLane = forwardRef<LaneHandle, Props>(function TypingLane({ engine, code = false, lines, caret = "line", pop = true, className }, ref) {
  const inner = useRef<HTMLDivElement>(null);
  const caretEl = useRef<HTMLSpanElement>(null);
  const spans = useRef<HTMLSpanElement[]>([]);
  const last = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rows = lines ?? (code ? 9 : 3);
  const lineHeight = code ? 1.7 : 1.75;
  /** The row the current line is kept on: one line of what was typed stays visible above it. */
  const anchor = code ? 2 : 1;

  const api = useRef<LaneHandle>({ sync: () => {}, miss: () => {} });

  useEffect(() => {
    const root = inner.current;
    const car = caretEl.current;
    if (!root || !car) return;
    for (const s of spans.current) s.remove();
    spans.current = [];
    last.current = 0;

    const build = () => {
      const frag = document.createDocumentFragment();
      for (let i = spans.current.length; i < engine.chars.length; i++) {
        const ch = engine.chars[i];
        const s = document.createElement("span");
        // a line break is shown as a mark, and breaks the line
        s.textContent = ch === "\n" ? "↵\n" : ch;
        frag.appendChild(s);
        spans.current.push(s);
      }
      root.appendChild(frag);
    };

    const paint = (i: number) => {
      const s = spans.current[i];
      if (!s) return;
      let c = CLASS[engine.marks[i]] ?? "tq-ch";
      if (engine.chars[i] === "\n") c += " nl";
      if (i === engine.pos) c += " cur";
      if (s.className !== c) s.className = c;
    };

    const place = () => {
      const at = spans.current[engine.pos];
      const prev = spans.current[engine.pos - 1];
      let x = 0;
      let y = 0;
      if (at) {
        x = at.offsetLeft;
        y = at.offsetTop;
      } else if (prev) {
        x = prev.offsetLeft + prev.offsetWidth;
        y = prev.offsetTop;
      }
      car.style.transform = `translate(${x}px, ${y}px)`;
      const lh = parseFloat(getComputedStyle(root).lineHeight) || 40;
      root.style.transform = `translateY(${-Math.max(0, y - lh * anchor)}px)`;
      // the caret blinks only while nothing is being typed
      car.classList.remove("idle");
      if (idle.current) clearTimeout(idle.current);
      idle.current = setTimeout(() => car.classList.add("idle"), 700);
    };

    const sync = () => {
      if (engine.chars.length > spans.current.length) build();
      const from = Math.max(0, Math.min(last.current, engine.pos) - 1);
      const to = Math.min(engine.chars.length - 1, Math.max(last.current, engine.pos) + 1);
      for (let i = from; i <= to; i++) paint(i);
      if (pop && engine.pos > last.current) {
        const s = spans.current[engine.pos - 1];
        if (s && engine.marks[engine.pos - 1] === Mark.Correct) {
          s.classList.remove("pop");
          void s.offsetWidth;
          s.classList.add("pop");
        }
      }
      last.current = engine.pos;
      place();
    };

    const full = () => {
      build();
      for (let i = 0; i < engine.chars.length; i++) paint(i);
      last.current = engine.pos;
      place();
    };

    api.current = {
      sync,
      miss: () => {
        const s = spans.current[engine.pos];
        if (!s) return;
        s.classList.remove("miss");
        void s.offsetWidth;
        s.classList.add("miss");
        setTimeout(() => s.classList.remove("miss"), 220);
      },
    };

    full();
    // positions change when the window is resized or the font arrives
    const onResize = () => place();
    window.addEventListener("resize", onResize);
    void document.fonts?.ready.then(() => place()).catch(() => {});
    return () => {
      window.removeEventListener("resize", onResize);
      if (idle.current) clearTimeout(idle.current);
    };
  }, [engine, anchor, pop]);

  useImperativeHandle(ref, () => ({ sync: () => api.current.sync(), miss: () => api.current.miss() }), []);

  return (
    <div className={cx("tq-lane", code && "code", className)} style={{ height: `${rows * lineHeight}em` }} aria-label="Text to type">
      <div ref={inner} className="tq-lane-inner" style={{ paddingTop: `${anchor * lineHeight}em`, paddingBottom: `${rows * lineHeight}em` }}>
        <span ref={caretEl} className={cx("tq-caret idle", caret !== "line" && caret)} style={{ top: 0 }} />
      </div>
    </div>
  );
});
