import { useEffect, useRef } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Loader2, MonitorUp, Play, Plus } from "lucide-react";
import { nexus, useNexus } from "@/store";
import { useUI } from "@/store/ui";
import { Button, Card, CardHeader, IconButton, cx } from "./ui";
import { lookAtScreens, openScreens, stopOpening, useScreens } from "@/lib/screensRun";
import { unitsOf, type ScreenItem, type ScreenLayout } from "@/lib/screens";

/** A layout drawn small: its monitors side by side, with a block for each window. */
export function MiniScreens({ items, className }: { items: ScreenItem[]; className?: string }) {
  const screens = [...new Set(items.map((i) => i.monitor))].sort();
  return (
    <span aria-hidden className={cx("flex gap-1.5 w-full", className)}>
      {(screens.length ? screens : [""]).map((m) => (
        <span key={m} className="relative flex-1 rounded-md border border-line-strong bg-hover overflow-hidden">
          {unitsOf(items.filter((i) => i.monitor === m)).map((u) => {
            const z = u.items[0].zone;
            return (
              <span key={u.key} className="absolute p-[1.5px]" style={{ left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${z.w * 100}%`, height: `${z.h * 100}%` }}>
                <span className="flex gap-[2px] p-[2px] h-full w-full rounded-[3px] bg-[color-mix(in_oklab,var(--accent)_38%,var(--bg-2))] border border-[color-mix(in_oklab,var(--accent)_60%,transparent)]">
                  {u.items.length > 1 && u.items.slice(0, 6).map((i) => <span key={i.id} className="h-[3px] flex-1 max-w-3 rounded-full bg-white/80" />)}
                </span>
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

/** The saved layouts in one row that scrolls: with the wheel, the arrows, or by dragging its bar. */
export function LayoutStrip({ layouts, current, onPick, onOpen }: { layouts: ScreenLayout[]; current?: string | null; onPick: (l: ScreenLayout) => void; onOpen: (l: ScreenLayout) => void }) {
  const { open, running } = useScreens();
  const box = useRef<HTMLDivElement>(null);
  const go = (by: number) => box.current?.scrollBy({ left: by * 440, behavior: "smooth" });
  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || b.scrollWidth <= b.clientWidth) return;
      // at either end the page scrolls on
      if ((e.deltaY < 0 && b.scrollLeft <= 0) || (e.deltaY > 0 && b.scrollLeft + b.clientWidth >= b.scrollWidth - 1)) return;
      e.preventDefault();
      b.scrollLeft += e.deltaY;
    };
    b.addEventListener("wheel", wheel, { passive: false });
    return () => b.removeEventListener("wheel", wheel);
  }, []);
  useEffect(() => { box.current?.querySelector("[data-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [current, layouts.length]);
  return (
    <div className="flex items-center gap-1 min-w-0">
      {layouts.length > 3 && <IconButton label="Earlier layouts" size={30} onClick={() => go(-1)}><ChevronLeft size={16} /></IconButton>}
      <div ref={box} className="flex gap-3 overflow-x-auto py-1 px-0.5 min-w-0 flex-1 [scrollbar-width:thin]" role="list" aria-label="Saved layouts">
        {layouts.map((l) => {
          const up = l.items.filter((i) => open.includes(i.id)).length;
          const on = current === l.id;
          return (
            <div key={l.id} role="listitem" data-current={on || undefined} className={cx("w-[204px] shrink-0 rounded-2xl border p-2.5 flex flex-col gap-2 transition", on ? "border-accent bg-[color-mix(in_oklab,var(--accent)_10%,transparent)]" : "border-line hover:border-line-strong hover:bg-hover")}>
              <button type="button" aria-pressed={current !== undefined ? on : undefined} onClick={() => onPick(l)} title={l.items.map((i) => i.label).join("\n") || "Empty"} className="flex flex-col gap-2 text-left min-w-0">
                <MiniScreens items={l.items} className="h-[62px]" />
                <span className="min-w-0 w-full"><span className="block text-sm font-semibold truncate">{l.name}</span><span className={cx("block text-[11px]", up ? "text-success" : "text-muted")}>{up ? `${up} of ${l.items.length} open` : `${l.items.length} window${l.items.length === 1 ? "" : "s"}`}</span></span>
              </button>
              {running === l.id
                ? <Button size="sm" variant="primary" icon={<Loader2 size={13} className="animate-spin" />} onClick={stopOpening}>Stop</Button>
                : <Button size="sm" variant={on ? "primary" : "soft"} icon={<Play size={13} />} disabled={!l.items.length || running != null} onClick={() => onOpen(l)} aria-label={`Open ${l.name}`}>Open</Button>}
            </div>
          );
        })}
      </div>
      {layouts.length > 3 && <IconButton label="More layouts" size={30} onClick={() => go(1)}><ChevronRight size={16} /></IconButton>}
    </div>
  );
}

/** Screens on the Dashboard: every saved layout, one click away. It took the place of the entry in the side menu. */
export function ScreensCard() {
  const layouts = useNexus((s) => s.settings.screenLayouts);
  const show = (id: string | null) => { useScreens.setState({ current: id }); useUI.getState().setView("screens"); };
  useEffect(() => {
    if (!layouts.length) return;
    const look = () => void (document.visibilityState === "visible" && lookAtScreens(layouts).catch(() => {}));
    look();
    const t = setInterval(look, 8000);
    return () => clearInterval(t);
  }, [layouts]);
  const open = async (l: ScreenLayout) => {
    if (await openScreens(l, l.items)) return;
    const bad = l.items.filter((i) => useScreens.getState().notes[i.id]?.status === "failed");
    if (bad.length) nexus().toast({ kind: "error", title: `${bad.length} of ${l.items.length} did not open`, body: useScreens.getState().notes[bad[0].id]?.note ?? undefined, action: { label: "Show", run: () => show(l.id) }, ttl: 12_000 });
  };
  return (
    <Card>
      <CardHeader title="Screens" icon={<MonitorUp size={16} />} subtitle={layouts.length ? undefined : "Open the windows you work with together, each in its place"} right={<Button size="sm" variant="ghost" icon={layouts.length ? <ArrowRight size={13} /> : <Plus size={13} />} onClick={() => show(null)}>{layouts.length ? "Arrange" : "Make a layout"}</Button>} />
      {layouts.length > 0 && <div className="px-4 pb-4"><LayoutStrip layouts={layouts} onPick={(l) => show(l.id)} onOpen={(l) => void open(l)} /></div>}
    </Card>
  );
}
