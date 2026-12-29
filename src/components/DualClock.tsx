import { memo, type ReactNode } from "react";
import { clockFor, KENYA_ZONE, zoneDiffHours } from "@/lib/time";
import { useNow } from "@/lib/ticker";
import { ArrowLeftRight, ChevronDown, Globe } from "lucide-react";
import { ALL_ZONES, PLACES, dashClocks, gap, optionLabel, placeOf, setClock, type ClockPair } from "@/lib/dashClocks";
import { nexus, useNexus } from "@/store";
import { Card, cx } from "./ui";

export const ZoneClock = memo(function ZoneClock({ zone, label, flag, hour12, compact, dense, accent, picker }: { zone: string; label: string; picker?: ReactNode; flag: string; hour12: boolean; compact?: boolean; dense?: boolean; accent: string }) {
  const now = useNow();
  const c = clockFor(zone, now, hour12);
  if (compact) {
    return (
      <div className="flex items-baseline gap-1.5 min-w-0">
        <span className="text-[10px] font-semibold tracking-wider text-muted">{flag}</span>
        <span className="font-mono tabular text-[15px] font-semibold text-fg">{c.time}</span>
        {c.meridiem && <span className="text-[10px] text-muted">{c.meridiem}</span>}
        <span className="text-[10px] font-medium" style={{ color: accent }}>{c.abbr}</span>
      </div>
    );
  }
  if (dense) {
    // One slim line per zone: place, time and date side by side.
    return (
      <div className="relative overflow-hidden rounded-2xl glass px-5 py-3 flex-1 min-w-[260px] flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="absolute -right-10 -top-12 h-28 w-28 rounded-full blur-3xl opacity-40" style={{ background: accent }} />
        <div className="relative flex items-center gap-2 min-w-0">
          <span className="h-6 px-1.5 rounded-md text-[11px] font-bold tracking-wider flex items-center" style={{ color: accent, background: `color-mix(in oklab, ${accent} 16%, transparent)` }}>
            {flag}
          </span>
          <span className="text-sm font-semibold text-fg-2 truncate">{label}</span>
        </div>
        <div className="relative flex items-baseline gap-1.5">
          <span className="font-display tabular text-[32px] leading-none font-light tracking-tight text-fg">{c.time}</span>
          <span className="font-mono tabular text-sm text-muted">:{c.seconds}</span>
          {c.meridiem && <span className="text-xs font-semibold text-fg-2">{c.meridiem}</span>}
        </div>
        <div className="relative ml-auto text-right leading-tight">
          <div className="text-sm text-fg-2">{c.weekday}, {c.date}</div>
          <div className="text-[11px] font-mono text-muted" title={zone}>
            {c.abbr} · UTC{c.offset}{c.isDST ? " · daylight time" : ""}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="relative overflow-hidden rounded-2xl glass p-5 flex-1 min-w-[240px]">
      <div className="absolute -right-10 -top-10 h-36 w-36 rounded-full blur-3xl opacity-40" style={{ background: accent }} />
      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-6 px-1.5 rounded-md text-[11px] font-bold tracking-wider flex items-center" style={{ color: accent, background: `color-mix(in oklab, ${accent} 16%, transparent)` }}>
            {flag}
          </span>
          {picker ?? <span className="text-sm font-semibold text-fg-2">{label}</span>}
        </div>
        <span className="text-xs font-mono text-muted" title={`${zone} · UTC${c.offset}`}>
          {c.abbr} · UTC{c.offset}
        </span>
      </div>
      <div className="relative mt-3 flex items-baseline gap-2">
        <span className="font-display tabular text-[46px] leading-none font-light tracking-tight text-fg">{c.time}</span>
        <span className="font-mono tabular text-lg text-muted">:{c.seconds}</span>
        {c.meridiem && <span className="text-sm font-semibold text-fg-2 ml-1">{c.meridiem}</span>}
      </div>
      <div className="relative mt-2 text-sm text-fg-2">
        {c.weekday}, {c.date}
        {c.isDST && <span className="ml-2 text-[11px] text-muted">daylight time</span>}
      </div>
    </div>
  );
});

export function DualClock({ hour12, texasZone, compact, dense }: { hour12: boolean; texasZone: string; compact?: boolean; dense?: boolean }) {
  const now = useNow();
  const diff = zoneDiffHours(texasZone, KENYA_ZONE, now);
  const texasLabel = texasZone === "America/Denver" ? "Texas · El Paso" : "Texas";
  if (compact) {
    return (
      <div className="flex items-center gap-3">
        <ZoneClock zone={KENYA_ZONE} label="Kenya" flag="KE" hour12={hour12} compact accent="#22d3ee" />
        <span className="h-3 w-px bg-line-strong" />
        <ZoneClock zone={texasZone} label={texasLabel} flag="TX" hour12={hour12} compact accent="#a78bfa" />
      </div>
    );
  }
  return (
    <div className={cx("flex flex-wrap gap-4")}>
      <ZoneClock zone={KENYA_ZONE} label="Kenya · Nairobi" flag="KE" hour12={hour12} dense={dense} accent="#22d3ee" />
      <ZoneClock zone={texasZone} label={texasLabel} flag="TX" hour12={hour12} dense={dense} accent="#a78bfa" />
      <div className="sr-only">Kenya is {diff} hours ahead of Texas.</div>
    </div>
  );
}

/** The clock's place name, which opens the list of places. */
function PlacePicker({ zone, side, hour12, onPick }: { zone: string; side: "Left" | "Right"; hour12: boolean; onPick: (zone: string) => void }) {
  const now = useNow();
  const minute = Math.floor(now / 60_000) * 60_000;
  return (
    <span className="relative inline-flex items-center gap-1 rounded-lg px-1.5 h-7 -ml-1 text-sm font-semibold text-fg-2 hover:bg-hover hover:text-fg focus-within:ring-2 focus-within:ring-[var(--glow)]" title="Change what this clock shows">
      {placeOf(zone).name}
      <ChevronDown size={14} className="text-muted" />
      <PlaceSelect zone={zone} label={`${side} clock: place`} minute={minute} hour12={hour12} onPick={onPick} />
    </span>
  );
}

// Redrawn once a minute, not every second: an open list must not flicker.
const PlaceSelect = memo(function PlaceSelect({ zone, label, minute, hour12, onPick }: { zone: string; label: string; minute: number; hour12: boolean; onPick: (zone: string) => void }) {
  const others = ALL_ZONES.filter((z) => !PLACES.some((p) => p.zone === z));
  if (!PLACES.some((p) => p.zone === zone) && !others.includes(zone)) others.unshift(zone);
  return (
    <select aria-label={label} value={zone} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 w-full opacity-0 cursor-pointer [&_option]:bg-[var(--bg-2)] [&_optgroup]:bg-[var(--bg-2)] text-fg">
      <optgroup label="Often used">
        {PLACES.map((p) => <option key={p.zone} value={p.zone}>{optionLabel(p.zone, minute, hour12)}</option>)}
      </optgroup>
      <optgroup label="All other places">
        {others.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
      </optgroup>
    </select>
  );
}, (a, b) => a.zone === b.zone && a.label === b.label && a.minute === b.minute && a.hour12 === b.hour12);

const pickClock = (at: 0 | 1, zone: string) => {
  const s = nexus();
  void s.setSetting("dashClocks", setClock(dashClocks(s.settings.dashClocks, s.settings.texasZone), at, zone));
};

/** The dashboard's two clocks. Each place can be changed; choosing the other clock's place swaps them. */
export function DashboardClocks() {
  const now = useNow();
  const { saved, texasZone, hour12 } = useNexus((s) => ({ saved: s.settings.dashClocks, texasZone: s.settings.texasZone, hour12: s.settings.hour12 }));
  const pair: ClockPair = dashClocks(saved, texasZone);
  const diff = zoneDiffHours(pair[1], pair[0], now);
  const [a, b] = pair.map((z) => placeOf(z).name);
  const say = diff === 0 ? `${a} and ${b} have the same time` : `${a} is ${gap(diff)} ${diff > 0 ? "ahead of" : "behind"} ${b}`;
  return (
    <div className="relative flex flex-wrap gap-4">
      {pair.map((z, i) => (
        <ZoneClock key={i} zone={z} label={placeOf(z).name} flag={placeOf(z).tag} hour12={hour12} accent={i ? "#a78bfa" : "#22d3ee"} picker={<PlacePicker zone={z} side={i ? "Right" : "Left"} hour12={hour12} onPick={(v) => pickClock(i as 0 | 1, v)} />} />
      ))}
      <button type="button" onClick={() => pickClock(0, pair[1])} title={`Swap the two clocks. ${say}.`} aria-label="Swap the two clocks" className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-[var(--bg-2)] text-muted hover:text-accent shadow-lg">
        <ArrowLeftRight size={15} />
      </button>
      <div className="sr-only">{say}.</div>
    </div>
  );
}

function ZoneRow({ zone, label, flag, hour12, accent }: { zone: string; label: string; flag: string; hour12: boolean; accent: string }) {
  const now = useNow();
  const c = clockFor(zone, now, hour12);
  return (
    <div className="flex items-center gap-2.5 min-w-0" title={`${zone} · UTC${c.offset}${c.isDST ? " · daylight time" : ""}`}>
      <span className="h-6 w-8 shrink-0 rounded-md text-[11px] font-bold tracking-wider flex items-center justify-center" style={{ color: accent, background: `color-mix(in oklab, ${accent} 16%, transparent)` }}>
        {flag}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-fg-2 truncate leading-tight">{label}</div>
        <div className="text-[11px] text-muted truncate leading-tight">{c.weekday.slice(0, 3)}, {c.date.split(" ").slice(0, 2).join(" ")} · {c.abbr}</div>
      </div>
      <div className="flex items-baseline gap-1 shrink-0">
        <span className="font-display tabular text-[26px] leading-none font-light tracking-tight text-fg">{c.time}</span>
        <span className="font-mono tabular text-[11px] text-muted w-[22px]">:{c.seconds}</span>
        {c.meridiem && <span className="text-[11px] font-semibold text-fg-2">{c.meridiem}</span>}
      </div>
    </div>
  );
}

/** Kenya and Texas time together in one compact card, for the dashboard's overview row. */
export function WorldClockCard({ hour12, texasZone, className }: { hour12: boolean; texasZone: string; className?: string }) {
  const now = useNow();
  const diff = zoneDiffHours(texasZone, KENYA_ZONE, now);
  return (
    <Card className={cx("relative overflow-hidden flex flex-col min-w-0", className)}>
      <div className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full blur-3xl opacity-30 bg-cyan-400" />
      <div className="pointer-events-none absolute -left-10 -bottom-12 h-28 w-28 rounded-full blur-3xl opacity-25 bg-violet-400" />
      <div className="relative flex items-center justify-between gap-2 px-4 pt-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <Globe size={15} className="text-accent shrink-0" />
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-fg-2 truncate">World clock</h3>
        </div>
        <span className="text-[11px] text-muted whitespace-nowrap">Kenya is {Math.abs(diff)} h {diff >= 0 ? "ahead" : "behind"}</span>
      </div>
      <div className="relative flex-1 flex flex-col justify-center gap-2.5 px-4 pt-3 pb-4">
        <ZoneRow zone={KENYA_ZONE} label="Kenya · Nairobi" flag="KE" hour12={hour12} accent="#22d3ee" />
        <div className="h-px bg-line" />
        <ZoneRow zone={texasZone} label={texasZone === "America/Denver" ? "Texas · El Paso" : "Texas"} flag="TX" hour12={hour12} accent="#a78bfa" />
      </div>
    </Card>
  );
}
