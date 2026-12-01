import { useEffect, useId, useState, type ReactElement } from "react";
import { cx } from "./ui";

/** Where the dial starts and how far it turns, in degrees (0 = pointing right, clockwise). */
const START = 135;
const SWEEP = 270;
const C = 100; // centre of the 200 × 200 drawing

const rad = (deg: number) => (deg * Math.PI) / 180;
const at = (r: number, deg: number) => [C + r * Math.cos(rad(deg)), C + r * Math.sin(rad(deg))] as const;
const arc = (r: number, a1: number, a2: number) => {
  const [x1, y1] = at(r, a1);
  const [x2, y2] = at(r, a2);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

export interface GaugeProps {
  label: string;
  /** Current reading, in the dial's own units; null when there is none. */
  value: number | null;
  min: number;
  max: number;
  /** Where the yellow and the red zones begin. */
  warn?: number;
  red?: number;
  /** Numbers round the dial. */
  marks: { at: number; text: string }[];
  /** Small ticks between the numbered ones. */
  ticks?: number;
  /** The large figure in the window, already formatted. */
  readout: string;
  /** A line under it ("12.4 / 32 GB"). */
  sub?: string;
  /** Printed on the face, like "×10 %" on a rev counter. */
  scaleNote?: string;
  /** How large the dial is meant to be, in pixels: below 120 it is drawn as a small gauge (fewer numbers, a larger window). It scales to the width it is given. */
  size: number;
  /** The colour of the lit ring and the readout (the usage level). */
  tone?: string;
  active?: boolean;
  onClick?: () => void;
  title?: string;
}

/**
 * A round dial in the style of a sports car's instrument cluster: a dark face
 * behind a metal bezel, ticks and numbers round a 270° scale, yellow and red
 * zones at the top end, a lit ring that follows the reading, a needle that
 * swings to it, and a digital window with the exact figure. When the dial is
 * first shown, the needle sweeps to the end stop and back, as a car's does.
 */
export function Gauge({ label, value, min, max, warn, red, marks, ticks = 4, readout, sub, scaleNote, size, tone = "#38bdf8", active, onClick, title }: GaugeProps) {
  const id = useId().replace(/:/g, "");
  const [sweep, setSweep] = useState<"up" | "down" | null>(() => (prefersReducedMotion() ? null : "up"));
  useEffect(() => {
    if (sweep !== "up") return;
    const t1 = setTimeout(() => setSweep("down"), 520);
    const t2 = setTimeout(() => setSweep(null), 1100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const shown = sweep === "up" ? max : sweep === "down" ? min : value == null ? min : clamp(value);
  const angle = (v: number) => START + (SWEEP * (clamp(v) - min)) / (max - min || 1);
  const needle = angle(shown);
  const hot = red != null && value != null && value >= red;
  const small = size < 120;

  // numbered and small ticks
  const tickEls: ReactElement[] = [];
  const sorted = [...marks].sort((a, b) => a.at - b.at);
  sorted.forEach((m, i) => {
    const a = angle(m.at);
    const [x1, y1] = at(90, a);
    const [x2, y2] = at(small ? 76 : 78, a);
    const zoneTick = red != null && m.at >= red;
    tickEls.push(<line key={`M${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={zoneTick ? "#ef4444" : "#e8eef7"} strokeWidth={small ? 3.2 : 2.6} strokeLinecap="round" />);
    const next = sorted[i + 1];
    if (!next) return;
    for (let k = 1; k <= ticks; k++) {
      const v = m.at + ((next.at - m.at) * k) / (ticks + 1);
      const b = angle(v);
      const [a1, b1] = at(90, b);
      const [a2, b2] = at(84, b);
      tickEls.push(<line key={`m${i}-${k}`} x1={a1} y1={b1} x2={a2} y2={b2} stroke={red != null && v >= red ? "#f87171" : "#8a97ab"} strokeWidth={1.2} strokeLinecap="round" />);
    }
  });

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={`${label}: ${readout}${sub ? `, ${sub}` : ""}`}
      aria-pressed={active}
      className={cx("gauge group relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]", hot && "gauge-hot")}
      style={{ width: "100%", maxWidth: size * 1.35, aspectRatio: "1 / 1" }}
    >
      <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden>
        <defs>
          <radialGradient id={`face${id}`} cx="50%" cy="42%" r="62%">
            <stop offset="0%" stopColor="#1b2433" />
            <stop offset="70%" stopColor="#0b1019" />
            <stop offset="100%" stopColor="#04070c" />
          </radialGradient>
          <linearGradient id={`bezel${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d9e1ea" />
            <stop offset="45%" stopColor="#5b6676" />
            <stop offset="55%" stopColor="#3a4352" />
            <stop offset="100%" stopColor="#aab4c1" />
          </linearGradient>
          <radialGradient id={`glass${id}`} cx="35%" cy="18%" r="70%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <filter id={`glow${id}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* bezel and face */}
        <circle cx={C} cy={C} r={99} fill={`url(#bezel${id})`} />
        <circle cx={C} cy={C} r={95} fill={`url(#face${id})`} />
        <circle cx={C} cy={C} r={95} fill="none" stroke="#000" strokeOpacity="0.6" strokeWidth={2} />

        {/* the scale, its zones, and the lit ring that follows the reading */}
        <path d={arc(92.5, START, START + SWEEP)} fill="none" stroke="#1f2836" strokeWidth={3} />
        {value != null && !sweep && <path d={arc(92.5, START, Math.max(START + 0.5, needle))} fill="none" stroke={tone} strokeWidth={3} strokeLinecap="round" filter={`url(#glow${id})`} className="gauge-ring" />}
        {warn != null && <path d={arc(87, angle(warn), angle(red ?? max))} fill="none" stroke="#eab308" strokeOpacity="0.85" strokeWidth={small ? 5 : 4} />}
        {red != null && <path d={arc(87, angle(red), START + SWEEP)} fill="none" stroke="#ef4444" strokeWidth={small ? 5 : 4} className="gauge-red" />}
        {tickEls}
        {!small &&
          sorted.map((m) => {
            const [x, y] = at(66, angle(m.at));
            return (
              <text key={`t${m.at}`} x={x} y={y + 4.5} textAnchor="middle" fontSize={m.text.length > 2 ? 11 : 13.5} fontWeight={600} fill={red != null && m.at >= red ? "#f87171" : "#dbe4ef"} fontFamily="var(--font-display, Inter), system-ui, sans-serif">
                {m.text}
              </text>
            );
          })}
        {small &&
          sorted.length >= 2 &&
          [sorted[0], sorted[sorted.length - 1]].map((m, i) => {
            const [x, y] = at(72, angle(m.at));
            return (
              <text key={`s${i}`} x={x} y={y + 2} textAnchor="middle" fontSize={17} fontWeight={700} fill={i && red != null ? "#f87171" : "#c3cddb"} fontFamily="Inter, system-ui, sans-serif">
                {m.text}
              </text>
            );
          })}

        {/* printed on the face */}
        <text x={C} y={small ? 78 : 70} textAnchor="middle" fontSize={small ? 15 : 11} fontWeight={700} letterSpacing="2.4" fill={active ? "#5eead4" : "#8a97ab"} fontFamily="Inter, system-ui, sans-serif">{label}</text>
        {scaleNote && !small && <text x={C} y={84} textAnchor="middle" fontSize={8.5} fill="#5d6a7e" fontFamily="Inter, system-ui, sans-serif">{scaleNote}</text>}

        {/* digital window */}
        <rect x={small ? 66 : 68} y={small ? 126 : 122} width={small ? 68 : 64} height={small ? 32 : 28} rx={6} fill="#02050a" stroke="#1e293b" />
        <text x={C} y={small ? 148.5 : 141.5} textAnchor="middle" fontSize={small ? 19 : 17} fontWeight={600} fill={tone} fontFamily="'JetBrains Mono Variable', ui-monospace, Consolas, monospace" className="gauge-readout">{readout}</text>
        {sub && !small && <text x={C} y={164} textAnchor="middle" fontSize={8.5} fill="#7c889c" fontFamily="Inter, system-ui, sans-serif">{sub.length > 22 ? `${sub.slice(0, 21)}…` : sub}</text>}

        {/* needle and its hub */}
        <g className={cx("gauge-needle", sweep && "gauge-sweep")} style={{ transform: `rotate(${needle}deg)`, transformOrigin: `${C}px ${C}px` }}>
          <path d={`M ${C - 14} ${C - 2.2} L ${C + (small ? 74 : 80)} ${C - 0.7} L ${C + (small ? 74 : 80)} ${C + 0.7} L ${C - 14} ${C + 2.2} Z`} fill="#ff3b30" filter={`url(#glow${id})`} />
        </g>
        <circle cx={C} cy={C} r={small ? 9 : 10} fill="#1c2431" stroke="#56616f" strokeWidth={1.5} />
        <circle cx={C} cy={C} r={3} fill="#0b1019" />

        {/* glass reflection */}
        <circle cx={C} cy={C} r={95} fill={`url(#glass${id})`} pointerEvents="none" />
      </svg>
      {active && <span className="gauge-led" aria-hidden />}
    </button>
  );
}

function prefersReducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion");
  } catch {
    return false;
  }
}
