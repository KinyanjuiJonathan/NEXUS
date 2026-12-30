import { useMemo, useState } from "react";
import { Braces, Check, ClipboardPaste, FileJson, Sparkles, TriangleAlert } from "lucide-react";
import { Button, Modal, Textarea, Toggle, cx } from "@/components/ui";
import { copyText, readClipboard } from "@/lib/platform";
import { nexus } from "@/store";
import { KIND_LABEL, booksForm, booksRequest, readBooks, type ImportKind, type ImportLine } from "../importBooks";
import { accounts, useAccounts } from "../useAccounts";

const TONE: Record<ImportLine["action"], { label: string; color: string }> = {
  add: { label: "Add", color: "var(--success)" },
  update: { label: "Update", color: "var(--accent)" },
  same: { label: "Already there", color: "var(--muted)" },
  skip: { label: "Left out", color: "var(--warning)" },
};
export const howMany = (n: number, k: ImportKind) => `${n} ${KIND_LABEL[k][n === 1 ? 0 : 1]}`;

/** Fill Accounts from one JSON text, with every entry shown before it is saved. */
export function AccountsImport({ onClose }: { onClose: () => void }) {
  const books = useAccounts((s) => s.books);
  const [src, setSrc] = useState("");
  const [update, setUpdate] = useState(false);
  const [copied, setCopied] = useState<"form" | "ai" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const read = useMemo(() => readBooks(src, books, { now: Date.now(), update }), [src, books, update]);
  const kinds = [...new Set(read.lines.map((l) => l.kind))];
  const changes = read.lines.filter((l) => l.action === "add" || l.action === "update");

  const copy = async (what: "form" | "ai", text: string) => {
    try {
      await copyText(text);
      setCopied(what);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const save = async () => {
    setBusy(true);
    const summary = kinds.map((k) => [k, changes.filter((l) => l.kind === k).length] as const).filter(([, n]) => n).map(([k, n]) => howMany(n, k)).join(", ");
    const bad = await accounts().importRecords(read.records).catch((e) => (e instanceof Error ? e.message : String(e)));
    setBusy(false);
    if (bad) return setError(bad);
    nexus().toast({ kind: "success", title: "Accounts filled in", body: `${summary}.`, ttl: 7000 });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Fill Accounts from JSON"
      icon={<Braces size={18} />}
      width={780}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!read.records.length || busy} onClick={() => void save()}>{changes.length ? `Save ${changes.length} ${changes.length === 1 ? "entry" : "entries"}` : "Save"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-fg-2">1. Copy the form</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={copied === "form" ? "soft" : "outline"} icon={<FileJson size={14} />} onClick={() => void copy("form", booksForm())}>Copy JSON form</Button>
            <Button size="sm" variant={copied === "ai" ? "soft" : "outline"} icon={<Sparkles size={14} />} onClick={() => void copy("ai", booksRequest())}>Copy request for AI</Button>
          </div>
          <p className="text-xs text-muted" role="status">
            {copied === "ai" ? "Copied. Paste it into ChatGPT or Claude, add your notes at the end, and paste the answer below. Clients' names and amounts then go to that service." : copied === "form" ? "Copied. Fill it in and paste it below. For more entries, repeat the part between { and }, with a comma between them. Delete what you do not need." : "One form for platforms, clients, people, accounts, projects, tasks and the ledger. Everything refers to the rest by name."}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-fg-2">2. Paste it here when it is filled in</p>
            <Button size="sm" variant="ghost" icon={<ClipboardPaste size={14} />} onClick={() => void readClipboard().then(setSrc).catch(() => setError("Press Ctrl+V in the box instead."))}>Paste</Button>
          </div>
          <Textarea rows={read.lines.length ? 5 : 10} value={src} onChange={(e) => { setSrc(e.target.value); setError(null); }} spellCheck={false} className="font-mono !text-xs !resize-y" aria-label="JSON for Accounts" placeholder={'{\n  "clients": [{ "name": "Amina" }],\n  "accounts": [{ "platform": "Outlier", "owner": "Amina" }]\n}'} />
          {(read.error ?? error) && <p role="alert" className="text-xs text-warning flex gap-1.5"><TriangleAlert size={13} className="shrink-0 mt-px" /> {read.error ?? error}</p>}
          {read.notes.map((n) => <p key={n} className="text-xs text-fg-2">{n}</p>)}
        </div>
        {read.lines.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold text-fg-2">3. Check, then save</p>
            <Toggle checked={update} onChange={setUpdate} label="Also change what is already there" description="Off: entries with the same name stay as they are. On: they get the values in your text." />
            <div className="rounded-xl border border-line max-h-80 overflow-y-auto scroll-y">
              {kinds.map((k) => (
                <section key={k}>
                  <h4 className="sticky top-0 z-10 bg-[var(--bg-2)] px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] font-semibold text-muted border-b border-line first-letter:uppercase">{howMany(read.lines.filter((l) => l.kind === k).length, k)}</h4>
                  <ul className="divide-y divide-[var(--border)]">
                    {read.lines.filter((l) => l.kind === k).map((l, i) => (
                      <li key={i} className={cx("flex items-start gap-3 px-3 py-2", l.action === "same" && "opacity-60")}>
                        <span className="mt-0.5 shrink-0 w-[92px] text-[11px] font-semibold flex items-center gap-1" style={{ color: TONE[l.action].color }}>{l.action === "add" && <Check size={11} />}{TONE[l.action].label}</span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium break-words">{l.label}</span>
                          {l.detail && <span className="block text-[11px] text-muted break-words">{l.detail}</span>}
                          {l.why && <span className="block text-[11px] text-warning">{l.why}</span>}
                          {l.warnings.map((w) => <span key={w} className="block text-[11px] text-warning">{w}</span>)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
