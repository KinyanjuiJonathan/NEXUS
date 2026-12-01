import { useState } from "react";
import { Cpu } from "lucide-react";
import type { PerfMetric } from "@/data/types";
import { useNexus } from "@/store";
import { native } from "@/lib/platform";
import { LEVEL_COLOR, LEVEL_LABEL, availableMetrics, formatMetric, metricValue, usePerf, usePerfHistory, useUsageLevel, type UsageLevel } from "@/lib/perf";
import { formatBytes } from "@/lib/overlayGeometry";
import { PerfGraph } from "./PerfGraph";
import { Card, cx } from "./ui";

/** Each dial's share of the cluster's width, and the size it is drawn for. */
const WEIGHT: Partial<Record<PerfMetric, number>> = { temp: 0.66, ram: 0.88, cpu: 1.2, gpu: 0.88, vram: 0.66 };
const SIZE: Partial<Record<PerfMetric, number>> = { temp: 96, ram: 136, cpu: 184, gpu: 136, vram: 96 };
import { Gauge } from "./Gauge";

/**
 * Dashboard card with the same live figures as the floating overlay. Both
 * windows read one shared native sample, so the numbers always agree.
 */
export function SystemMonitor() {
  const { on, unit, thresholds } = useNexus((s) => ({ on: s.settings.dashboardPerf, unit: s.settings.tempUnit, thresholds: s.settings.perfThresholds }));
  const available = native || import.meta.env.DEV;
  const snap = usePerf(on && available);
  const history = usePerfHistory();
  const [metric, setMetric] = useState<PerfMetric>("cpu");
  const cpuLevel = useUsageLevel(snap?.cpu, thresholds.cpu);
  // RAM, GPU and VRAM use the same green / yellow / red levels as the CPU.
  const levels: Partial<Record<PerfMetric, UsageLevel | null>> = {
    cpu: cpuLevel,
    ram: useUsageLevel(metricValue(snap, "ram"), thresholds.cpu),
    gpu: useUsageLevel(metricValue(snap, "gpu"), thresholds.cpu),
    vram: useUsageLevel(metricValue(snap, "vram"), thresholds.cpu),
  };
  if (!on || !available) return null;
  const metrics = availableMetrics(snap, false, true);
  const shown = metrics.includes(metric) ? metric : "cpu";
  const v = (m: PerfMetric) => metricValue(snap, m);
  const hot = (m: PerfMetric) => (v(m) ?? 0) >= 90;
  const subs: Partial<Record<PerfMetric, string | undefined>> = {
    cpu: cpuLevel ? LEVEL_LABEL[cpuLevel] : "all cores",
    ram: snap ? `${formatBytes(snap.ramUsed).replace(" GB", "")} / ${formatBytes(snap.ramTotal)}` : undefined,
    gpu: snap?.gpuName ?? undefined,
    vram: snap?.vramUsed != null ? `${formatBytes(snap.vramUsed).replace(" GB", "")} / ${formatBytes(snap.vramTotal)}` : undefined,
    temp: snap?.gpuTemp != null ? "GPU" : "CPU",
  };
  const tone = (m: PerfMetric) => (levels[m] ? LEVEL_COLOR[levels[m]!] : hot(m) ? "#f59e0b" : "#38bdf8");
  const t = thresholds.cpu;
  const pct = (step: number) => Array.from({ length: 100 / step + 1 }, (_, i) => ({ at: i * step, text: String(i * step) }));
  const gauge = (m: PerfMetric, size: number) => {
    const common = { size, active: m === shown, onClick: () => setMetric(m), title: `Show ${m === "temp" ? "temperature" : m.toUpperCase()} on the graph` };
    switch (m) {
      case "cpu":
        // the rev counter: 0–10, read as tens of percent, red from the "high" level
        return <Gauge key={m} {...common} label="CPU" value={v(m)} min={0} max={100} warn={t.elevated} red={t.high} marks={Array.from({ length: 11 }, (_, i) => ({ at: i * 10, text: String(i) }))} ticks={1} scaleNote="×10 %" readout={formatMetric(v(m), m, unit)} sub={subs.cpu} tone={tone(m)} />;
      case "ram":
      case "gpu":
        return <Gauge key={m} {...common} label={m.toUpperCase()} value={v(m)} min={0} max={100} warn={t.elevated} red={t.high} marks={pct(20)} ticks={3} readout={formatMetric(v(m), m, unit)} sub={subs[m]} tone={tone(m)} />;
      case "vram":
        return <Gauge key={m} {...common} label="VRAM" value={v(m)} min={0} max={100} warn={t.elevated} red={t.high} marks={[{ at: 0, text: "0" }, { at: 50, text: "½" }, { at: 100, text: "1" }]} ticks={3} readout={formatMetric(v(m), m, unit)} sub={subs.vram} tone={tone(m)} />;
      case "temp": {
        // like a car's temperature gauge: cold to hot
        const c = v(m);
        return <Gauge key={m} {...common} label="TEMP" value={c} min={30} max={100} warn={80} red={90} marks={[{ at: 30, text: "C" }, { at: 65, text: "" }, { at: 100, text: "H" }]} ticks={3} readout={formatMetric(c, m, unit)} sub={subs.temp} tone={c == null ? "#38bdf8" : c >= 90 ? "#ef4444" : c >= 80 ? "#eab308" : "#38bdf8"} />;
      }
      default:
        return null;
    }
  };
  // small gauges at the ends, the rev counter in the middle
  const order = (["temp", "ram", "cpu", "gpu", "vram"] as PerfMetric[]).filter((m) => metrics.includes(m));
  return (
    <Card>
      {/* The instrument cluster on the left; the graph of the chosen gauge on the right, at the cluster's height. */}
      <div className="px-4 pt-3.5 pb-4 flex flex-col gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu size={15} className="text-accent shrink-0" />
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-fg-2 whitespace-nowrap">System monitor</h3>
          <span className="text-[11px] text-muted truncate">live · click a gauge to graph it</span>
        </div>
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center">
          {/* one row whatever the width: each dial takes its share of the cluster, the rev counter the largest */}
          <div className="cluster rounded-2xl px-3 py-3 grid items-center gap-1 min-w-0 justify-items-center" style={{ gridTemplateColumns: order.map((m) => `minmax(0, ${WEIGHT[m]}fr)`).join(" ") }}>
            {order.map((m) => (
              <div key={m} className={cx("w-full flex justify-center", (m === "temp" || m === "vram") && "self-end")}>
                {gauge(m, SIZE[m] ?? 120)}
              </div>
            ))}
          </div>
          <PerfGraph history={history} metric={shown} metrics={metrics} onMetric={setMetric} unit={unit} height={168} thresholds={thresholds} />
        </div>
      </div>
    </Card>
  );
}
