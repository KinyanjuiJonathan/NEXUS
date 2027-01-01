import { create } from "zustand";
import { itemProblem, listOffline, listOpen, openItem, putAway, showBar, type OpenResult, type ScreenItem, type ScreenLayout } from "./screens";

/**
 * Opening the windows of a layout, kept apart from the page: it is started on the Dashboard as well as in Screens,
 * and goes on when the page is left (1.1.76).
 */
interface ScreensState {
  /** The layout on the Screens page. */
  current: string | null;
  /** Items whose window is open. */
  open: string[];
  /** Items whose computer is offline. */
  offline: string[];
  /** The one being opened. */
  busy: string | null;
  /** The layout being opened. */
  running: string | null;
  notes: Record<string, OpenResult>;
  error: string | null;
}
export const useScreens = create<ScreensState>(() => ({ current: null, open: [], offline: [], busy: null, running: null, notes: {}, error: null }));
const set = useScreens.setState;
let stop = false;
export const stopOpening = () => { stop = true; };
export const problemText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** What is open now, over all layouts. */
export async function lookAtScreens(layouts: ScreenLayout[]): Promise<void> {
  const items = layouts.flatMap((l) => l.items);
  const [open, offline] = await Promise.all([listOpen(items), listOffline(items)]);
  set({ open, offline });
}

/** Opens them one after another; whether all of them did. */
export async function openScreens(layout: ScreenLayout, these: ScreenItem[]): Promise<boolean> {
  if (useScreens.getState().running) return false;
  stop = false;
  let all = true;
  set({ running: layout.id, error: null });
  try {
    for (const it of these) {
      if (stop) return false;
      const wrong = itemProblem(it);
      set({ busy: it.id });
      const r: OpenResult = wrong ? { status: "failed", note: wrong } : await openItem(it).catch((e) => ({ status: "failed", note: problemText(e) }) as OpenResult);
      set((s) => ({ notes: { ...s.notes, [it.id]: r } }));
      if (r.status === "failed") all = false;
      else {
        set((s) => ({ open: [...new Set([...s.open, it.id])] }));
        if (it.group) await showBar(it.group, layout.items.filter((x) => x.group === it.group), these.map((x) => x.id)).catch((e) => set({ error: problemText(e) }));
      }
    }
  } finally {
    set({ busy: null, running: null });
  }
  return all;
}

const same = (a: ScreenItem, b: ScreenItem) => a.kind === b.kind && a.target.replace(/\s/g, "") === b.target.replace(/\s/g, "") && a.program === b.program && a.args === b.args;
/** What is open of the other layouts, and is not in this one too. */
export const openElsewhere = (layout: ScreenLayout, layouts: ScreenLayout[], open: string[]): ScreenItem[] =>
  layouts.filter((l) => l.id !== layout.id).flatMap((l) => l.items).filter((i) => open.includes(i.id) && !layout.items.some((mine) => same(mine, i)));

/** Put the other layouts away, then open this one. */
export async function switchScreens(layout: ScreenLayout, layouts: ScreenLayout[]): Promise<boolean> {
  const others = openElsewhere(layout, layouts, useScreens.getState().open);
  if (others.length) await putAway(others, layout.rest === "minimize").catch((e) => set({ error: problemText(e) }));
  return openScreens(layout, layout.items);
}
