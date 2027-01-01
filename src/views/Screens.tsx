import { useCallback, useEffect, useRef, useState } from "react";
import { AppWindow, Check, Eye, Globe, Layers, LayoutGrid, Loader2, MonitorUp, Play, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import { nexus, useNexus } from "@/store";
import { Button, Card, EmptyState, Field, IconButton, Input, Modal, Segmented, Select, cx } from "@/components/ui";
import {
  FULL, ZONES, fillIds, freePlace, fromWindow, itemProblem, joinTabs, listComputers, listMonitors, listOpen, listWindows, monitorOf, openItem, programName, putAway, showBar, snapZone, spread, tidyGroups, unitsOf, zoneName,
  type Monitor, type OpenResult, type OpenWindow, type ScreenItem, type ScreenKind, type RustDeskInfo, type ScreenLayout, type Unit, type Zone,
} from "@/lib/screens";
import { native } from "@/lib/platform";

const KIND: Record<ScreenKind, { label: string; color: string; icon: React.ReactNode }> = {
  app: { label: "Program", color: "#38bdf8", icon: <AppWindow size={13} /> },
  rustdesk: { label: "RustDesk", color: "#2dd4bf", icon: <MonitorUp size={13} /> },
  site: { label: "Website", color: "#a78bfa", icon: <Globe size={13} /> },
};
const newId = () => crypto.randomUUID();
const save = (list: ScreenLayout[]) => nexus().setSetting("screenLayouts", list);
/** "Ann, Studio and 2 more" */
const unitName = (u: Unit) => u.items.map((i) => i.label.split("@")[0]).slice(0, 2).join(", ") + (u.items.length > 2 ? ` and ${u.items.length - 2} more` : "");
const problemText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A text field that saves when it is left, not on every key. */
function Text({ value, onSave, ...rest }: { value: string; onSave: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const done = () => v.trim() !== value && onSave(v.trim());
  return <Input {...rest} value={v} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} />;
}

/** The monitors as they stand on the desk, with a card for each window. Drag a card to its place. */
function Stage({ monitors, items, open, busy, picked, onPick, onPlace }: { monitors: Monitor[]; items: ScreenItem[]; open: string[]; busy: string | null; picked: string | null; onPick: (id: string) => void; onPlace: (id: string, monitor: string, zone: Zone) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; monitor: string; zone: Zone; moved: boolean } | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const left = Math.min(...monitors.map((m) => m.x));
  const top = Math.min(...monitors.map((m) => m.y));
  const width = Math.max(...monitors.map((m) => m.x + m.w)) - left;
  const height = Math.max(...monitors.map((m) => m.y + m.h)) - top;
  const pc = (n: number, of: number) => `${(n / of) * 100}%`;

  const move = (id: string, e: React.PointerEvent) => {
    const f = from.current;
    if (!f || (!drag && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 6)) return;
    const r = box.current!.getBoundingClientRect();
    const [x, y] = [left + ((e.clientX - r.left) / r.width) * width, top + ((e.clientY - r.top) / r.height) * height];
    const m = monitors.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    if (m) setDrag({ id, monitor: m.name, zone: snapZone((x - m.x) / m.w, (y - m.y) / m.h), moved: true });
  };
  const end = (id: string) => {
    from.current = null;
    if (drag) onPlace(id, drag.monitor, drag.zone);
    else onPick(id);
    setDrag(null);
  };

  return (
    <div ref={box} className="relative w-full mx-auto touch-none" style={{ aspectRatio: `${width} / ${height}`, maxWidth: `calc(46vh * ${width / height})` }}>
      {monitors.map((m, i) => {
        const mine = unitsOf(items).filter((u) => monitorOf(u.items[0], monitors)?.name === m.name);
        return (
          <div key={m.name} className="absolute p-1.5" style={{ left: pc(m.x - left, width), top: pc(m.y - top, height), width: pc(m.w, width), height: pc(m.h, height) }}>
            <span className="absolute inset-x-0 bottom-0 h-5 flex items-center justify-center text-[11px] text-muted select-none pointer-events-none truncate"><b className="text-fg-2 mr-1.5">Screen {i + 1}</b> {m.primary ? "main · " : ""}{m.w} × {m.h}</span>
            <div className="sc-monitor relative h-[calc(100%-26px)]" aria-label={`Screen ${i + 1}`}>
              {drag?.monitor === m.name && <span className="sc-target" style={{ left: pc(drag.zone.x, 1), top: pc(drag.zone.y, 1), width: pc(drag.zone.w, 1), height: pc(drag.zone.h, 1) }} />}
              {mine.map((u, k) => {
                const it = u.items[0];
                const tabs = u.items.length > 1;
                // windows that share a place are fanned out a little, so each can be seen
                const same = mine.slice(0, k).filter(({ items: [o] }) => (["x", "y", "w", "h"] as const).every((d) => Math.abs(o.zone[d] - it.zone[d]) < 0.03)).length;
                const up = u.items.filter((x) => open.includes(x.id)).length;
                const isOpen = up > 0;
                const on = u.items.some((x) => x.id === picked);
                const opening = u.items.some((x) => x.id === busy);
                return (
                  <div key={it.id} className="absolute p-1" style={{ left: pc(it.zone.x, 1), top: pc(it.zone.y, 1), width: pc(it.zone.w, 1), height: pc(it.zone.h, 1), transform: same ? `translate(${same * 12}px, ${same * 14}px)` : undefined, zIndex: 1 + Math.round((1 - it.zone.w * it.zone.h) * 10) + same }}>
                    <button
                      type="button"
                      onPointerDown={(e) => { if (e.button !== 0) return; from.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
                      onPointerMove={(e) => move(it.id, e)}
                      onPointerUp={() => end(it.id)}
                      onPointerCancel={() => { from.current = null; setDrag(null); }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(it.id); } }}
                      aria-pressed={on}
                      title={`${u.items.map((x) => x.label).join("\n")}\n${zoneName(it.zone)}`}
                      className={cx("cb-card !mb-0 w-full h-[calc(100%-5px)] flex flex-col items-start justify-between text-left overflow-hidden", isOpen && "cb-live", on && "!outline-2 !outline-white/80 !outline-solid", drag?.id === it.id && "opacity-60")}
                      style={{ ["--c" as string]: u.items.some(itemProblem) ? "var(--danger)" : KIND[it.kind].color }}
                    >
                      {tabs ? (
                        <span className="flex flex-wrap gap-1 max-w-full min-w-0 max-h-[calc(100%-18px)] overflow-hidden">
                          {u.items.map((x) => <span key={x.id} className={cx("max-w-full truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold bg-black/25", open.includes(x.id) && "ring-1 ring-white/50")}>{x.label}</span>)}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 max-w-full min-w-0 text-[12px] font-semibold">{KIND[it.kind].icon}<span className="truncate">{it.label}</span></span>
                      )}
                      <span className="text-[10px] text-fg-2 truncate max-w-full flex items-center gap-1">{opening ? <><Loader2 size={10} className="animate-spin" /> Opening</> : isOpen ? <><Check size={10} strokeWidth={3} /> {tabs ? `${up} of ${u.items.length} open` : "Open"}</> : tabs ? `${u.items.length} tabs · ${zoneName(it.zone)}` : zoneName(it.zone)}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AddWindow({ monitors, info, have, onClose, onAdd }: { monitors: Monitor[]; info: RustDeskInfo | null; /** IDs already in the layout. */ have: string[]; onClose: () => void; onAdd: (items: ScreenItem[], /** They keep the place they have. */ placed: boolean) => void }) {
  const [tab, setTab] = useState<"now" | "rustdesk" | "site">(native ? "now" : "rustdesk");
  const [wins, setWins] = useState<OpenWindow[] | null>(null);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [find, setFind] = useState("");
  const [together, setTogether] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { listWindows().then(setWins, (e) => { setWins([]); setError(problemText(e)); }); }, []);
  const main = monitors.find((m) => m.primary) ?? monitors[0];
  const typed: ScreenItem = { id: newId(), kind: tab === "site" ? "site" : "rustdesk", label: name.trim() || (tab === "site" ? target.replace(/^https?:\/\/(www\.)?/, "").split("/")[0] : `RustDesk ${target}`), program: "", args: "", target: target.trim(), monitor: main?.name ?? "", zone: FULL, group: "" };
  const known = (info?.computers ?? []).filter((c) => `${c.name} ${c.id}`.toLowerCase().includes(find.trim().toLowerCase()));
  const wrong = tab === "now" ? null : itemProblem(typed);
  const add = () => {
    if (tab === "now") onAdd([...chosen].map((i) => fromWindow(wins![i], newId(), info?.computers)), true);
    else if (tab === "rustdesk" && ids.length) {
      const group = together && ids.length > 1 ? newId() : "";
      onAdd(ids.map((id) => ({ ...typed, id: newId(), label: info!.computers.find((c) => c.id === id)?.name ?? id, target: id, group })), false);
    }
    else if (wrong) return setError(wrong);
    else onAdd([typed], false);
  };
  return (
    <Modal open onClose={onClose} title="Add a window" icon={<Plus size={18} />} width={540} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={tab === "now" ? !chosen.size : !target.trim() && !(tab === "rustdesk" && ids.length)} onClick={add}>{tab === "now" && chosen.size > 1 ? `Add ${chosen.size} windows` : tab === "rustdesk" && ids.length > 1 ? `Add ${ids.length} computers` : "Add"}</Button></>}>
      <div className="flex flex-col gap-3">
        <Segmented value={tab} onChange={(t) => { setTab(t); setError(null); }} options={[{ value: "now", label: "Open now" }, { value: "rustdesk", label: "RustDesk" }, { value: "site", label: "Website" }]} />
        {tab === "now" ? (
          wins == null ? <p className="text-sm text-muted">Looking at your windows…</p> : wins.length === 0 ? <p className="text-sm text-muted">{native ? "No other window is open. Open the programs you want first." : "Your open windows are listed here in the NEXUS app on Windows."}</p> : (
            <div className="flex flex-col gap-1 max-h-[320px] overflow-y-auto scroll-y pr-1">
              <p className="text-xs text-muted mb-1">Each keeps the place it has now. You can move it afterwards.</p>
              {wins.map((w, i) => (
                <label key={i} className={cx("flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm cursor-pointer hover:bg-hover", chosen.has(i) && "bg-hover")}>
                  <input type="checkbox" className="accent-[var(--accent)]" checked={chosen.has(i)} onChange={() => { const n = new Set(chosen); if (!n.delete(i)) n.add(i); setChosen(n); }} />
                  <span className="min-w-0"><span className="block truncate">{w.title}</span><span className="block text-[11px] text-muted">{programName(w.program)}</span></span>
                </label>
              ))}
            </div>
          )
        ) : (
          <>
            {tab === "rustdesk" && (info?.computers.length ?? 0) > 0 && (
              <div className="flex flex-col gap-2">
                {info!.computers.length > 6 && <Input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a computer" aria-label="Find a computer" />}
                <div className="flex flex-col gap-1 max-h-[240px] overflow-y-auto scroll-y pr-1">
                  {known.map((c) => (
                    <label key={c.id} className={cx("flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm cursor-pointer hover:bg-hover", ids.includes(c.id) && "bg-hover")}>
                      <input type="checkbox" className="accent-[var(--accent)]" checked={ids.includes(c.id)} onChange={() => setIds(ids.includes(c.id) ? ids.filter((x) => x !== c.id) : [...ids, c.id])} />
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      {have.includes(c.id) && <span className="text-[11px] text-muted shrink-0">in this layout</span>}
                    </label>
                  ))}
                  {known.length === 0 && <p className="text-xs text-muted px-3 py-2">No computer with that name.</p>}
                </div>
                {ids.length > 1 && (
                  <label className="flex items-center gap-2.5 px-3 text-sm cursor-pointer">
                    <input type="checkbox" className="accent-[var(--accent)]" checked={together} onChange={() => setTogether(!together)} />
                    Put these {ids.length} in one place, as tabs
                  </label>
                )}
              </div>
            )}
            {!ids.length && <><Field label={tab === "site" ? "Web address" : info?.computers.length ? "Or type a RustDesk ID" : "RustDesk ID"} hint={tab === "site" ? "It opens in a window of its own, in your default browser." : "NEXUS never asks for the password. RustDesk asks for it, or uses the one it remembers."}>
              <Input autoFocus={tab === "site" || !info?.computers.length} value={target} onChange={(e) => { setTarget(e.target.value); setError(null); }} onKeyDown={(e) => e.key === "Enter" && target.trim() && add()} placeholder={tab === "site" ? "https://" : "123 456 789"} />
            </Field>
            <Field label="Name (optional)"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={tab === "site" ? "Email" : "Office computer"} /></Field></>}
          </>
        )}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

export default function Screens() {
  const layouts = useNexus((s) => s.settings.screenLayouts);
  const [current, setCurrent] = useState<string | null>(null);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [open, setOpen] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);
  const [notes, setNotes] = useState<Record<string, OpenResult>>({});
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<RustDeskInfo | null>(null);
  useEffect(() => {
    const read = () => void listComputers().then((i) => {
      setInfo(i);
      // layouts saved before the names were looked up
      const filled = fillIds(nexus().settings.screenLayouts, i);
      if (filled) void save(filled);
    }).catch(() => {});
    read();
    window.addEventListener("focus", read);
    return () => window.removeEventListener("focus", read);
  }, []);
  const layout = layouts.find((l) => l.id === current) ?? layouts[0] ?? null;
  const items = layout?.items ?? [];
  const item = items.find((i) => i.id === picked) ?? null;

  const latest = useRef(items);
  latest.current = items;
  const look = useCallback(async () => {
    try {
      setMonitors(await listMonitors());
      setOpen(await listOpen(latest.current));
      setError(null);
    } catch (e) {
      setError(problemText(e));
    }
  }, []);
  useEffect(() => {
    void look();
    const t = setInterval(() => document.visibilityState === "visible" && void look(), 4000);
    window.addEventListener("focus", look);
    return () => { clearInterval(t); window.removeEventListener("focus", look); };
  }, [look, layout?.id, items.length]);

  const change = (id: string, patch: Partial<ScreenLayout>) => save(nexus().settings.screenLayouts.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const changeItem = (id: string, patch: Partial<ScreenItem>) => {
    setNotes(({ [id]: _, ...rest }) => rest);
    // windows that share a place move together
    const group = items.find((i) => i.id === id)?.group;
    return change(layout!.id, { items: nexus().settings.screenLayouts.find((l) => l.id === layout!.id)!.items.map((i) => (i.id === id || (i.group && i.group === group && ("zone" in patch || "monitor" in patch)) ? { ...i, ...patch } : i)) });
  };
  const setItems = (next: ScreenItem[]) => change(layout!.id, { items: tidyGroups(next) });

  /** Opens them one after another; whether all of them did. */
  const run = async (these: ScreenItem[]) => {
    stop.current = false;
    let all = true;
    setRunning(true);
    try {
      for (const it of these) {
        if (stop.current) break;
        const wrong = itemProblem(it);
        setBusy(it.id);
        const r: OpenResult = wrong ? { status: "failed", note: wrong } : await openItem(it).catch((e) => ({ status: "failed", note: problemText(e) }) as OpenResult);
        setNotes((n) => ({ ...n, [it.id]: r }));
        if (r.status === "failed") all = false;
        if (r.status !== "failed") {
          setOpen((o) => [...new Set([...o, it.id])]);
          if (it.group) await showBar(it.group, items.filter((x) => x.group === it.group)).catch((e) => setError(problemText(e)));
        }
      }
    } finally {
      setBusy(null);
      setRunning(false);
      void look();
    }
    return all;
  };
  const away = async (these: ScreenItem[], minimize: boolean) => {
    await putAway(these, minimize).catch((e) => setError(problemText(e)));
    setTimeout(() => void look(), 700);
  };
  const only = async (u: Unit) => {
    // the others stay when this one did not come up
    if (!(await run(u.items))) return;
    const others = items.filter((o) => !u.items.includes(o));
    if (others.length) await away(others, layout!.rest === "minimize");
  };

  const create = async (from: ScreenItem[]) => {
    const l: ScreenLayout = { id: newId(), name: layouts.length ? `Screens ${layouts.length + 1}` : "Work", rest: "close", items: from };
    await save([...nexus().settings.screenLayouts, l]);
    setCurrent(l.id);
    setPicked(null);
    if (!from.length) setAdding(true);
  };
  const capture = async () => {
    try {
      const wins = await listWindows();
      if (!wins.length) return setError(native ? "No other window is open. Open and arrange your programs first." : "This works in the NEXUS app on Windows.");
      await create(wins.map((w) => fromWindow(w, newId(), info?.computers)));
    } catch (e) {
      setError(problemText(e));
    }
  };
  const remove = async (l: ScreenLayout) => {
    const before = nexus().settings.screenLayouts;
    await save(before.filter((x) => x.id !== l.id));
    setCurrent(null);
    nexus().toast({ kind: "info", title: "Layout deleted", body: l.name, action: { label: "Undo", run: () => void save(before) }, ttl: 12_000 });
  };

  const head = (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold font-display">Screens</h1>
        <p className="text-sm text-muted">Open the windows you work with together, each in its place.</p>
      </div>
      {layout && (
        <div className="ml-auto flex gap-2">
          <Button variant="outline" icon={<LayoutGrid size={14} />} onClick={() => void capture()} title="Make a layout of the windows that are open now, where they are">Save what is open</Button>
          <Button variant="soft" icon={<Plus size={14} />} onClick={() => void create([])}>New layout</Button>
        </div>
      )}
    </div>
  );
  const alert = error && <p role="alert" className="text-sm text-danger flex items-center gap-2"><TriangleAlert size={14} /> {error}</p>;

  if (!layout)
    return (
      <div className="flex flex-col gap-5">
        {head}
        {alert}
        <Card>
          <EmptyState icon={<MonitorUp size={24} />} title="No layout yet" body="Arrange your windows the way you like them and save that, or start empty and add RustDesk connections, programs and websites." action={<div className="flex flex-wrap justify-center gap-2"><Button variant="primary" icon={<LayoutGrid size={15} />} onClick={() => void capture()}>Save what is open now</Button><Button variant="outline" icon={<Plus size={15} />} onClick={() => void create([])}>Start empty</Button></div>} />
        </Card>
      </div>
    );

  const bad = items.filter((i) => notes[i.id]?.status === "failed").length;
  return (
    <div className="flex flex-col gap-4">
      {head}
      {alert}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Layouts">
        {layouts.map((l) => (
          <button key={l.id} role="tab" aria-selected={l.id === layout.id} disabled={running} onClick={() => { setCurrent(l.id); setPicked(null); }} className={cx("h-9 px-4 rounded-xl text-sm font-medium border transition", l.id === layout.id ? "border-accent text-accent bg-[color-mix(in_oklab,var(--accent)_12%,transparent)]" : "border-line text-fg-2 hover:text-fg hover:bg-hover")}>
            {l.name} <span className="text-muted text-xs">{l.items.length}</span>
          </button>
        ))}
      </div>

      {info?.tabs && items.some((i) => i.kind === "rustdesk") && (
        <div role="note" className="flex items-start gap-2.5 rounded-2xl border border-[color-mix(in_oklab,var(--warning)_45%,transparent)] bg-[color-mix(in_oklab,var(--warning)_9%,transparent)] px-4 py-3 text-sm">
          <TriangleAlert size={16} className="text-warning shrink-0 mt-0.5" />
          <p>RustDesk now puts every connection in one window, so NEXUS cannot give them their places. In RustDesk open <b>Settings, General, Other</b>, turn off <b>Open connection in new tab</b>, and close its window with the tabs. NEXUS makes the tabs instead, in each place you choose.</p>
        </div>
      )}
      <Card className="p-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {running ? (
            <Button variant="primary" size="lg" icon={<Loader2 size={16} className="animate-spin" />} onClick={() => { stop.current = true; }}>Stop after this one</Button>
          ) : (
            <Button variant="primary" size="lg" icon={<Play size={16} />} disabled={!items.length} onClick={() => void run(items)}>Open all</Button>
          )}
          <Button variant="outline" icon={<X size={14} />} disabled={running || !open.length} onClick={() => void away(items, false)}>Close all</Button>
          <Button variant="ghost" icon={<LayoutGrid size={14} />} disabled={running || items.length < 2} onClick={() => void change(layout.id, { items: spread(items, monitors) })} title="Share the windows out evenly over your screens">Spread evenly</Button>
          <p role="status" className="ml-auto text-xs text-muted">{running ? "Opening one at a time, so each lands in its place" : bad ? <span className="text-danger">{bad} did not open. See the list.</span> : items.length ? `${open.length} of ${items.length} open` : ""}</p>
        </div>
        {monitors.length > 0 && <Stage monitors={monitors} items={items} open={open} busy={busy} picked={picked} onPick={(id) => setPicked(picked === id ? null : id)} onPlace={(id, monitor, zone) => void changeItem(id, { monitor, zone })} />}
        {monitors.length > 0 && items.length > 0 && <p className="text-xs text-muted text-center">Drag a card: to a side for half the screen, to a corner for a quarter, to the middle for all of it.</p>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
        <Card className="p-3 flex flex-col gap-1">
          {unitsOf(items).map((u) => {
            const tabs = u.items.length > 1;
            const where = `Screen ${monitors.findIndex((m) => m.name === monitorOf(u.items[0], monitors)?.name) + 1 || 1} · ${zoneName(u.items[0].zone)}`;
            const bad = u.items.some(itemProblem);
            const up = u.items.filter((x) => open.includes(x.id)).length;
            const buttons = (
              <>
                <Button size="sm" variant="soft" icon={<Eye size={13} />} disabled={running || bad} onClick={() => void only(u)} title={`Open ${tabs ? "these" : "this one"} and ${layout.rest === "close" ? "close" : "minimise"} the others of this layout`}>Only {tabs ? "these" : "this"}</Button>
                <Button size="sm" variant="ghost" disabled={running || bad} onClick={() => void run(u.items)}>{up === u.items.length ? "Put in place" : tabs ? "Open them" : "Open"}</Button>
              </>
            );
            return (
              <div key={u.key} className={cx(tabs && "rounded-2xl border border-line-strong p-1.5 my-1")}>
                {tabs && (
                  <div className="flex flex-wrap items-center gap-2.5 px-2 pt-1 pb-1.5">
                    <Layers size={14} className="text-accent shrink-0" />
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold truncate">{unitName(u)}</span><span className="block text-[11px] text-muted">{u.items.length} tabs in one place · {where}</span></span>
                    {buttons}
                  </div>
                )}
                {u.items.map((it) => {
                  const isOpen = open.includes(it.id);
                  const n = notes[it.id];
                  const wrong = itemProblem(it);
                  return (
                    <div key={it.id} className={cx("flex flex-wrap items-center gap-2.5 rounded-xl px-3 py-2", picked === it.id ? "bg-hover" : "hover:bg-hover")}>
                      <span className="shrink-0" style={{ color: KIND[it.kind].color }} title={KIND[it.kind].label}>{busy === it.id ? <Loader2 size={13} className="animate-spin" /> : KIND[it.kind].icon}</span>
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setPicked(picked === it.id ? null : it.id)} aria-expanded={picked === it.id}>
                        <span className="block text-sm font-medium truncate">{it.label}</span>
                        <span className={cx("block text-[11px]", wrong || n?.status === "failed" ? "text-danger" : n?.note ? "text-warning" : "text-muted")}>{wrong ?? n?.note ?? (tabs ? (isOpen ? "Open" : "Closed") : `${where}${isOpen ? " · open" : ""}`)}</span>
                      </button>
                      {wrong && it.kind === "rustdesk" && (info?.computers.length ?? 0) > 0 && (
                        <Select className="!w-52" aria-label={`Which computer is ${it.label}`} value="" onChange={(e) => void changeItem(it.id, { target: e.target.value })}>
                          <option value="">Choose the computer</option>
                          {info!.computers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </Select>
                      )}
                      {!tabs && buttons}
                      <IconButton label={`Close “${it.label}”`} size={28} disabled={running || !isOpen} className="disabled:opacity-30" onClick={() => void away([it], false)}><X size={14} /></IconButton>
                    </div>
                  );
                })}
              </div>
            );
          })}
          <Button variant="outline" className="mt-1 self-start" icon={<Plus size={14} />} disabled={running} onClick={() => setAdding(true)}>Add a window</Button>
        </Card>

        <Card className="p-4 flex flex-col gap-3">
          {item ? (
            <>
              <Field label="Name"><Text value={item.label} onSave={(label) => label && void changeItem(item.id, { label })} /></Field>
              {item.kind === "rustdesk" && <Field label="RustDesk ID" hint={info?.computers.find((c) => c.id === item.target.replace(/\s/g, ""))?.name ?? "The password stays with RustDesk."}><Text value={item.target} onSave={(target) => void changeItem(item.id, { target })} /></Field>}
              {item.kind === "site" && <Field label="Web address"><Text value={item.target} onSave={(target) => void changeItem(item.id, { target })} /></Field>}
              {item.kind === "app" && (
                <>
                  <Field label="Program"><Text value={item.program} onSave={(program) => void changeItem(item.id, { program })} /></Field>
                  <Field label="Open with (optional)" hint="A file or an option to give the program. No passwords: this is saved as plain text."><Text value={item.args} onSave={(args) => void changeItem(item.id, { args })} placeholder={'"C:\\Work\\Budget.xlsx"'} /></Field>
                </>
              )}
              {item.kind === "rustdesk" && (
                <div>
                  <p className="text-xs font-medium text-fg-2 mb-1.5">Tabs</p>
                  <Select
                    value=""
                    aria-label="Add a computer as a tab"
                    onChange={(e) => {
                      const v = e.target.value;
                      const there = items.find((i) => i.id === v);
                      const extra: ScreenItem = there ?? { ...item, id: newId(), label: info?.computers.find((c) => c.id === v)?.name ?? v, target: v, group: "" };
                      void setItems(joinTabs(there ? items : [...items, extra], extra.id, item.id, newId()));
                    }}
                  >
                    <option value="">Add a computer here, as a tab</option>
                    {items.filter((i) => i.kind === "rustdesk" && i.id !== item.id && !(item.group && i.group === item.group)).map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
                    {(info?.computers ?? []).filter((c) => !items.some((i) => i.target.replace(/\s/g, "") === c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                  {item.group && <Button size="sm" variant="ghost" className="mt-1.5" onClick={() => void setItems(items.map((i) => (i.id === item.id ? { ...i, group: "" } : i)))}>Give it a window of its own</Button>}
                </div>
              )}
              <Field label="Screen">
                <Select value={monitorOf(item, monitors)?.name ?? ""} onChange={(e) => void changeItem(item.id, { monitor: e.target.value })}>
                  {monitors.map((m, i) => <option key={m.name} value={m.name}>{`Screen ${i + 1}${m.primary ? " (main)" : ""}`}</option>)}
                </Select>
              </Field>
              <div>
                <p className="text-xs font-medium text-fg-2 mb-1.5">Place</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {ZONES.map((z) => {
                    const on = zoneName(item.zone) === z.label;
                    return (
                      <button key={z.id} type="button" title={z.label} aria-label={z.label} aria-pressed={on} onClick={() => void changeItem(item.id, { zone: z.zone })} className={cx("relative aspect-[16/10] rounded-md border bg-hover", on ? "border-accent" : "border-line hover:border-line-strong")}>
                        <span className={cx("absolute rounded-[3px]", on ? "bg-accent" : "bg-line-strong")} style={{ left: `calc(${z.zone.x * 100}% + 2px)`, top: `calc(${z.zone.y * 100}% + 2px)`, width: `calc(${z.zone.w * 100}% - 4px)`, height: `calc(${z.zone.h * 100}% - 4px)` }} />
                      </button>
                    );
                  })}
                </div>
              </div>
              <Button variant="danger" size="sm" className="self-start" icon={<Trash2 size={13} />} onClick={() => { setPicked(null); void setItems(items.filter((i) => i.id !== item.id)); }}>Take out of this layout</Button>
            </>
          ) : (
            <>
              <Field label="Layout name"><Text value={layout.name} onSave={(name) => name && void change(layout.id, { name })} /></Field>
              <div>
                <p className="text-xs font-medium text-fg-2 mb-1.5">“Only this” makes the others</p>
                <Segmented size="sm" value={layout.rest} onChange={(rest) => void change(layout.id, { rest })} options={[{ value: "close", label: "Close" }, { value: "minimize", label: "Minimise" }]} />
              </div>
              <p className="text-xs text-muted">Pick a window to change it.</p>
              <Button variant="danger" size="sm" className="self-start" icon={<Trash2 size={13} />} disabled={running} onClick={() => void remove(layout)}>Delete layout</Button>
            </>
          )}
        </Card>
      </div>
      {adding && <AddWindow monitors={monitors} info={info} have={items.map((i) => i.target.replace(/\s/g, ""))} onClose={() => setAdding(false)} onAdd={(more, placed) => { setAdding(false); 
        // what was open keeps its place; the rest goes where there is room
        let all = items;
        for (const u of unitsOf(more)) {
          const at = placed ? null : freePlace(all, monitors);
          all = [...all, ...u.items.map((i) => (at ? { ...i, ...at } : i))];
        }
        void setItems(all); }} />}
    </div>
  );
}
