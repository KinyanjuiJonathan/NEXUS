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

/** Share the windows out over the monitors, side by side, or in two rows when a monitor gets more than three. */
export function spread(items: ScreenItem[], monitors: Monitor[]): ScreenItem[] {
  if (!monitors.length) return items;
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
  return out;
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
  if (it.kind === "rustdesk") return /^[\w.@:-]{3,80}$/.test(tidyId(it.target)) && !tidyId(it.target).startsWith("-") ? null : "Type the RustDesk ID of the computer, such as 123 456 789.";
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
      items: (Array.isArray(l.items) ? l.items : [])
        .filter((i: ScreenItem) => i && typeof i.id === "string" && ["app", "rustdesk", "site"].includes(i.kind))
        .slice(0, 30)
        .map((i: ScreenItem) => {
          const x = Math.min(0.9, num(i.zone?.x, 0));
          const y = Math.min(0.9, num(i.zone?.y, 0));
          return { id: i.id, kind: i.kind, label: str(i.label) || "Window", program: str(i.program), args: str(i.args), target: str(i.target), monitor: str(i.monitor), zone: { x, y, w: Math.max(0.1, Math.min(1 - x, num(i.zone?.w, 1))), h: Math.max(0.1, Math.min(1 - y, num(i.zone?.h, 1))) } };
        }),
    }));
}

/** An open window as an item of a layout. A RustDesk window becomes a connection when its title holds the ID. */
export function fromWindow(w: OpenWindow, id: string): ScreenItem {
  const name = programName(w.program);
  const base = { id, args: "", monitor: w.monitor, zone: w.zone };
  if (name.toLowerCase() === "rustdesk") {
    const rd = w.title.match(/\d[\d ]{6,13}\d/)?.[0] ?? "";
    return { ...base, kind: "rustdesk", label: w.title.replace(/\s*[-–|]\s*(remote desktop|rustdesk).*$/i, "") || "RustDesk", program: "", target: tidyId(rd) };
  }
  return { ...base, kind: "app", label: name.charAt(0).toUpperCase() + name.slice(1), program: w.program, target: "" };
}

// ---------------------------------------------------------------- the shell

/** In a browser there are no screens to ask about: two made-up ones, so that the page can be seen. */
const SAMPLE: Monitor[] = [
  { name: "sample-1", x: 0, y: 0, w: 1920, h: 1040, primary: true },
  { name: "sample-2", x: 1920, y: 0, w: 1920, h: 1040, primary: false },
];
const spec = (i: ScreenItem) => ({ id: i.id, kind: i.kind, program: i.program.trim(), args: splitArgs(i.args), target: i.kind === "rustdesk" ? tidyId(i.target) : i.target.trim(), monitor: i.monitor, zone: i.zone });

export const listMonitors = () => (native ? invokeSafe<Monitor[]>("screens_monitors") : Promise.resolve(SAMPLE));
export const listWindows = () => (native ? invokeSafe<OpenWindow[]>("screens_windows") : Promise.resolve([]));
/** The ids of the items whose window is open. */
export const listOpen = (items: ScreenItem[]) => (native ? invokeSafe<string[]>("screens_open_now", { items: items.map(spec) }) : Promise.resolve([]));
export const openItem = (i: ScreenItem): Promise<OpenResult> => (native ? invokeSafe<OpenResult>("screens_open", { item: spec(i) }) : Promise.resolve({ status: "failed", note: "Opening windows works in the NEXUS app on Windows." }));
export const putAway = (items: ScreenItem[], minimize: boolean) => (native ? invokeSafe<number>("screens_put_away", { items: items.map(spec), minimize }) : Promise.resolve(0));
