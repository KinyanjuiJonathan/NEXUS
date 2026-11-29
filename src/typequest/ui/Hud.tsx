import { useEffect, useState, type ReactNode } from "react";
import { Flame } from "lucide-react";
import { comboInfo } from "../core/progression";
import type { Collector } from "../core/stats";
import { cx } from "./kit";

/** Speed, accuracy and combo while typing. It reads the figures a few times a second, never on every key. */
export function useLive(collector: Collector, active: boolean, everyMs = 150) {
  const [live, setLive] = useState(() => collector.live(performance.now()));
  useEffect(() => {
    setLive(collector.live(performance.now()));
    if (!active) return;
    const iv = setInterval(() => setLive(collector.live(performance.now())), everyMs);
    return () => clearInterval(iv);
  }, [collector, active, everyMs]);
  return live;
}

export function HudFigure({ label, value, unit, tone, className }: { label: string; value: ReactNode; unit?: string; tone?: string; className?: string }) {
  return (
    <div className={cx("flex flex-col items-center min-w-[72px]", className)}>
      <span className="tq-num text-[28px] font-semibold leading-none" style={{ color: tone }}>
        {value}
        {unit && <span className="text-[13px] tq-dim ml-0.5">{unit}</span>}
      </span>
      <span className="tq-label mt-1.5">{label}</span>
    </div>
  );
}

export function ComboMeter({ combo, compact }: { combo: number; compact?: boolean }) {
  const info = comboInfo(combo);
  const hot = info.tier > 0;
  return (
    <div className={cx("flex items-center gap-2", compact ? "min-w-[90px]" : "min-w-[150px]")} title="Consecutive correct keys. A mistake starts it again.">
      <span className={cx("inline-flex items-center justify-center h-9 w-9 rounded-xl", hot && "tq-pulse")} style={{ color: hot ? "#04121a" : "var(--tq-dim)", background: hot ? "linear-gradient(135deg, var(--tq-gold), #fb923c)" : "var(--tq-raise)" }}>
        <Flame size={18} />
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <span className="tq-num font-semibold text-[15px]">{combo}</span>
          <span className="tq-num text-[12px] font-semibold" style={{ color: hot ? "var(--tq-gold)" : "var(--tq-dim)" }}>x{info.mult}</span>
        </div>
        <div className="tq-bar mt-1" style={{ height: 4 }}>
          <i style={{ width: `${info.progress * 100}%`, background: "linear-gradient(90deg, var(--tq-gold), #fb923c)" }} />
        </div>
      </div>
    </div>
  );
}

/** The standard row: speed, accuracy, combo. */
export function Hud({ collector, active, extra, className }: { collector: Collector; active: boolean; extra?: ReactNode; className?: string }) {
  const live = useLive(collector, active);
  return (
    <div className={cx("flex items-center justify-center gap-6 flex-wrap", className)}>
      <HudFigure label="Speed" value={Math.round(live.wpm)} unit="wpm" tone="var(--tq-a)" />
      <HudFigure label="Accuracy" value={live.accuracy.toFixed(live.accuracy >= 99.95 ? 0 : 1)} unit="%" tone={live.accuracy >= 97 ? "var(--tq-ok)" : live.accuracy >= 92 ? "var(--tq-gold)" : "var(--tq-bad)"} />
      <ComboMeter combo={live.combo} />
      {extra}
    </div>
  );
}
