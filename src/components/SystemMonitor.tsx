import { useState } from "react";
import type { PerfMetric } from "@/data/types";
import { useNexus } from "@/store";
import { native } from "@/lib/platform";
import { LEVEL_LABEL, availableMetrics, formatMetric, metricValue, usePerf, usePerfHistory, useUsageLevel } from "@/lib/perf";
import { formatBytes } from "@/lib/overlayGeometry";
import { PerfGraph } from "./PerfGraph";
import { Card } from "./ui";

import { Cluster } from "./Cluster";
import { useNow } from "@/lib/ticker";
import { formatTime } from "@/lib/time";

/**
 * Dashboard card with the same live figures as the floating overlay. Both
 * windows read one shared native sample, so the numbers always agree.
 */
export function SystemMonitor() {
  const { on, unit, thresholds, zone, hour12 } = useNexus((s) => ({ on: s.settings.dashboardPerf, unit: s.settings.tempUnit, thresholds: s.settings.perfThresholds, zone: s.settings.homeZone, hour12: s.settings.hour12 }));
  const now = useNow();
  const available = native || import.meta.env.DEV;
  const snap = usePerf(on && available);
  const history = usePerfHistory();
  const [metric, setMetric] = useState<PerfMetric>("cpu");
  const cpuLevel = useUsageLevel(snap?.cpu, thresholds.cpu);
  if (!on || !available) return null;
  const metrics = availableMetrics(snap, false, true);
  const shown = metrics.includes(metric) ? metric : "cpu";
  const v = (m: PerfMetric) => metricValue(snap, m);
  const subs: Partial<Record<PerfMetric, string | undefined>> = {
    cpu: cpuLevel ? LEVEL_LABEL[cpuLevel] : "all cores",
    ram: snap ? `${formatBytes(snap.ramUsed).replace(" GB", "")} / ${formatBytes(snap.ramTotal)}` : undefined,
    gpu: snap?.gpuName ?? undefined,
    vram: snap?.vramUsed != null ? `${formatBytes(snap.vramUsed).replace(" GB", "")} / ${formatBytes(snap.vramTotal)}` : undefined,
    temp: snap?.gpuTemp != null ? "GPU" : "CPU",
  };
  const t = thresholds.cpu;
  const loadText = `${(cpuLevel ? LEVEL_LABEL[cpuLevel] : "Normal").toUpperCase()} LOAD`;
  return (
    <Card>
      {/* The instrument cluster on the left; the graph of the chosen reading beside it. Compact, so the card is in view without scrolling. */}
      <div className="p-2.5 grid gap-2.5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center">
        <div className="min-w-0 flex justify-center" title="System monitor: live readings, the same as the floating overlay">
          <div className="w-full" style={{ maxWidth: 440 }}>
            <Cluster
              cpu={v("cpu")}
              ram={v("ram")}
              gpu={metrics.includes("gpu") ? v("gpu") : null}
              vram={metrics.includes("vram") ? v("vram") : null}
              temp={metrics.includes("temp") ? v("temp") : null}
              ramDetail={subs.ram}
              tempText={formatMetric(v("temp"), "temp", unit)}
              loadText={loadText}
              time={formatTime(now, zone, hour12)}
              warn={t.elevated}
              red={t.high}
              selected={shown}
              onSelect={(m) => setMetric(m)}
            />
          </div>
        </div>
        <PerfGraph history={history} metric={shown} metrics={metrics} onMetric={setMetric} unit={unit} height={96} thresholds={thresholds} />
      </div>
    </Card>
  );
}
