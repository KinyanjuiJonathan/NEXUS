import { forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties } from "react";
import { FINGER_COLOR, FINGER_NAME, KEY_ROWS, charInfo, handOf, type Finger } from "../core/layout";
import { cx } from "./kit";

/**
 * The on-screen keyboard: every key in the colour of the finger that types
 * it, the next key lit, and the finger named. It is there so the eyes never
 * have to go down to the real keyboard.
 *
 * Like the typing lane it is updated directly on each key press.
 */

export interface KeyboardHandle {
  /** Light the key for `expected` (null: nothing lit). */
  show(expected: string | null): void;
  /** Flash the key that was pressed by mistake. */
  wrong(typed: string): void;
}

interface Props {
  /** "full": finger colours and the finger's name. "plain": the next key only, without colours. */
  mode: "full" | "plain";
  skin?: string;
  /** Show the two hands with the working finger lit. */
  hands?: boolean;
  className?: string;
}

const HAND_ORDER: Finger[] = ["lp", "lr", "lm", "li", "th", "th", "ri", "rm", "rr", "rp"];
const FINGER_HEIGHT = [30, 40, 46, 40, 22, 22, 40, 46, 40, 30];

function hintFor(ch: string): string {
  const info = charInfo(ch);
  if (!info) return "";
  if (ch === " ") return "Space bar: either thumb";
  const finger = FINGER_NAME[info.finger];
  const key = ch === "\n" ? "Enter" : ch === "\t" ? "Tab" : info.key.base.toUpperCase();
  if (!info.shift) return `${finger}${ch === "\n" || ch === "\t" ? ` for ${key}` : ""}`;
  return `${finger}, holding ${info.shiftCode === "ShiftLeft" ? "left" : "right"} Shift with the other hand`;
}

export const Keyboard = forwardRef<KeyboardHandle, Props>(function Keyboard({ mode, skin = "classic", hands = true, className }, ref) {
  const keys = useRef(new Map<string, HTMLDivElement>());
  const fingers = useRef<(SVGRectElement | null)[]>([]);
  const hint = useRef<HTMLDivElement>(null);
  const lit = useRef<HTMLElement[]>([]);
  const pendingWrong = useRef<ReturnType<typeof setTimeout> | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      show(expected) {
        for (const el of lit.current) el.classList.remove("next", "shift");
        lit.current = [];
        for (const f of fingers.current) if (f) f.style.fill = "color-mix(in oklab, var(--tq-ink) 12%, transparent)";
        if (hint.current) hint.current.textContent = expected ? hintFor(expected) : "";
        const info = expected ? charInfo(expected) : null;
        if (!info) return;
        const key = keys.current.get(info.key.code);
        if (key) {
          key.classList.add("next");
          lit.current.push(key);
        }
        if (info.shiftCode) {
          const shift = keys.current.get(info.shiftCode);
          if (shift) {
            shift.classList.add("shift");
            lit.current.push(shift);
          }
        }
        HAND_ORDER.forEach((f, i) => {
          const el = fingers.current[i];
          if (!el) return;
          if (f === info.finger) el.style.fill = FINGER_COLOR[f];
          // the little finger of the other hand holds Shift
          else if (info.shiftCode && ((info.shiftCode === "ShiftLeft" && i === 0) || (info.shiftCode === "ShiftRight" && i === 9))) el.style.fill = `color-mix(in oklab, ${FINGER_COLOR[f]} 55%, transparent)`;
        });
      },
      wrong(typed) {
        const info = charInfo(typed);
        const key = info ? keys.current.get(info.key.code) : null;
        if (!key) return;
        key.classList.remove("wrong");
        void key.offsetWidth;
        key.classList.add("wrong");
        if (pendingWrong.current) clearTimeout(pendingWrong.current);
        pendingWrong.current = setTimeout(() => key.classList.remove("wrong"), 320);
      },
    }),
    [],
  );

  useEffect(
    () => () => {
      if (pendingWrong.current) clearTimeout(pendingWrong.current);
    },
    [],
  );

  return (
    <div className={cx("flex flex-col items-center gap-2", className)} aria-hidden>
      <div className={cx("tq-kb", skin !== "classic" && skin, mode === "plain" && "plain")}>
        {KEY_ROWS.map((row, r) => (
          <div key={r} className="tq-kb-row" style={r === 4 ? { justifyContent: "center" } : undefined}>
            {row.map((k) => (
              <div
                key={k.code}
                ref={(el) => {
                  if (el) keys.current.set(k.code, el);
                  else keys.current.delete(k.code);
                }}
                className={cx("tq-key", k.label && "wide", (k.code === "KeyF" || k.code === "KeyJ") && "bump")}
                style={{ "--w": k.w, "--f": FINGER_COLOR[k.finger] } as CSSProperties}
              >
                {k.label ? (k.label === "Space" ? "" : k.label) : k.base >= "a" && k.base <= "z" ? k.base.toUpperCase() : (
                  <>
                    <span className="sub">{k.shift}</span>
                    <span style={{ marginTop: "22%" }}>{k.base}</span>
                  </>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      {mode === "full" && (
        <div className="flex items-center gap-4 h-9">
          {hands && (
            <svg viewBox="0 0 250 52" height="34" aria-hidden>
              {HAND_ORDER.map((f, i) => {
                const x = (i < 5 ? 4 : 36) + i * 21;
                const h = FINGER_HEIGHT[i];
                return <rect key={i} ref={(el) => void (fingers.current[i] = el)} x={x} y={50 - h} width={15} height={h} rx={7} style={{ transition: "fill 0.1s" }} data-hand={handOf(f)} />;
              })}
            </svg>
          )}
          <div ref={hint} className="text-[12.5px] tq-display font-semibold min-w-[240px]" style={{ color: "var(--tq-ink2)" }} />
        </div>
      )}
    </div>
  );
});
