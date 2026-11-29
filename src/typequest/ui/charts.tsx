import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * Small charts drawn as SVG: a line chart and a bar chart that answer to the
 * pointer (the value under it is read out), and a sparkline. They size
 * themselves to the box they are put in.
 */

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export interface Series {
  name: string;
  color: string;
  /** One value per label; null where there is nothing to show. */
  values: (number | null)[];
  unit?: string;
  /** Scale this series on its own axis (0 to 100), drawn dashed. */
  percent?: boolean;
}

const nice = (max: number) => {
  if (max <= 0) return 10;
  const pow = 10 ** Math.floor(Math.log10(max));
  const n = max / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
};

const fmt = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en") : (Math.round(v * 10) / 10).toString());

export function LineChart({ series, labels, height = 190, yMax, area = true, empty }: { series: Series[]; labels: string[]; height?: number; yMax?: number; area?: boolean; empty?: ReactNode }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;
  const pad = { l: 34, r: 12, t: 10, b: 22 };
  const w = Math.max(10, width - pad.l - pad.r);
  const h = height - pad.t - pad.b;
  const main = series.filter((s) => !s.percent);
  const top = nice(yMax ?? Math.max(1, ...main.flatMap((s) => s.values.filter((v): v is number => v != null))) * 1.08);
  const x = (i: number) => pad.l + (n <= 1 ? w / 2 : (i / (n - 1)) * w);
  const y = (v: number, percent?: boolean) => pad.t + h - (Math.max(0, Math.min(percent ? 100 : top, v)) / (percent ? 100 : top)) * h;
  const has = series.some((s) => s.values.some((v) => v != null));

  const path = (s: Series) => {
    let d = "";
    let pen = false;
    s.values.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v, s.percent).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const areaPath = (s: Series) => {
    const pts = s.values.map((v, i) => (v == null ? null : [x(i), y(v, s.percent)] as const)).filter((p): p is readonly [number, number] => !!p);
    if (pts.length < 2) return "";
    return `M${pts[0][0]} ${pad.t + h}${pts.map(([px, py]) => `L${px.toFixed(1)} ${py.toFixed(1)}`).join("")}L${pts[pts.length - 1][0]} ${pad.t + h}Z`;
  };

  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 64))));
  const tipLeft = hover != null ? Math.min(Math.max(8, x(hover) + 12), Math.max(8, width - 170)) : 0;

  return (
    <div ref={ref} className="relative select-none" style={{ height }}>
      {!has && empty ? (
        <div className="absolute inset-0 flex items-center justify-center text-sm tq-dim">{empty}</div>
      ) : (
        width > 0 && (
          <svg
            width={width}
            height={height}
            onMouseMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              const rel = (e.clientX - box.left - pad.l) / w;
              setHover(Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1)))));
            }}
            onMouseLeave={() => setHover(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((f) => (
              <g key={f}>
                <line x1={pad.l} x2={pad.l + w} y1={pad.t + h - f * h} y2={pad.t + h - f * h} stroke="var(--tq-line)" strokeDasharray={f === 0 ? undefined : "3 5"} />
                <text x={pad.l - 6} y={pad.t + h - f * h + 3.5} textAnchor="end" fontSize="10" fill="var(--tq-dim)" fontFamily="var(--tq-display)">
                  {fmt(top * f)}
                </text>
              </g>
            ))}
            {labels.map((l, i) =>
              i % step === 0 || i === n - 1 ? (
                <text key={i} x={x(i)} y={height - 5} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="10" fill="var(--tq-dim)" fontFamily="var(--tq-display)">
                  {i === n - 1 && i % step !== 0 && n > 3 ? "" : l}
                </text>
              ) : null,
            )}
            {series.map((s, si) => (
              <g key={s.name}>
                {area && !s.percent && si === 0 && <path d={areaPath(s)} fill={s.color} opacity={0.13} />}
                <path d={path(s)} fill="none" stroke={s.color} strokeWidth={s.percent ? 1.6 : 2.2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.percent ? "5 4" : undefined} />
                {n <= 40 && s.values.map((v, i) => (v == null ? null : <circle key={i} cx={x(i)} cy={y(v, s.percent)} r={hover === i ? 4 : 2.2} fill={s.color} />))}
              </g>
            ))}
            {hover != null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + h} stroke="var(--tq-line2)" />}
          </svg>
        )
      )}
      {hover != null && has && (
        <div className="absolute top-1 pointer-events-none rounded-lg px-2.5 py-1.5 text-[11.5px]" style={{ left: tipLeft, background: "color-mix(in oklab, var(--tq-bg) 92%, transparent)", border: "1px solid var(--tq-line2)", minWidth: 120 }}>
          <div className="tq-display font-semibold" style={{ color: "var(--tq-ink2)" }}>{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 tq-dim">
                <i className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.name}
              </span>
              <span className="tq-num font-semibold">{s.values[hover] == null ? "–" : `${fmt(s.values[hover]!)}${s.unit ?? ""}`}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BarChart({ values, labels, color = "var(--tq-a)", height = 150, unit = "", goal, empty }: { values: number[]; labels: string[]; color?: string; height?: number; unit?: string; goal?: number; empty?: ReactNode }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = values.length;
  const pad = { l: 30, r: 8, t: 10, b: 20 };
  const w = Math.max(10, width - pad.l - pad.r);
  const h = height - pad.t - pad.b;
  const top = nice(Math.max(goal ?? 0, ...values, 1) * 1.05);
  const slot = w / Math.max(1, n);
  const bw = Math.max(2, Math.min(26, slot * 0.68));
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 52))));
  const has = values.some((v) => v > 0);
  return (
    <div ref={ref} className="relative select-none" style={{ height }}>
      {!has && empty ? (
        <div className="absolute inset-0 flex items-center justify-center text-sm tq-dim">{empty}</div>
      ) : (
        width > 0 && (
          <svg width={width} height={height} onMouseLeave={() => setHover(null)}>
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1={pad.l} x2={pad.l + w} y1={pad.t + h - f * h} y2={pad.t + h - f * h} stroke="var(--tq-line)" strokeDasharray={f === 0 ? undefined : "3 5"} />
                <text x={pad.l - 6} y={pad.t + h - f * h + 3.5} textAnchor="end" fontSize="10" fill="var(--tq-dim)" fontFamily="var(--tq-display)">
                  {fmt(top * f)}
                </text>
              </g>
            ))}
            {goal != null && goal > 0 && <line x1={pad.l} x2={pad.l + w} y1={pad.t + h - (goal / top) * h} y2={pad.t + h - (goal / top) * h} stroke="var(--tq-gold)" strokeDasharray="6 4" opacity={0.8} />}
            {values.map((v, i) => {
              const bh = (Math.min(top, Math.max(0, v)) / top) * h;
              const cx = pad.l + slot * i + slot / 2;
              return (
                <g key={i} onMouseEnter={() => setHover(i)}>
                  <rect x={pad.l + slot * i} y={pad.t} width={slot} height={h} fill="transparent" />
                  <rect x={cx - bw / 2} y={pad.t + h - bh} width={bw} height={Math.max(v > 0 ? 2 : 0, bh)} rx={Math.min(4, bw / 2)} fill={goal != null && v >= goal ? "var(--tq-ok)" : color} opacity={hover == null || hover === i ? 1 : 0.5} />
                  {(i % step === 0 || i === n - 1) && (
                    <text x={cx} y={height - 5} textAnchor="middle" fontSize="10" fill="var(--tq-dim)" fontFamily="var(--tq-display)">
                      {i === n - 1 && i % step !== 0 && n > 4 ? "" : labels[i]}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )
      )}
      {hover != null && has && (
        <div className="absolute top-0 pointer-events-none rounded-lg px-2.5 py-1 text-[11.5px]" style={{ left: Math.min(Math.max(4, pad.l + slot * hover + slot / 2 - 40), Math.max(4, width - 110)), background: "color-mix(in oklab, var(--tq-bg) 92%, transparent)", border: "1px solid var(--tq-line2)" }}>
          <span className="tq-dim">{labels[hover]}</span> <span className="tq-num font-semibold ml-1">{fmt(values[hover])}{unit}</span>
        </div>
      )}
    </div>
  );
}

export function Sparkline({ values, color = "var(--tq-a)", width = 120, height = 34 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * (width - 4) + 2).toFixed(1)},${(height - 3 - ((v - min) / span) * (height - 6)).toFixed(1)}`);
  return (
    <svg width={width} height={height} aria-hidden>
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1].split(",")[0]} cy={pts[pts.length - 1].split(",")[1]} r="2.6" fill={color} />
    </svg>
  );
}

/** A number that counts up to its value when it appears. */
export function CountUp({ value, ms = 700, decimals = 0 }: { value: number; ms?: number; decimals?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let raf = 0;
    const from = performance.now();
    const tick = (t: number) => {
      const f = Math.min(1, (t - from) / ms);
      setShown(value * (1 - (1 - f) ** 3));
      if (f < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{shown.toFixed(decimals)}</>;
}
