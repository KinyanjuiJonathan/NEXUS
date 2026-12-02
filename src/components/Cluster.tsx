import { useEffect, useId, useState } from "react";
import background from "@/assets/cluster.webp";
import "@fontsource-variable/oxanium";
import { cx as cls } from "./ui";

/**
 * The system monitor as a sports car's digital instrument cluster. The frame,
 * the dials, the road and the arrows are the picture itself; only what
 * changes is drawn over it, in the same places: each dial's ring fills with
 * the load (CPU left, RAM right) with the figure in the middle, the GPU lights
 * the slanted bars at the top, and the middle panel shows the load in words,
 * the time, the graphics memory and the temperature.
 *
 * Coordinates are pixels of the picture (1414 × 574); it all scales together.
 */

const W = 1414;
const H = 574;
const CY = 285; // both dials' centre height
const LEFT = 393;
const RIGHT = 1020;
const R = 149; // the glowing ring
const RW = 19; // its width
const ZONE = 161; // the orange and red marks just outside it
const SWEEP = 270;

const rad = (d: number) => (d * Math.PI) / 180;
const pt = (cx: number, r: number, deg: number) => [cx + r * Math.cos(rad(deg)), CY + r * Math.sin(rad(deg))] as const;

/** Where the fill starts: the lower left (south-west). From there it climbs clockwise, over the top and down to the lower right. */
const START = 135;

function arc(cx: number, r: number, f0: number, f1: number) {
  const a0 = START + SWEEP * f0;
  const a1 = START + SWEEP * f1;
  const [x0, y0] = pt(cx, r, a0);
  const [x1, y1] = pt(cx, r, a1);
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

/** A gaming face that stays easy to read: Oxanium, bundled with the app. */
const FONT = "'Oxanium Variable', Oxanium, Bahnschrift, 'Segoe UI', system-ui, sans-serif";

interface DialProps {
  cx: number;
  mirror: boolean;
  value: number | null;
  figure: string;
  unit: string;
  detail?: string;
  warn: number;
  red: number;
  active: boolean;
  onSelect: () => void;
  label: string;
  override: number | null;
  id: string;
}

function Dial({ cx, mirror, value, figure, unit, detail, warn, red, active, onSelect, label, override, id }: DialProps) {
  const f = Math.min(1, Math.max(0, (override ?? value ?? 0) / 100));
  const length = rad(SWEEP) * R;
  const level = value == null ? "none" : value >= red ? "red" : value >= warn ? "warn" : "ok";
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
      <circle cx={cx} cy={CY} r={R + 30} fill="transparent" />
      {/* the ring as it is when empty: the picture's own ring is lit, so it is covered first */}
      <circle cx={cx} cy={CY} r={R} fill="none" stroke="#063f5c" strokeWidth={RW + 3} />
      <circle cx={cx} cy={CY} r={R} fill="none" stroke={`url(#track${id})`} strokeWidth={RW - 3} opacity={0.9} />
      {/* the picture's fixed orange and red marks on the right dial are covered; the real zones are drawn below */}
      <circle cx={cx} cy={CY} r={ZONE} fill="none" stroke="#12181c" strokeWidth={9} />
      {/* the fill, glowing, to the reading */}
      <path
        d={arc(cx, R, 0, 1)}
        fill="none"
        stroke={`url(#${mirror ? "fillR" : "fillL"}${id})`}
        strokeWidth={RW}
        strokeDasharray={`${length} ${length}`}
        strokeDashoffset={length * (1 - f)}
        filter={`url(#glow${id})`}
        className={cls("cl-fill", override != null && "cl-sweep")}
      />
      {/* cut into segments, like an LED bar */}
      <path d={arc(cx, R, 0, 1)} fill="none" stroke="#04121f" strokeWidth={RW + 2} strokeDasharray="3 11" opacity={0.85} />
      {/* the bright head at the end of the fill, which travels with it */}
      <g className={cls("cl-head", override != null && "cl-sweep")} style={{ transform: `rotate(${SWEEP * f}deg)`, transformOrigin: `${cx}px ${CY}px` }}>
        <circle cx={pt(cx, R, START)[0]} cy={pt(cx, R, START)[1]} r={RW * 0.62} fill="#ffffff" filter={`url(#glow${id})`} opacity={value == null && override == null ? 0 : 0.95} />
      </g>
      {/* a slow HUD ring inside the dial */}
      <circle cx={cx} cy={CY} r={R - 30} fill="none" stroke="#3fd2ff" strokeOpacity={0.35} strokeWidth={2} strokeDasharray="22 10 4 10" className="cl-spin" style={{ transformOrigin: `${cx}px ${CY}px` }} />
      {/* the upper zones, from the levels in Settings */}
      <path d={arc(cx, ZONE, warn / 100, red / 100)} fill="none" stroke="#ff8a1f" strokeWidth={6} />
      <path d={arc(cx, ZONE, red / 100, 1)} fill="none" stroke="#ff2a2a" strokeWidth={6} className="cl-red" />
      {/* the label, the figure and what it means */}
      <text x={cx} y={CY - 56} textAnchor="middle" fontSize={26} fontWeight={700} letterSpacing="6" fill="#7fdcff" fontFamily={FONT}>{`[ ${label} ]`}</text>
      <text x={cx} y={CY + 30} textAnchor="middle" fontSize={96} fontWeight={700} fill="#f2fbff" fontFamily={FONT} filter={`url(#text${id})`} className="cl-figure">
        {figure}
        <tspan fontSize={40} fontWeight={600} dx={4} fill={level === "red" ? "#ff6b6b" : level === "warn" ? "#ffb347" : "#4fd8ff"}>%</tspan>
      </text>
      {detail && (
        <text x={cx} y={CY + 78} textAnchor="middle" fontSize={26} fontWeight={600} letterSpacing="1.5" fill={level === "red" ? "#ff8a8a" : level === "warn" ? "#ffc173" : "#8fb7e6"} fontFamily={FONT}>
          {detail}
        </text>
      )}
      {active && <rect x={cx - 26} y={CY + R + 26} width={52} height={7} rx={3.5} fill="#5eead4" className="cl-led" />}
    </g>
  );
}

export interface ClusterProps {
  cpu: number | null;
  ram: number | null;
  gpu: number | null;
  vram: number | null;
  temp: number | null;
  ramDetail?: string;
  tempText: string;
  /** "NORMAL LOAD"… */
  loadText: string;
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

/** The picture's eight slanted bars at the top of the middle panel (top-left corner of the first, and the step between them). */
const BAR_X = 684;
const BAR_STEP = 18.6;
const BAR_TOP = 144;
const BAR_BOTTOM = 166;

export function Cluster(p: ClusterProps) {
  const id = useId().replace(/:/g, "");
  // the start-up sweep: both rings fill and empty once, as a car's dials do when it starts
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

  const lit = p.gpu == null ? 0 : Math.round((p.gpu / 100) * 8);
  const pick = (m: "gpu" | "vram" | "temp") => ({
    role: "button",
    tabIndex: 0,
    onClick: () => p.onSelect(m),
    onKeyDown: (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), p.onSelect(m)),
    className: cls("cl-pick", p.selected === m && "cl-active"),
  });
  // the CPU's level as a drive mode: cruising, sport, or flat out
  const mode = p.cpu != null && p.cpu >= p.red ? { name: "OVERDRIVE", color: "#ff5a5a", hot: true } : p.cpu != null && p.cpu >= p.warn ? { name: "SPORT", color: "#ffb347", hot: false } : { name: "CRUISE", color: "#5ff0ff", hot: false };
  const tone = (v: number) => (v >= p.red ? "#ff6b6b" : v >= p.warn ? "#ffb347" : "#e2f1ff");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cl-svg w-full h-auto block" role="group" aria-label="System monitor">
      <defs>
        <linearGradient id={`fillL${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#26fbff" />
          <stop offset="0.55" stopColor="#00d8ff" />
          <stop offset="1" stopColor="#0a8dff" />
        </linearGradient>
        <linearGradient id={`fillR${id}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.3" stopColor="#bdf3ff" />
          <stop offset="0.55" stopColor="#1fd2ff" />
          <stop offset="1" stopColor="#0a8dff" />
        </linearGradient>
        <linearGradient id={`track${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a4f78" />
          <stop offset="1" stopColor="#063a59" />
        </linearGradient>
        <filter id={`text${id}`} x="-20%" y="-30%" width="140%" height="160%">
          {/* a glow in the text's own colour */}
          <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="g" />
          <feMerge>
            <feMergeNode in="g" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={`glow${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <image href={background} x={0} y={0} width={W} height={H} preserveAspectRatio="none" />

      <Dial id={id} cx={LEFT} mirror={false} value={p.cpu} figure={p.cpu == null ? "—" : String(Math.round(p.cpu))} unit="% CPU" detail={p.loadText} warn={p.warn} red={p.red} active={p.selected === "cpu"} onSelect={() => p.onSelect("cpu")} label="CPU" override={sweep} />
      <Dial id={id} cx={RIGHT} mirror value={p.ram} figure={p.ram == null ? "—" : String(Math.round(p.ram))} unit="% RAM" detail={p.ramDetail} warn={p.warn} red={p.red} active={p.selected === "ram"} onSelect={() => p.onSelect("ram")} label="RAM" override={sweep} />

      {/* GPU: the picture's slanted bars, lit by the load */}
      <g {...pick("gpu")}>
        <title>{p.gpu == null ? "No GPU reading" : `GPU ${Math.round(p.gpu)}%. Click to show it on the graph.`}</title>
        <rect x={600} y={136} width={250} height={38} fill="transparent" />
        {Array.from({ length: 8 }, (_, i) => {
          const x = BAR_X + i * BAR_STEP;
          const on = i < lit;
          return <path key={i} d={`M ${x - 1} ${BAR_TOP} L ${x + 13} ${BAR_TOP} L ${x - 5} ${BAR_BOTTOM} L ${x - 19} ${BAR_BOTTOM} Z`} fill={on ? (i >= 7 ? "#ff3b3b" : i >= 6 ? "#ffb020" : "#d4ff1a") : "#34507b"} className={on ? "cl-bar-on" : undefined} />;
        })}
        <text x={652} y={164} textAnchor="end" fontSize={26} fontWeight={700} letterSpacing="2" fill="#9cc0f0" fontFamily={FONT}>GPU</text>
        <text x={842} y={134} textAnchor="end" fontSize={28} fontWeight={700} fontStyle="italic" fill="#d4ff4d" fontFamily={FONT}>{p.gpu == null ? "—" : `${Math.round(p.gpu)} %`}</text>
      </g>

      {/* the middle panel: the drive mode the load puts the PC in */}
      <text x={707} y={196} textAnchor="middle" fontSize={22} fontWeight={600} letterSpacing="5" fill="#6f9bd6" fontFamily={FONT}>DRIVE MODE</text>
      <text x={707} y={242} textAnchor="middle" fontSize={44} fontWeight={800} letterSpacing="4" fill={mode.color} fontFamily={FONT} filter={`url(#text${id})`} className={cls("cl-mode", mode.hot && "cl-mode-hot")}>{mode.name}</text>
      {/* graphics memory and temperature, above the arrows */}
      {p.vram != null && (
        <g {...pick("vram")}>
          <title>{`Graphics memory ${Math.round(p.vram)}%. Click to show it on the graph.`}</title>
          <rect x={560} y={330} width={110} height={70} fill="transparent" />
          <text x={592} y={354} fontSize={22} fontWeight={600} letterSpacing="3" fill="#7fa7e6" fontFamily={FONT}>VRAM</text>
          <text x={592} y={394} fontSize={40} fontWeight={700} fill={tone(p.vram)} fontFamily={FONT}>{Math.round(p.vram)}%</text>
        </g>
      )}
      {p.temp != null && (
        <g {...pick("temp")}>
          <title>{`Temperature ${p.tempText}. Click to show it on the graph.`}</title>
          <rect x={744} y={330} width={120} height={70} fill="transparent" />
          <text x={840} y={354} textAnchor="end" fontSize={22} fontWeight={600} letterSpacing="3" fill="#7fa7e6" fontFamily={FONT}>TEMP</text>
          <text x={840} y={394} textAnchor="end" fontSize={40} fontWeight={700} fill={p.temp >= 90 ? "#ff6b6b" : p.temp >= 80 ? "#ffb347" : "#e2f1ff"} fontFamily={FONT}>{p.tempText}</text>
        </g>
      )}
    </svg>
  );
}
