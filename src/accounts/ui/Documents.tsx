import { useState } from "react";
import { FileText, FolderOpen, FolderSymlink, Plus, Trash2 } from "lucide-react";
import { confirm } from "@/components/Confirm";
import { Button, IconButton, Select } from "@/components/ui";
import { documentOpen, folderOpen, native, pickPaths } from "@/lib/platform";
import type { FileKind } from "../privateFile";
import { DOC_CATEGORIES, type Doc, type DocCategory, type Id } from "../types";
import { accounts, useAccounts } from "../useAccounts";
import { Pill } from "./parts";

export const fileSize = (n: number) => (n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

/** The files and linked folders of one client, tasker or project. */
export function Documents({ kind, id }: { kind: FileKind; id: Id }) {
  const docs = useAccounts((s) => s.books.documents).filter((d) => d.ownerKind === kind && d.ownerId === id).sort((a, b) => b.at - a.at);
  const [category, setCategory] = useState<DocCategory>(kind === "person" ? "cv" : "details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<string | null | void>) => {
    setBusy(true);
    try {
      setError((await work()) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const addFiles = () => run(async () => {
    const paths = await pickPaths(false);
    return paths.length ? accounts().addDocuments(kind, id, paths, category) : null;
  });
  const link = () => run(async () => {
    const [path] = await pickPaths(true);
    return path ? accounts().linkFolder(kind, id, path, category === "cv" ? "code" : category) : null;
  });
  const remove = async (d: Doc) => {
    if (await confirm(d.folder ? { title: `Unlink “${d.name}”?`, body: "The folder itself stays where it is.", confirmLabel: "Unlink" } : { title: `Delete “${d.name}”?`, body: "The copy NEXUS keeps is deleted for good. The original you added it from is not touched.", confirmLabel: "Delete", danger: true })) await run(() => accounts().removeDocument(d.id));
  };
  return (
    <section>
      <div className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted mb-2 flex items-center gap-1.5"><FileText size={12} />Documents</div>
      <div className="flex flex-wrap items-center gap-2">
        <Select className="!w-44" value={category} onChange={(e) => setCategory(e.target.value as DocCategory)} aria-label="Kind of document">{(Object.keys(DOC_CATEGORIES) as DocCategory[]).map((c) => <option key={c} value={c}>{DOC_CATEGORIES[c]}</option>)}</Select>
        <Button variant="soft" icon={<Plus size={14} />} disabled={busy || !native} onClick={() => void addFiles()}>{busy ? "Working…" : "Add files"}</Button>
        <Button variant="ghost" icon={<FolderSymlink size={14} />} disabled={busy || !native} onClick={() => void link()} title="For source code and large folders: NEXUS remembers where it is and copies nothing">Link a folder</Button>
      </div>
      <p className="text-[11px] text-muted mt-1.5">For CVs, project details, documentation, images and source code. Files are not encrypted by NEXUS, so keep passwords, keys and ID documents out.{!native && " Adding files needs the desktop app."}</p>
      {error && <p role="alert" className="text-xs text-danger mt-1">{error}</p>}
      <ul className="mt-2 flex flex-col gap-1">
        {docs.map((d) => (
          <li key={d.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm">
            <button type="button" className="truncate text-left flex-1 hover:text-accent" title={d.folder ?? `Open ${d.name}`} onClick={() => void run(() => (d.folder ? folderOpen(d.folder) : documentOpen(d.id)))}>{d.name}</button>
            <Pill>{DOC_CATEGORIES[d.category] ?? "Other"}</Pill>
            <span className="text-[11px] text-muted tabular whitespace-nowrap">{d.folder ? "Linked folder" : fileSize(d.size)} · {new Date(d.at).toLocaleDateString()}</span>
            {!d.folder && <IconButton label={`Show ${d.name} in its folder`} size={26} onClick={() => void run(() => documentOpen(d.id, true))}><FolderOpen size={13} /></IconButton>}
            <IconButton label={d.folder ? `Unlink ${d.name}` : `Delete ${d.name}`} size={26} onClick={() => void remove(d)}><Trash2 size={13} /></IconButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
