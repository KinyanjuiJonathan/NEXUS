import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { barClose, barPick, barTabs, type BarTab } from "@/lib/screens";
import { isTauri } from "@/data/backend";

/**
 * The bar for windows that share a place (Screens, 1.1.76): a tab for each, like a browser's. For RustDesk it
 * lies on RustDesk's own bar, left of its buttons; for other windows above them. It is a window
 * of its own without the NEXUS data; the shell tells it which are open (src-tauri/src/screens.rs).
 */
export default function ScreensBar() {
  // on RustDesk's own bar it is lower and has its shape
  const inside = new URLSearchParams(location.search).has("inside");
  const [tabs, setTabs] = useState<BarTab[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    void barTabs().then(setTabs).catch(() => {});
    if (isTauri())
      void import("@tauri-apps/api/event").then(async ({ listen }) => {
        const stop = await listen<BarTab[]>("nexus://tabs", (e) => setTabs(e.payload));
        if (gone) stop();
        else off = stop;
      });
    return () => { gone = true; off?.(); };
  }, []);

  const pick = async (t: BarTab) => {
    if (busy) return;
    setNote(null);
    if (!t.open) setBusy(t.id);
    else setTabs((all) => all.map((x) => ({ ...x, front: x.id === t.id })));
    try {
      const r = await barPick(t.id);
      if (r.status === "failed") setNote(r.note);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div role="tablist" aria-label="Windows in this place" className="sb-bar" data-inside={inside || undefined}>
      {tabs.map((t) => (
        <div key={t.id} className="sb-tab" data-front={t.front || undefined} data-open={t.open || undefined}>
          <button type="button" role="tab" aria-selected={t.front} title={t.open ? t.label : `${t.label}: press to open it`} onClick={() => void pick(t)} className="flex-1 min-w-0 h-full flex items-center gap-2 pl-3 text-left">
            {busy === t.id ? <Loader2 size={11} className="animate-spin shrink-0" /> : <span className="sb-dot" />}
            <span className="truncate">{t.label}</span>
          </button>
          {t.open && <button type="button" aria-label={`Close ${t.label}`} title="Close this connection" onClick={() => void barClose(t.id).catch(() => {})} className="sb-x"><X size={11} /></button>}
        </div>
      ))}
      {note && <button type="button" title={note} onClick={() => setNote(null)} className="ml-auto px-3 text-danger truncate max-w-[45%]">{note}</button>}
    </div>
  );
}
