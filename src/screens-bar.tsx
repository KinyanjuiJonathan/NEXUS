import { useEffect, useState } from "react";
import { Loader2, PanelBottom, RefreshCw, X } from "lucide-react";
import { barAgain, barClose, barPick, barTabs, sharedTabs, showTaskbar, tabColor, tabName, type BarTab } from "@/lib/screens";
import { isTauri } from "@/data/backend";

/**
 * The bar for windows that share a place (Screens, 1.1.76): a tab for each, like a browser's. For RustDesk it
 * lies on RustDesk's own bar, left of its buttons; for other windows above them. It is a window of its own
 * without the NEXUS data; the shell tells it which are open (src-tauri/src/screens.rs).
 */
export default function ScreensBar() {
  // on RustDesk's own bar it is lower and has its shape
  const inside = new URLSearchParams(location.search).has("inside");
  const [tabs, setTabs] = useState<BarTab[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [look, setLook] = useState(sharedTabs);
  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    void barTabs().then(setTabs).catch(() => {});
    // changed in the main window: every bar follows at once
    const changed = () => setLook(sharedTabs());
    window.addEventListener("storage", changed);
    if (isTauri())
      // through this window: a plain listen() also gets what is sent to the bars of the other places
      void import("@tauri-apps/api/webviewWindow").then(async ({ getCurrentWebviewWindow }) => {
        const stop = await getCurrentWebviewWindow().listen<BarTab[]>("nexus://tabs", (e) => setTabs(e.payload));
        if (gone) return stop();
        off = stop;
        // what changed before it was listening
        void barTabs().then(setTabs).catch(() => {});
      });
    return () => { gone = true; off?.(); window.removeEventListener("storage", changed); };
  }, []);

  const ask = async (id: string, run: () => Promise<{ status: string; note: string | null }>) => {
    setNote(null);
    setBusy(id);
    try {
      const r = await run();
      if (r.status === "failed") setNote(r.note);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      // whatever happened, show the tabs as they are
      void barTabs().then(setTabs).catch(() => {});
    }
  };
  // a message lies over the tabs' room: it goes by itself
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 8000);
    return () => clearTimeout(t);
  }, [note]);
  const pick = (t: BarTab) => {
    if (busy) return;
    if (t.open) setTabs((all) => all.map((x) => ({ ...x, front: x.id === t.id })));
    void ask(t.id, () => barPick(t.id));
  };

  return (
    <div role="tablist" aria-label="Windows in this place" className="sb-bar" data-inside={inside || undefined} data-look={look.style}>
      {tabs.map((t, i) => {
        const waiting = t.state === "busy" || (busy === t.id && !t.open);
        const off = t.state === "off";
        return (
          <div key={t.id} className="sb-tab" data-front={t.front || undefined} data-open={t.open || undefined} data-off={off || undefined} style={{ ["--c" as string]: tabColor(t.label) }}>
            <button type="button" role="tab" aria-selected={t.front} title={waiting ? `${t.label}: connecting` : off ? `${t.label} is offline.${look.reconnect ? " NEXUS connects again by itself." : ""}` : t.open ? t.label : `${t.label}: press to open it`} onClick={() => pick(t)} className="flex-1 min-w-0 h-full flex items-center gap-2 pl-3 text-left">
              {waiting ? <Loader2 size={11} className="animate-spin shrink-0" /> : <span className="sb-dot" />}
              <span className="truncate">{tabName(t.label, i, look.names)}</span>
            </button>
            {off && !waiting && <button type="button" aria-label={`Connect ${t.label} again`} title="Connect again now" onClick={() => void ask(t.id, () => barAgain(t.id))} className="sb-x !opacity-100"><RefreshCw size={11} /></button>}
            {t.open && <button type="button" aria-label={`Close ${t.label}`} title="Close this computer. Its tab goes too." onClick={() => void barClose(t.id).catch(() => {})} className="sb-x"><X size={11} /></button>}
          </div>
        );
      })}
      {inside && look.taskbarAway && <button type="button" aria-label="Show this PC's taskbar" title="Show this PC's own taskbar. It goes when you click in the remote computer." onClick={() => void showTaskbar().catch(() => {})} className="sb-pc"><PanelBottom size={13} /></button>}
      {note && <button type="button" title={note} onClick={() => setNote(null)} className="order-first px-3 text-danger truncate max-w-[45%]">{note}</button>}
    </div>
  );
}
