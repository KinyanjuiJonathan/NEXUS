import { useEffect, useMemo, useState } from "react";
import { Braces, ClipboardCopy, ClipboardPaste, FileJson, Sheet, Sparkles, TriangleAlert } from "lucide-react";
import { useNexus, nexus } from "@/store";
import { useUI } from "@/store/ui";
import { humanDuration } from "@/lib/countdown";
import { copyText, readClipboard } from "@/lib/platform";
import { EXCEL_HEADINGS, jsonForm, jsonRequest, readTasks, repeatText, toJson, type ImportedTask } from "@/lib/taskImport";
import { formatWithZone } from "@/lib/time";
import { parseCommand } from "@/lib/voice/parser";
import { Button, Modal, Segmented, Textarea, cx } from "./ui";
import { PRIORITY_META } from "./meta";

/** Opens the window; shown in Quick add and in the New task form. */
export function ImportButton({ size = "sm" }: { size?: "sm" | "md" }) {
  return (
    <Button type="button" size={size} variant="outline" icon={<Braces size={size === "md" ? 15 : 14} />} onClick={() => useUI.getState().openTaskImport("")} title="Copy a JSON form or Excel headings to fill in, then paste them to create the tasks">
      JSON / Excel
    </Button>
  );
}

function facts(t: ImportedTask, hour12: boolean, category: string): string[] {
  const when = (ms: number) => formatWithZone(ms, t.tz, hour12);
  return [
    PRIORITY_META[t.priority].label,
    category,
    t.startAt != null ? `Starts ${when(t.startAt)}` : "",
    t.dueAt != null ? `Due ${when(t.dueAt)}` : "",
    t.estimateMin ? humanDuration(t.estimateMin * 60_000) : "",
    t.recurrence ? `Repeats ${repeatText(t.recurrence)}` : "",
    t.dueAt != null && t.reminders?.length ? `Reminders ${t.reminders.join(", ")} min before` : "",
    t.subtasks.length ? `${t.subtasks.length} subtask${t.subtasks.length === 1 ? "" : "s"}` : "",
    t.notes ? "Notes" : "",
  ].filter(Boolean);
}

/** Tasks from a filled-in JSON form or from rows copied out of Excel, checked before they are added. */
export function TaskImportDialog() {
  const start = useUI((s) => s.taskImport);
  const open = start != null;
  const close = () => useUI.getState().openTaskImport(null);
  const { tasks, categories, settings } = useNexus((s) => ({ tasks: s.tasks, categories: s.categories, settings: s.settings }));
  const [src, setSrc] = useState("");
  const [dayFirst, setDayFirst] = useState(true);
  // ticks the user changed, by place in the list
  const [picked, setPicked] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (start == null) return;
    setSrc(start);
    setPicked({});
    setCopied(null);
    setBusy(false);
  }, [start]);

  const read = useMemo(
    () =>
      open
        ? readTasks(src, {
            now: Date.now(), zone: settings.homeZone, categories, tasks, workEndHour: settings.workEndHour, dayFirst,
            spoken: (t) => {
              const i = parseCommand(`add x ${t}`, { now: Date.now(), homeZone: settings.homeZone, texasZone: settings.texasZone }).intent;
              return i.type === "add_task" ? i.dueAt : null;
            },
          })
        : null,
    [open, src, dayFirst, categories, settings.homeZone, settings.workEndHour], // eslint-disable-line react-hooks/exhaustive-deps
  );
  if (!open || !read) return null;

  const on = (i: number) => picked[i] ?? !read.tasks[i].skip;
  const chosen = read.tasks.filter((_, i) => on(i));
  const copy = async (what: string, text: string) => {
    try {
      await copyText(text);
      setCopied(what);
    } catch (e) {
      nexus().toast({ kind: "error", title: "Could not copy", body: e instanceof Error ? e.message : String(e) });
    }
  };
  const paste = async () => {
    try {
      setSrc(await readClipboard());
      setPicked({});
    } catch {
      nexus().toast({ kind: "info", title: "Press Ctrl+V in the box instead" });
    }
  };
  const add = async () => {
    setBusy(true);
    try {
      if (await nexus().importTasks(chosen)) {
        close();
        useUI.getState().closeTask();
      }
    } finally {
      setBusy(false);
    }
  };
  const copies: { id: string; label: string; icon: React.ReactNode; text: () => string; done: string }[] = [
    { id: "json", label: "Copy JSON form", icon: <FileJson size={14} />, text: () => jsonForm(settings.homeZone), done: "Copied. Paste it anywhere, fill it in, and paste it back below. For more tasks, repeat the part between { and }, with a comma between them." },
    { id: "excel", label: "Copy Excel headings", icon: <Sheet size={14} />, text: () => EXCEL_HEADINGS.join("\t"), done: "Copied. Paste into cell A1 in Excel, fill in one row for each task, then copy the rows together with the headings and paste them below. Only Title is needed." },
    { id: "ai", label: "Copy request for AI", icon: <Sparkles size={14} />, text: () => jsonRequest(settings.homeZone, categories, Date.now()), done: "Copied. Paste it into ChatGPT or Claude, add your notes at the end, and paste the answer below." },
  ];

  return (
    <Modal
      open
      onClose={close}
      title="Add tasks from JSON or Excel"
      icon={<Braces size={18} />}
      width={720}
      footer={
        <>
          {read.tasks.length > 0 && (
            <Button variant="ghost" className="mr-auto" icon={<ClipboardCopy size={14} />} onClick={() => void copy("back", toJson(chosen, categories))}>{copied === "back" ? "Copied as JSON" : "Copy as JSON"}</Button>
          )}
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!chosen.length || busy} onClick={() => void add()}>{chosen.length ? `Add ${chosen.length} task${chosen.length === 1 ? "" : "s"}` : "Add tasks"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-fg-2">1. Copy a form to fill in</p>
          <div className="flex flex-wrap gap-2">
            {copies.map((c) => <Button key={c.id} size="sm" variant={copied === c.id ? "soft" : "outline"} icon={c.icon} onClick={() => void copy(c.id, c.text())}>{c.label}</Button>)}
          </div>
          {copies.some((c) => c.id === copied) && <p className="text-xs text-muted" role="status">{copies.find((c) => c.id === copied)!.done}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-fg-2">2. Paste it here when it is filled in</p>
            <Button size="sm" variant="ghost" icon={<ClipboardPaste size={14} />} onClick={() => void paste()}>Paste</Button>
          </div>
          <Textarea rows={read.tasks.length ? 5 : 9} value={src} onChange={(e) => { setSrc(e.target.value); setPicked({}); }} spellCheck={false} className="font-mono !text-xs !resize-y" aria-label="JSON or rows from Excel" placeholder={'[{ "title": "Send the invoice", "due": "2027-01-05 17:00" }]\n\nor rows copied from Excel, or one task on each line'} />
          {read.error && <p role="alert" className="text-xs text-warning flex gap-1.5"><TriangleAlert size={13} className="shrink-0 mt-px" /> {read.error}</p>}
          {read.untitled > 0 && <p className="text-xs text-warning">{read.untitled} without a title {read.untitled === 1 ? "is" : "are"} left out.</p>}
          {read.ambiguousDates && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-fg-2">
              Your dates have the form 03/04. That means
              <Segmented size="sm" value={dayFirst ? "d" : "m"} onChange={(v) => setDayFirst(v === "d")} options={[{ value: "d", label: "3 April" }, { value: "m", label: "March 4" }]} />
            </div>
          )}
        </div>
        {read.tasks.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold text-fg-2">3. Check, then add</p>
            <div className="flex flex-col divide-y divide-[var(--border)] rounded-xl border border-line max-h-72 overflow-y-auto scroll-y">
              {read.tasks.map((t, i) => (
                <label key={i} className={cx("flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-hover", !on(i) && "opacity-60")}>
                  <input type="checkbox" checked={on(i)} onChange={(e) => setPicked({ ...picked, [i]: e.target.checked })} className="mt-1 accent-[var(--accent)]" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium break-words">{t.title}</span>
                    <span className="block text-[11px] text-muted">{facts(t, settings.hour12, t.newCategory ? `New category: ${t.newCategory}` : (categories.find((c) => c.id === t.categoryId)?.name ?? "Work")).join(" · ")}</span>
                    {t.warnings.map((w) => <span key={w} className="block text-[11px] text-warning">{w}</span>)}
                  </span>
                </label>
              ))}
            </div>
            {settings.autoPlaceNewTasks && <p className="text-[11px] text-muted">Tasks without a start get your next free time, in this order.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
