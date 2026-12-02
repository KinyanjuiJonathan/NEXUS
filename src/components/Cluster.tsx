import { useEffect, useId, useState } from "react";
import { cx as cls } from "./ui";

/**
 * The system monitor drawn as a sports car's digital instrument cluster: a
 * chrome frame holding two large ring dials, CPU on the left and RAM on the
 * right, with a glowing ring that fills as the load rises, the figure large in
 * the middle, the scale numbered round the outside and the upper zones marked
 * in orange and red. Between them, a panel with the GPU as a bar of lit
 * segments, the load in words, the time, a road whose stripes run faster as
 * the CPU works harder, and the VRAM and temperature readings.
 *
 * Everything is one drawing (680 × 220) that scales to the width it is given.
 */

const W = 680;
const H = 220;
const CY = 112;
const RING = 66; // the glowing fill ring
const SCALE = 82; // where the numbers sit
const SWEEP = 270;

const rad = (d: number) => (d * Math.PI) / 180;
const pt = (cx: number, r: number, deg: number) => [cx + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))] as const;

/** A dial's angles. The left one starts at the bottom right and runs clockwise; the right one is its mirror image. */
function scale(mirror: boolean) {
  const start = mirror ? 135 : 45;
  return {
    angle: (f: number) => (mirror ? start - SWEEP * f : start + SWEEP * f),
    arc: (cx: number, r: number, f0: number, f1: number) => {
      const a0 = mirror ? start - SWEEP * f0 : start + SWEEP * f0;
      const a1 = mirror ? start - SWEEP * f1 : start + SWEEP * f1;
      const [x0, y0] = pt(cx, r, a0);
      const [x1, y1] = pt(cx, r, a1);
      const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
      return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} ${mirror ? 0 : 1} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    },
  };
}

const FONT = "Bahnschrift, 'Bahnschrift SemiCondensed', 'Oxanium Variable', 'DIN Alternate', 'Segoe UI', system-ui, sans-serif";

interface DialProps {
  cx: number;
  mirror: boolean;
  /** 0–100, or null when there is no reading. */
  value: number | null;
  /** The figure in the middle and the line under it. */
  figure: string;
  unit: string;
  /** Where the orange and the red zones begin (0–100). */
  warn: number;
  red: number;
  active: boolean;
  onSelect: () => void;
  label: string;
  /** Shown under the unit (memory in use…). */
  detail?: string;
  /** During the start-up sweep: the fill shown instead of the reading. */
  override: number | null;
  id: string;
}

function Dial({ cx, mirror, value, figure, unit, warn, red, active, onSelect, label, detail, override, id }: DialProps) {
  const s = scale(mirror);
  const f = Math.min(1, Math.max(0, (override ?? value ?? 0) / 100));
  const length = rad(SWEEP) * RING;
  const level = value == null ? "none" : value >= red ? "red" : value >= warn ? "warn" : "ok";
  const numbers = mirror ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${label}: ${figure}${unit}. Show it on the graph`}
      aria-pressed={active}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect())}
      className={cls("cl-dial", active && "cl-active", level === "red" && "cl-hot")}
    >
      <title>{`${label} ${figure}${unit}${detail ? ` · ${detail}` : ""}. Click to show it on the graph.`}</title>
      {/* the dark well and its soft blue light */}
      <circle cx={cx} cy={CY} r={SCALE + 10} fill={`url(#well${id})`} />
      <circle cx={cx} cy={CY} r={RING + 13} fill="none" stroke="#1d4ed8" strokeOpacity="0.55" strokeWidth={1.2} />
      <circle cx={cx} cy={CY} r={RING - 12} fill={`url(#disc${id})`} />
      <circle cx={cx} cy={CY} r={RING - 30} fill="#061026" stroke="#0e2a5c" strokeWidth={1} />

      {/* track, fine ticks, and the fill */}
      <path d={s.arc(cx, RING, 0, 1)} fill="none" stroke="#0b1d44" strokeWidth={13} />
      {Array.from({ length: 41 }, (_, i) => {
        const [x0, y0] = pt(cx, RING - 6.5, s.angle(i / 40));
        const [x1, y1] = pt(cx, RING - (i % 5 ? 3 : 0), s.angle(i / 40));
        return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#5ea8ff" strokeOpacity={i % 5 ? 0.25 : 0.5} strokeWidth={0.8} />;
      })}
      <path
        d={s.arc(cx, RING, 0, 1)}
        fill="none"
        stroke={`url(#fill${id})`}
        strokeWidth={13}
        strokeDasharray={`${length} ${length}`}
        strokeDashoffset={length * (1 - f)}
        filter={`url(#glow${id})`}
        className={cls("cl-fill", override != null && "cl-sweep")}
      />
      {/* the upper zones, on the outer edge, as on a rev counter */}
      <path d={s.arc(cx, RING + 9, warn / 100, red / 100)} fill="none" stroke="#ff8a1f" strokeWidth={3.5} strokeOpacity={0.9} />
      <path d={s.arc(cx, RING + 9, red / 100, 1)} fill="none" stroke="#ff2d3d" strokeWidth={3.5} className="cl-red" />

      {/* numbers round the outside */}
      {numbers.map((n, i) => {
        if (i % 2 && !mirror) return null; // 0, 20 … 100 on the CPU side; 0 … 10 on the other, like a rev counter
        const [x, y] = pt(cx, SCALE + 2, s.angle(i / 10));
        const inRed = i / 10 >= red / 100;
        return (
          <text key={n} x={x} y={y + 3.5} textAnchor="middle" fontSize={10} fill={inRed ? "#ff6b6b" : "#b9d4ff"} fontFamily={FONT}>
            {n}
          </text>
        );
      })}

      {/* the figure */}
      <text x={cx} y={CY + 10} textAnchor="middle" fontSize={34} fontWeight={500} fill="#eaf6ff" fontFamily={FONT} className="cl-figure" letterSpacing="0.5">
        {figure}
      </text>
      <text x={cx} y={CY + 26} textAnchor="middle" fontSize={10.5} fill={level === "red" ? "#ff6b6b" : level === "warn" ? "#ffb347" : "#3fd2ff"} fontFamily={FONT} letterSpacing="1">
        {unit}
      </text>
      {detail && (
        <text x={cx} y={CY + 39} textAnchor="middle" fontSize={7.5} fill="#6f8bb8" fontFamily={FONT}>
          {detail}
        </text>
      )}
      {active && <rect x={cx - 9} y={CY + SCALE + 8} width={18} height={2.5} rx={1.25} fill="#5eead4" className="cl-led" />}
    </g>
  );
}

export interface ClusterProps {
  cpu: number | null;
  ram: number | null;
  gpu: number | null;
  vram: number | null;
  temp: number | null;
  /** Formatted readings. */
  ramDetail?: string;
  tempText: string;
  /** "NORMAL LOAD"… */
  loadText: string;
  time: string;
  warn: number;
  red: number;
  selected: string;
  onSelect: (m: "cpu" | "ram" | "gpu" | "vram" | "temp") => void;
}

function reducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion");
  } catch {
    return false;
  }
}

export function Cluster(p: ClusterProps) {
  const id = useId().replace(/:/g, "");
  // the start-up sweep: both rings fill to the end and empty again, as a car's dials do when it starts
  const [sweep, setSweep] = useState<number | null>(() => (reducedMotion() ? null : 100));
  useEffect(() => {
    if (sweep == null) return;
    const a = setTimeout(() => setSweep(0), 650);
    const b = setTimeout(() => setSweep(null), 1250);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const lit = p.gpu == null ? 0 : Math.round((p.gpu / 100) * 10);
  // the road runs faster the busier the CPU: one stripe cycle every 1.6 s at rest, 0.25 s flat out
  const roadSpeed = 1.6 - 1.35 * Math.min(1, Math.max(0, (p.cpu ?? 0) / 100));
  const pick = (m: "gpu" | "vram" | "temp") => ({
    role: "button",
    tabIndex: 0,
    onClick: () => p.onSelect(m),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), p.onSelect(m)),
    className: cls("cl-pick", p.selected === m && "cl-active"),
  });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cl-svg w-full h-auto block" role="group" aria-label="System monitor">
      <defs>
        <linearGradient id={`chrome${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3f6fa" />
          <stop offset="0.35" stopColor="#8b95a3" />
          <stop offset="0.5" stopColor="#3b434f" />
          <stop offset="0.7" stopColor="#9aa4b2" />
          <stop offset="1" stopColor="#dfe5ec" />
        </linearGradient>
        <radialGradient id={`panel${id}`} cx="50%" cy="45%" r="65%">
          <stop offset="0" stopColor="#0b1a3d" />
          <stop offset="1" stopColor="#020611" />
        </radialGradient>
        <radialGradient id={`well${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0.55" stopColor="#0a2a6b" stopOpacity="0.85" />
          <stop offset="0.85" stopColor="#051433" stopOpacity="0.7" />
          <stop offset="1" stopColor="#020611" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`disc${id}`} cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#123d8c" />
          <stop offset="1" stopColor="#071733" />
        </radialGradient>
        <linearGradient id={`fill${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#e9fbff" />
          <stop offset="0.35" stopColor="#4fe0ff" />
          <stop offset="0.75" stopColor="#1f8bff" />
          <stop offset="1" stopColor="#2a5cff" />
        </linearGradient>
        <linearGradient id={`road${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a4fbf" stopOpacity="0.8" />
          <stop offset="1" stopColor="#05112b" stopOpacity="0.2" />
        </linearGradient>
        <filter id={`glow${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath id={`roadclip${id}`}>
          <path d="M 322 118 L 358 118 L 392 196 L 288 196 Z" />
        </clipPath>
      </defs>

      {/* chrome frame: wide at the dials, narrower over the middle, angled at the ends */}
      <path
        d="M 18 112 L 64 26 Q 72 12 90 12 L 238 12 Q 252 12 262 20 L 284 36 L 396 36 L 418 20 Q 428 12 442 12 L 590 12 Q 608 12 616 26 L 662 112 L 616 198 Q 608 212 590 212 L 442 212 Q 428 212 418 204 L 396 190 L 284 190 L 262 204 Q 252 212 238 212 L 90 212 Q 72 212 64 198 Z"
        fill={`url(#chrome${id})`}
      />
      <path
        d="M 30 112 L 72 32 Q 78 22 92 22 L 236 22 Q 248 22 256 28 L 280 46 L 400 46 L 424 28 Q 432 22 444 22 L 588 22 Q 602 22 608 32 L 650 112 L 608 192 Q 602 202 588 202 L 444 202 Q 432 202 424 196 L 400 180 L 280 180 L 256 196 Q 248 202 236 202 L 92 202 Q 78 202 72 192 Z"
        fill={`url(#panel${id})`}
        stroke="#000"
        strokeOpacity="0.6"
      />

      {/* engraved in the chrome above the middle panel */}
      <text x={340} y={43.5} textAnchor="middle" fontSize={7} fontWeight={700} letterSpacing="2.2" fill="#2a313c" fontFamily={FONT}>SYSTEM MONITOR</text>

      <Dial id={id} cx={165} mirror={false} value={p.cpu} figure={p.cpu == null ? "—" : String(Math.round(p.cpu))} unit="% CPU" warn={p.warn} red={p.red} active={p.selected === "cpu"} onSelect={() => p.onSelect("cpu")} label="CPU" detail={p.loadText.toLowerCase()} override={sweep} />
      <Dial id={id} cx={515} mirror value={p.ram} figure={p.ram == null ? "—" : String(Math.round(p.ram))} unit="% RAM" warn={p.warn} red={p.red} active={p.selected === "ram"} onSelect={() => p.onSelect("ram")} label="RAM" detail={p.ramDetail} override={sweep} />

      {/* the middle panel */}
      <path d="M 262 60 L 418 60 L 400 74 L 280 74 Z" fill="#081a3f" stroke="#1f4fa8" strokeOpacity="0.7" />
      {/* GPU: ten slanted segments, lit by the load */}
      {p.gpu != null && (
        <g {...pick("gpu")}>
          <title>{`GPU ${Math.round(p.gpu)}%. Click to show it on the graph.`}</title>
          <rect x={268} y={50} width={146} height={28} fill="transparent" />
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} d={`M ${300 + i * 9} 71 L ${305 + i * 9} 62 L ${309 + i * 9} 62 L ${304 + i * 9} 71 Z`} fill={i < lit ? (i >= 8 ? "#ff3b3b" : i >= 6 ? "#ffb020" : "#c6ff3d") : "#1b2c52"} />
          ))}
          <text x={284} y={70} textAnchor="middle" fontSize={8} fontWeight={700} fill="#7fa7e6" fontFamily={FONT}>GPU</text>
          <text x={410} y={56} textAnchor="end" fontSize={10} fontStyle="italic" fill="#d4ff4d" fontFamily={FONT}>{Math.round(p.gpu)} %</text>
        </g>
      )}
      <text x={340} y={92} textAnchor="middle" fontSize={11} letterSpacing="1.2" fill="#9fd8ff" fontFamily={FONT}>{p.loadText}</text>
      <text x={340} y={113} textAnchor="middle" fontSize={17} fill="#bfe6ff" fontFamily={FONT}>{p.time}</text>

      {/* the road: stripes run toward you, faster when the CPU is busy */}
      <path d="M 322 118 L 358 118 L 392 196 L 288 196 Z" fill={`url(#road${id})`} />
      <g clipPath={`url(#roadclip${id})`}>
        <g className="cl-road" style={{ animationDuration: `${roadSpeed.toFixed(2)}s` }}>
          {Array.from({ length: 6 }, (_, i) => (
            <rect key={i} x={337} y={110 + i * 16} width={6} height={8} fill="#7cc4ff" opacity={0.55} />
          ))}
        </g>
      </g>
      <line x1={322} y1={118} x2={288} y2={196} stroke="#3b82f6" strokeOpacity="0.6" />
      <line x1={358} y1={118} x2={392} y2={196} stroke="#3b82f6" strokeOpacity="0.6" />
      {/* a car seen from behind, on the road */}
      <g transform="translate(340 172)">
        <ellipse cx={0} cy={15} rx={24} ry={4} fill="#000" opacity={0.5} />
        <path d="M -22 10 Q -24 -2 -16 -6 L -11 -16 Q -9 -20 -4 -20 L 4 -20 Q 9 -20 11 -16 L 16 -6 Q 24 -2 22 10 Q 22 14 17 14 L -17 14 Q -22 14 -22 10 Z" fill="#6f8fc7" />
        <path d="M -9 -15 L 9 -15 L 13 -7 L -13 -7 Z" fill="#0d1a33" />
        <rect x={-19} y={-1} width={8} height={3} rx={1.2} fill="#ff4b5c" />
        <rect x={11} y={-1} width={8} height={3} rx={1.2} fill="#ff4b5c" />
        <rect x={-6} y={5} width={12} height={4} rx={1} fill="#1b2a47" />
      </g>

      {/* VRAM and temperature, either side of the road */}
      {p.vram != null && (
        <g {...pick("vram")}>
          <title>{`Graphics memory ${Math.round(p.vram)}%. Click to show it on the graph.`}</title>
          <rect x={250} y={140} width={60} height={34} fill="transparent" />
          <text x={292} y={152} textAnchor="end" fontSize={8} fontWeight={700} letterSpacing="1" fill="#7fa7e6" fontFamily={FONT}>VRAM</text>
          <text x={292} y={167} textAnchor="end" fontSize={13} fill={p.vram >= p.red ? "#ff6b6b" : p.vram >= p.warn ? "#ffb347" : "#d6ecff"} fontFamily={FONT}>{Math.round(p.vram)}%</text>
        </g>
      )}
      {p.temp != null && (
        <g {...pick("temp")}>
          <title>{`Temperature ${p.tempText}. Click to show it on the graph.`}</title>
          <rect x={370} y={140} width={64} height={34} fill="transparent" />
          <text x={388} y={152} fontSize={8} fontWeight={700} letterSpacing="1" fill="#7fa7e6" fontFamily={FONT}>TEMP</text>
          <text x={388} y={167} fontSize={13} fill={p.temp >= 90 ? "#ff6b6b" : p.temp >= 80 ? "#ffb347" : "#d6ecff"} fontFamily={FONT}>{p.tempText}</text>
        </g>
      )}
    </svg>
  );
}
