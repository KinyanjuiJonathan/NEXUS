import { invokeSafe, native } from "./platform";

/**
 * Screens (1.1.75): windows that belong together, each with its place on a monitor, opened with one click.
 * A place is a share of the monitor's free area, so it survives another resolution. The shell opens and
 * moves the windows (src-tauri/src/screens.rs); passwords are never asked for or kept.
 */
export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type ScreenKind = "app" | "rustdesk" | "site";
export interface ScreenItem {
  id: string;
  kind: ScreenKind;
  label: string;
  /** The program (app). */
  program: string;
  /** What is typed after the program's name (app). */
  args: string;
  /** The RustDesk ID, or the web address. */
  target: string;
  /** The monitor by the name Windows gives it. */
  monitor: string;
  zone: Zone;
  /** Windows with the same group share one place, as tabs. Empty: by itself. 1.1.76. */
  group: string;
}
export interface ScreenLayout {
  id: string;
  name: string;
  /** What happens to the other windows when only one is shown. */
  rest: "close" | "minimize";
  items: ScreenItem[];
}
export interface Monitor {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  primary: boolean;
}
/** A computer RustDesk knows on this PC, by the name its windows carry. */
export interface Computer {
  id: string;
  name: string;
}
export interface RustDeskInfo {
  program: string | null;
  /** RustDesk opens connections as tabs of one window: then none gets a window of its own. */
  tabs: boolean;
  computers: Computer[];
}
export interface BarTab {
  id: string;
  label: string;
  open: boolean;
  front: boolean;
  /** off: the other computer is offline. busy: it is being connected again. */
  state?: "" | "off" | "busy";
}
/** How the tabs look and behave, the same for every computer and every place. 1.1.76. */
export interface ScreenTabs {
  style: "line" | "pill" | "color" | "plain";
  names: "full" | "short" | "number";
  /** Connect again, by itself, a computer that went offline. */
  reconnect: boolean;
  /** Keep this PC's taskbar away while the mouse is on a remote computer. */
  taskbarAway: boolean;
}
export const TAB_STYLES: { id: ScreenTabs["style"]; label: string }[] = [
  { id: "line", label: "Line on top" },
  { id: "pill", label: "Rounded" },
  { id: "color", label: "A colour each" },
  { id: "plain", label: "Like RustDesk" },
];
export const DEFAULT_TABS: ScreenTabs = { style: "line", names: "full", reconnect: true, taskbarAway: true };
export function normalizeTabs(raw: unknown): ScreenTabs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ScreenTabs>;
  return {
    style: TAB_STYLES.some((s) => s.id === r.style) ? r.style! : DEFAULT_TABS.style,
    names: r.names === "short" || r.names === "number" ? r.names : "full",
    reconnect: typeof r.reconnect === "boolean" ? r.reconnect : DEFAULT_TABS.reconnect,
    taskbarAway: typeof r.taskbarAway === "boolean" ? r.taskbarAway : DEFAULT_TABS.taskbarAway,
  };
}
/** "Office- Ann@lenovo" → "Office- Ann", or its number in the row. */
export const tabName = (label: string, at: number, names: ScreenTabs["names"]) => (names === "number" ? String(at + 1) : names === "short" ? label.split("@")[0].trim() || label : label);
const TAB_COLORS = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#f472b6", "#fb923c", "#2dd4bf", "#f87171"];
/** A computer keeps its colour wherever it stands. */
export const tabColor = (label: string) => TAB_COLORS[[...label].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % TAB_COLORS.length];
export interface OpenWindow {
  title: string;
  program: string;
  monitor: string;
  zone: Zone;
}
export interface OpenResult {
  /** opened: started now. moved: it was open already. failed: see note. */
  status: "opened" | "moved" | "failed";
  note: string | null;
}

export const FULL: Zone = { x: 0, y: 0, w: 1, h: 1 };
export const ZONES: { id: string; label: string; zone: Zone }[] = [
  { id: "full", label: "Whole screen", zone: FULL },
  { id: "left", label: "Left half", zone: { x: 0, y: 0, w: 0.5, h: 1 } },
  { id: "right", label: "Right half", zone: { x: 0.5, y: 0, w: 0.5, h: 1 } },
  { id: "top", label: "Top half", zone: { x: 0, y: 0, w: 1, h: 0.5 } },
  { id: "bottom", label: "Bottom half", zone: { x: 0, y: 0.5, w: 1, h: 0.5 } },
  { id: "tl", label: "Top left", zone: { x: 0, y: 0, w: 0.5, h: 0.5 } },
  { id: "tr", label: "Top right", zone: { x: 0.5, y: 0, w: 0.5, h: 0.5 } },
  { id: "bl", label: "Bottom left", zone: { x: 0, y: 0.5, w: 0.5, h: 0.5 } },
  { id: "br", label: "Bottom right", zone: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } },
  { id: "l3", label: "Left third", zone: { x: 0, y: 0, w: 1 / 3, h: 1 } },
  { id: "m3", label: "Middle third", zone: { x: 1 / 3, y: 0, w: 1 / 3, h: 1 } },
  { id: "r3", label: "Right third", zone: { x: 2 / 3, y: 0, w: 1 / 3, h: 1 } },
];
const near = (a: number, b: number) => Math.abs(a - b) < 0.02;
export const zoneName = (z: Zone) => ZONES.find((p) => near(p.zone.x, z.x) && near(p.zone.y, z.y) && near(p.zone.w, z.w) && near(p.zone.h, z.h))?.label ?? "Its own place";

/** The place for a window dropped at (x, y) of a monitor, both 0 to 1: corners, then halves, the whole screen in the middle. */
export function snapZone(x: number, y: number): Zone {
  const col = x < 0.3 ? "l" : x > 0.7 ? "r" : "";
  const row = y < 0.3 ? "t" : y > 0.7 ? "b" : "";
  const side: Record<string, string> = { l: "left", r: "right", t: "top", b: "bottom" };
  const id = row && col ? row + col : (side[col || row] ?? "full");
  return ZONES.find((z) => z.id === id)!.zone;
}

/** What has a place of its own: a window, or the windows that share one as tabs. */
export interface Unit {
  key: string;
  items: ScreenItem[];
}
export function unitsOf(items: ScreenItem[]): Unit[] {
  const out: Unit[] = [];
  for (const it of items) {
    const has = it.group ? out.find((u) => u.key === it.group) : undefined;
    if (has) has.items.push(it);
    else out.push({ key: it.group || it.id, items: [it] });
  }
  return out;
}

/** Groups as they have to be: everyone in the first one's place, and nobody alone in a group. */
export function tidyGroups(items: ScreenItem[]): ScreenItem[] {
  return unitsOf(items).flatMap((u) => u.items.map((it) => (u.items.length < 2 ? { ...it, group: "" } : { ...it, monitor: u.items[0].monitor, zone: u.items[0].zone })));
}

/** Put a window in with another, as a tab beside it. */
export function joinTabs(items: ScreenItem[], id: string, withId: string, group: string): ScreenItem[] {
  const host = items.find((i) => i.id === withId);
  const it = items.find((i) => i.id === id);
  if (!host || !it || host === it) return items;
  const g = host.group || group;
  const rest = items.filter((i) => i.id !== id).map((i) => (i.id === withId ? { ...i, group: g } : i));
  const at = rest.reduce((n, i, k) => (i.group === g ? k : n), 0);
  return tidyGroups([...rest.slice(0, at + 1), { ...it, group: g }, ...rest.slice(at + 1)]);
}

/** The largest usual place that nothing stands in yet, or the whole main screen when there is none. */
export function freePlace(items: ScreenItem[], monitors: Monitor[]): { monitor: string; zone: Zone } {
  const main = monitors.find((m) => m.primary) ?? monitors[0];
  const taken = (m: Monitor, z: Zone) => items.some((i) => monitorOf(i, monitors) === m && i.zone.x < z.x + z.w - 0.03 && z.x < i.zone.x + i.zone.w - 0.03 && i.zone.y < z.y + z.h - 0.03 && z.y < i.zone.y + i.zone.h - 0.03);
  const free = monitors.flatMap((m) => ZONES.filter((z) => !taken(m, z.zone)).map((z) => ({ monitor: m.name, zone: z.zone, size: z.zone.w * z.zone.h * m.w * m.h })));
  const best = free.sort((a, b) => b.size - a.size)[0];
  return best ? { monitor: best.monitor, zone: best.zone } : { monitor: main?.name ?? "", zone: FULL };
}

/** Share the windows out over the monitors, side by side, or in two rows when a monitor gets more than three. */
export function spread(all: ScreenItem[], monitors: Monitor[]): ScreenItem[] {
  if (!monitors.length) return all;
  const units = unitsOf(all);
  const items = units.map((u) => u.items[0]);
  const out: ScreenItem[] = [];
  let at = 0;
  monitors.forEach((m, i) => {
    const n = Math.ceil((items.length - at) / (monitors.length - i));
    const mine = items.slice(at, at + n);
    at += n;
    const rows = n > 3 || (n > 1 && m.h > m.w) ? Math.min(n, Math.max(2, m.h > m.w ? n : Math.ceil(n / 4))) : 1;
    const perRow = Math.ceil(n / rows);
    mine.forEach((it, k) => {
      const row = Math.floor(k / perRow);
      const inRow = Math.min(perRow, n - row * perRow);
      out.push({ ...it, monitor: m.name, zone: { x: (k % perRow) / inRow, y: row / rows, w: 1 / inRow, h: 1 / rows } });
    });
  });
  return units.flatMap((u, i) => u.items.map((it) => ({ ...it, monitor: out[i].monitor, zone: out[i].zone })));
}

/** Ways to arrange the windows of a layout, drawn small to choose from. Those that come to the same are offered once. */
export function arrangements(all: ScreenItem[], monitors: Monitor[], group: () => string): { id: string; label: string; items: ScreenItem[] }[] {
  const main = monitors.find((m) => m.primary) ?? monitors[0];
  if (!main || all.length < 2) return [];
  const units = unitsOf(all);
  const put = (places: { monitor: string; zone: Zone }[]) => units.flatMap((u, i) => u.items.map((it) => ({ ...it, ...places[i] })));
  const order = [main, ...monitors.filter((m) => m !== main)];
  const out: { id: string; label: string; items: ScreenItem[] }[] = [{ id: "even", label: "Side by side", items: spread(all, monitors) }];
  const n = units.length;
  if (n > 2) {
    // the first one large, the others in a column beside it
    out.push({ id: "big", label: "One large", items: put(units.map((_, i) => ({ monitor: main.name, zone: i ? { x: 2 / 3, y: (i - 1) / (n - 1), w: 1 / 3, h: 1 / (n - 1) } : { x: 0, y: 0, w: 2 / 3, h: 1 } }))) });
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    out.push({ id: "grid", label: "Grid", items: put(units.map((_, i) => { const row = Math.floor(i / cols); const inRow = Math.min(cols, n - row * cols); return { monitor: main.name, zone: { x: (i % cols) / inRow, y: row / rows, w: 1 / inRow, h: 1 / rows } }; })) });
  }
  // computers as tabs; programs and websites cannot be tabs and keep their places
  const pcs = all.filter((i) => i.kind === "rustdesk");
  const rest = all.filter((i) => i.kind !== "rustdesk");
  const tabsOn = (places: { monitor: string; zone: Zone }[]) => {
    const size = Math.ceil(pcs.length / places.length);
    return tidyGroups([...places.flatMap((p, k) => { const g = group(); return pcs.slice(k * size, (k + 1) * size).map((i) => ({ ...i, ...p, group: g })); }), ...rest]);
  };
  if (pcs.length > 1 && !rest.length) out.push({ id: "tabs", label: "All as tabs", items: tabsOn([{ monitor: main.name, zone: FULL }]) });
  if (pcs.length > 2 && !rest.length) {
    out.push({ id: "tabs-halves", label: "Tabs left and right", items: tabsOn([ZONES[1], ZONES[2]].map((z) => ({ monitor: main.name, zone: z.zone }))) });
    if (order.length > 1) out.push({ id: "tabs-screens", label: "Tabs on each screen", items: tabsOn(order.map((m) => ({ monitor: m.name, zone: FULL }))) });
  }
  const shape = (items: ScreenItem[]) => unitsOf(items).map((u) => [u.items.length, u.items[0].monitor, ...Object.values(u.items[0].zone).map((v) => v.toFixed(2))].join()).join("|");
  return out.filter((a, i) => out.findIndex((b) => shape(b.items) === shape(a.items)) === i);
}

/** RustDesk windows that were lying in the same place become tabs of one place. */
export function stackTabs(items: ScreenItem[], group: () => string): ScreenItem[] {
  const keys = new Map<string, string>();
  const at = (i: ScreenItem) => items.find((o) => o.kind === "rustdesk" && o.monitor === i.monitor && (["x", "y", "w", "h"] as const).every((d) => Math.abs(o.zone[d] - i.zone[d]) < 0.02))!.id;
  return tidyGroups(items.map((i) => {
    if (i.kind !== "rustdesk" || i.group) return i;
    const k = at(i);
    if (!keys.has(k)) keys.set(k, group());
    return { ...i, group: keys.get(k)! };
  }));
}

/** The monitor of an item; when that one is not connected, the main one stands in. */
export const monitorOf = (it: ScreenItem, monitors: Monitor[]): Monitor | undefined => monitors.find((m) => m.name === it.monitor) ?? monitors.find((m) => m.primary) ?? monitors[0];

/** "a b" c → [a b, c] */
export function splitArgs(s: string): string[] {
  return [...s.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
}

export const programName = (path: string) => (path.split(/[\\/]/).pop() ?? path).replace(/\.exe$/i, "");
const tidyId = (s: string) => s.replace(/\s+/g, "");

/** What is wrong with an item, in words, or null when it can be opened. */
export function itemProblem(it: ScreenItem): string | null {
  if (it.kind === "rustdesk") return /^[\w.@:-]{3,80}$/.test(tidyId(it.target)) && !tidyId(it.target).startsWith("-") ? null : it.target ? "This is not a RustDesk ID. It looks like 123 456 789." : "Choose which computer this is.";
  if (it.kind === "site") {
    try {
      return /^https?:$/.test(new URL(it.target).protocol) ? null : "The address has to start with https://";
    } catch {
      return "Type the whole address, starting with https://";
    }
  }
  return /^[a-z]:\\.+\.exe$/i.test(it.program.trim()) ? null : "Pick a program from the windows that are open, or type the full path of its .exe file.";
}

export function normalizeLayouts(raw: unknown): ScreenLayout[] {
  if (!Array.isArray(raw)) return [];
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 1000) : "");
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
  return raw
    .filter((l) => l && typeof l === "object" && typeof l.id === "string")
    .slice(0, 30)
    .map((l) => ({
      id: l.id,
      name: str(l.name) || "My screens",
      rest: l.rest === "minimize" ? "minimize" : "close",
      items: tidyGroups((Array.isArray(l.items) ? l.items : [])
        .filter((i: ScreenItem) => i && typeof i.id === "string" && ["app", "rustdesk", "site"].includes(i.kind))
        .slice(0, 30)
        .map((i: ScreenItem) => {
          const x = Math.min(0.9, num(i.zone?.x, 0));
          const y = Math.min(0.9, num(i.zone?.y, 0));
          return { id: i.id, kind: i.kind, label: str(i.label) || "Window", group: str(i.group).slice(0, 60), program: str(i.program), args: str(i.args), target: str(i.target), monitor: str(i.monitor), zone: { x, y, w: Math.max(0.1, Math.min(1 - x, num(i.zone?.w, 1))), h: Math.max(0.1, Math.min(1 - y, num(i.zone?.h, 1))) } };
        })),
    }));
}

/** A RustDesk window's title without what RustDesk adds to the computer's name. */
const connectionName = (title: string) => title.split(" - Remote Desktop")[0].replace(/\s*[-–|]\s*rustdesk\s*$/i, "").trim();
const isMain = (name: string) => /^(rustdesk)?$/i.test(name.trim());

/** The ID that goes with the name on a RustDesk window: from RustDesk's own list, or the name is the ID itself. */
export function computerId(name: string, computers: Computer[]): string {
  const n = name.trim().toLowerCase();
  const found = computers.filter((c) => c.name.toLowerCase() === n);
  if (found.length) return found[0].id;
  const bare = tidyId(n.split("@")[0]);
  return /^\d{6,12}$/.test(bare) ? bare : "";
}

/** An open window as an item of a layout. A RustDesk connection gets its ID by the name on its window. */
export function fromWindow(w: OpenWindow, id: string, computers: Computer[] = []): ScreenItem {
  const name = programName(w.program);
  const base = { id, args: "", monitor: w.monitor, zone: w.zone, group: "" };
  if (name.toLowerCase() === "rustdesk") {
    const label = connectionName(w.title);
    if (isMain(label)) return { ...base, kind: "app", label: "RustDesk list", program: w.program, target: "" };
    return { ...base, kind: "rustdesk", label, program: "", target: computerId(label, computers) };
  }
  return { ...base, kind: "app", label: name.charAt(0).toUpperCase() + name.slice(1), program: w.program, target: "" };
}

/** Layouts saved by 1.1.75 held RustDesk windows without their ID: fill in what RustDesk knows. Null when nothing is missing. */
export function fillIds(layouts: ScreenLayout[], info: RustDeskInfo): ScreenLayout[] | null {
  let changed = false;
  const out = layouts.map((l) => ({
    ...l,
    items: l.items.map((i): ScreenItem => {
      if (i.kind !== "rustdesk" || i.target) return i;
      if (isMain(i.label) && info.program) {
        changed = true;
        return { ...i, kind: "app", label: "RustDesk list", program: info.program };
      }
      const target = computerId(i.label, info.computers);
      if (target) changed = true;
      return target ? { ...i, target } : i;
    }),
  }));
  return changed ? out : null;
}

// ---------------------------------------------------------------- the shell

/** In a browser there are no screens to ask about: two made-up ones, so that the page can be seen. */
const SAMPLE: Monitor[] = [
  { name: "sample-1", x: 0, y: 0, w: 1920, h: 1040, primary: true },
  { name: "sample-2", x: 1920, y: 0, w: 1920, h: 1040, primary: false },
];
const spec = (i: ScreenItem) => ({ id: i.id, kind: i.kind, program: i.program.trim(), args: splitArgs(i.args), target: i.kind === "rustdesk" ? tidyId(i.target) : i.target.trim(), monitor: i.monitor, zone: i.zone, group: i.group, label: i.label });

export const listMonitors = () => (native ? invokeSafe<Monitor[]>("screens_monitors") : Promise.resolve(SAMPLE));
export const listWindows = () => (native ? invokeSafe<OpenWindow[]>("screens_windows") : Promise.resolve([]));
/** The ids of the items whose window is open. */
export const listOpen = (items: ScreenItem[]) => (native ? invokeSafe<string[]>("screens_open_now", { items: items.map(spec) }) : Promise.resolve([]));
export const openItem = (i: ScreenItem): Promise<OpenResult> => (native ? invokeSafe<OpenResult>("screens_open", { item: spec(i) }) : Promise.resolve({ status: "failed", note: "Opening windows works in the NEXUS app on Windows." }));
export const putAway = (items: ScreenItem[], minimize: boolean) => (native ? invokeSafe<number>("screens_put_away", { items: items.map(spec), minimize }) : Promise.resolve(0));

const SAMPLE_COMPUTERS: RustDeskInfo = { program: null, tabs: true, computers: [["101 200 301", "Office- Ann@lenovo"], ["101 200 302", "Studio@desk-7"], ["101 200 303", "Front desk@laptop-2"], ["101 200 304", "Home@pc"]].map(([id, name]) => ({ id: tidyId(id), name })) };
/** The computers RustDesk knows on this PC: their names and IDs, never their passwords. */
export const listComputers = () => (native ? invokeSafe<RustDeskInfo>("screens_computers") : Promise.resolve(SAMPLE_COMPUTERS));
/** The bar with tabs above windows that share a place. */
/** `wanted`: the ones being opened now; of the others only those that are open get a tab. */
export const showBar = (group: string, items: ScreenItem[], wanted: string[]) => (native ? invokeSafe<void>("screens_bar", { group, items: items.map(spec), wanted }) : Promise.resolve());

/** Of these, the ones whose computer is offline. */
export const listOffline = (items: ScreenItem[]) => (native ? invokeSafe<string[]>("screens_offline", { items: items.map(spec) }) : Promise.resolve([]));
export const connectAgain = (i: ScreenItem): Promise<OpenResult> => (native ? invokeSafe<OpenResult>("screens_again", { item: spec(i) }) : Promise.resolve({ status: "failed", note: "This works in the NEXUS app on Windows." }));

const TABS_KEY = "nexus.screenTabs";
/** Tell the shell and the bars how tabs are to be. The bars are windows without the NEXUS data: they read it here. */
export function shareTabs(t: ScreenTabs): void {
  try { localStorage.setItem(TABS_KEY, JSON.stringify(t)); } catch { /* the bars keep the usual look */ }
  if (!native) return;
  void invokeSafe("screens_auto_reconnect", { on: t.reconnect }).catch(() => {});
  void invokeSafe("taskbar_keep_away", { on: t.taskbarAway }).catch(() => {});
}
export function sharedTabs(): ScreenTabs {
  try { return normalizeTabs(JSON.parse(localStorage.getItem(TABS_KEY) ?? "null")); } catch { return DEFAULT_TABS; }
}

// what the bar itself uses; it is its own window
export const showTaskbar = () => (native ? invokeSafe<void>("taskbar_show") : Promise.resolve());
export const barAgain = (id: string) => (native ? invokeSafe<OpenResult>("screens_bar_again", { id }) : Promise.resolve<OpenResult>({ status: "moved", note: null }));
export const barTabs = () => (native ? invokeSafe<BarTab[]>("screens_bar_tabs") : Promise.resolve(SAMPLE_COMPUTERS.computers.map((c, i) => ({ id: c.id, label: c.name, open: i < 3, front: i === 0, state: i === 1 ? "off" as const : "" as const }))));
export const barPick = (id: string) => (native ? invokeSafe<OpenResult>("screens_bar_pick", { id }) : Promise.resolve<OpenResult>({ status: "moved", note: null }));
export const barClose = (id: string) => (native ? invokeSafe<void>("screens_bar_close", { id }) : Promise.resolve());
