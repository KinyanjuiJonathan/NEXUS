import { useState } from "react";
import { Copy, ExternalLink, Link2, Lock, MessageSquareText, Star, StickyNote, Trash2 } from "lucide-react";
import { confirm } from "@/components/Confirm";
import { Button, IconButton, Input, Modal, Textarea, cx } from "@/components/ui";
import { copyText, native, openExternal } from "@/lib/platform";
import { CRITERIA, EMPTY_FILE, overall, type FileKind, type PrivateFile } from "../privateFile";
import type { Id } from "../types";
import { accounts, useAccounts } from "../useAccounts";
import { Documents } from "./Documents";

const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Five stars. With `onChange` they can be set; pressing the current rating clears it. */
export function Stars({ value, onChange, label, size = 16 }: { value: number; onChange?: (n: number) => void; label: string; size?: number }) {
  if (!onChange) {
    return (
      <span className="inline-flex" role="img" aria-label={`${label}: ${value} of 5`}>
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} className={n <= Math.round(value) ? "text-warning" : "text-muted opacity-40"} fill={n <= Math.round(value) ? "currentColor" : "none"} />)}
      </span>
    );
  }
  return (
    <span className="inline-flex" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-pressed={n === value} aria-label={`${label}: ${n} star${n === 1 ? "" : "s"}`} title={n === value ? "Press again to clear" : `${n} of 5`} onClick={() => onChange(n === value ? 0 : n)} className="p-0.5">
          <Star size={size} className={n <= value ? "text-warning" : "text-muted opacity-50 hover:opacity-100"} fill={n <= value ? "currentColor" : "none"} />
        </button>
      ))}
    </span>
  );
}

/** Opens someone's private file, and shows their overall rating when they have one. */
export function FileButton({ file, name, onClick }: { file?: PrivateFile; name: string; onClick: () => void }) {
  const avg = overall(file);
  return (
    <Button size="sm" variant="ghost" icon={<Lock size={13} />} onClick={onClick} aria-label={`Private file of ${name}`} title="Documents, notes, links and your own ratings. Only the manager sees them.">
      File{avg != null && <span className="ml-1 inline-flex items-center gap-0.5 text-warning tabular">{avg.toFixed(1)}<Star size={11} fill="currentColor" /></span>}
    </Button>
  );
}

const Heading = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => <div className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted mb-2 flex items-center gap-1.5">{icon}{children}</div>;

export function PrivateFileDialog({ target, onClose }: { target: { kind: FileKind; id: Id } | null; onClose: () => void }) {
  // a new target starts with empty boxes
  return target ? <FileBody key={`${target.kind}:${target.id}`} {...target} onClose={onClose} /> : null;
}

function FileBody({ kind, id, onClose }: { kind: FileKind; id: Id; onClose: () => void }) {
  const record = useAccounts((s) => (kind === "person" ? s.books.people : s.books.projects).find((x) => x.id === id));
  const [review, setReview] = useState({ stars: 0, text: "" });
  const [note, setNote] = useState("");
  const [link, setLink] = useState({ label: "", url: "" });
  const [error, setError] = useState<string | null>(null);
  if (!record) return null;
  const file = record.file ?? EMPTY_FILE;
  const avg = overall(file);
  const entry = () => ({ id: crypto.randomUUID(), at: Date.now() });
  const change = async (next: (f: PrivateFile) => PrivateFile) => {
    let why: string | null;
    try {
      why = await accounts().updateFile(kind, id, next);
    } catch (e) {
      why = `That was not saved (${e instanceof Error ? e.message : String(e)}).`;
    }
    setError(why);
    return !why;
  };
  const drop = async (list: "reviews" | "notes" | "links", rid: Id, what: string) => {
    if (await confirm({ title: `Delete this ${what}?`, body: "It cannot be brought back.", confirmLabel: "Delete", danger: true })) await change((f) => ({ ...f, [list]: (f[list] as { id: Id }[]).filter((x) => x.id !== rid) }));
  };
  const pending = !!(review.text.trim() || note.trim() || link.url.trim());
  const close = async () => {
    if (pending && !(await confirm({ title: "Close without adding what you typed?", body: "There is text in a box that has not been added to the file.", confirmLabel: "Close anyway", danger: true }))) return;
    onClose();
  };
  return (
    <Modal open onClose={() => void close()} title={`Private file · ${record.name}`} icon={<Lock size={16} />} width={680} footer={<><span className="mr-auto text-xs text-muted">Only the manager sees this. Changes are saved as you make them.</span><Button variant="primary" onClick={() => void close()}>Done</Button></>}>
      <div className="flex flex-col gap-5">
        <Documents kind={kind} id={id} />
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}

        <section>
          <Heading icon={<StickyNote size={12} />}>Notes</Heading>
          <form className="flex flex-col gap-2" onSubmit={async (e) => { e.preventDefault(); if (await change((f) => ({ ...f, notes: [...f.notes, { ...entry(), text: note.trim() }] }))) setNote(""); }}>
            <Textarea rows={2} placeholder="Anything worth remembering. Keep passwords and keys out of here: notes are not encrypted." value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
            <Button type="submit" size="sm" variant="soft" className="self-end">Add note</Button>
          </form>
          <ul className="mt-2 flex flex-col gap-2">
            {[...file.notes].reverse().map((n) => (
              <li key={n.id} className="rounded-lg border border-line px-3 py-2 text-sm">
                <div className="flex items-center text-[11px] text-muted">{day(n.at)}<span className="ml-auto"><IconButton label="Delete note" size={24} onClick={() => void drop("notes", n.id, "note")}><Trash2 size={12} /></IconButton></span></div>
                <p className="whitespace-pre-wrap break-words">{n.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <Heading icon={<Link2 size={12} />}>Links</Heading>
          <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); const url = link.url.trim(); if (await change((f) => ({ ...f, links: [...f.links, { id: crypto.randomUUID(), label: link.label.trim() || url, url }] }))) setLink({ label: "", url: "" }); }}>
            <Input className="!w-44" placeholder="Name, e.g. Portfolio" value={link.label} onChange={(e) => setLink({ ...link, label: e.target.value })} aria-label="Link name" />
            <Input className="flex-1 min-w-[180px]" placeholder="https://…" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} aria-label="Link address" />
            <Button type="submit" variant="soft">Add link</Button>
          </form>
          <ul className="mt-2 flex flex-col gap-1">
            {file.links.map((l) => (
              <li key={l.id} className={cx("flex items-center gap-1 text-sm")}>
                <span className="truncate flex-1" title={l.url}>{l.label}{l.label !== l.url && <span className="ml-2 text-xs text-muted">{l.url}</span>}</span>
                {!native && <IconButton label="Open link" size={26} onClick={() => void openExternal(l.url)}><ExternalLink size={13} /></IconButton>}
                <IconButton label="Copy link" size={26} onClick={() => void copyText(l.url).catch(() => setError("The link could not be copied."))}><Copy size={13} /></IconButton>
                <IconButton label="Delete link" size={26} onClick={() => void drop("links", l.id, "link")}><Trash2 size={13} /></IconButton>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <Heading icon={<Star size={12} />}>My rating{avg != null && <span className="text-warning tabular normal-case tracking-normal text-xs">{avg.toFixed(1)} of 5</span>}</Heading>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
            {CRITERIA[kind].map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-fg-2">{c.label}</span>
                <Stars label={c.label} value={file.ratings[c.id] ?? 0} onChange={(n) => void change((f) => { const ratings = { ...f.ratings }; if (n) ratings[c.id] = n; else delete ratings[c.id]; return { ...f, ratings }; })} />
              </div>
            ))}
          </div>
        </section>

        <section>
          <Heading icon={<MessageSquareText size={12} />}>Reviews</Heading>
          <form className="flex flex-col gap-2" onSubmit={async (e) => { e.preventDefault(); if (await change((f) => ({ ...f, reviews: [...f.reviews, { ...entry(), stars: review.stars, text: review.text.trim() }] }))) setReview({ stars: 0, text: "" }); }}>
            <Textarea rows={2} placeholder="How did it go this time?" value={review.text} onChange={(e) => setReview({ ...review, text: e.target.value })} aria-label="Review" />
            <div className="flex items-center justify-between"><Stars label="Review" value={review.stars} onChange={(stars) => setReview({ ...review, stars })} /><Button type="submit" size="sm" variant="soft">Add review</Button></div>
          </form>
          <ul className="mt-2 flex flex-col gap-2">
            {[...file.reviews].reverse().map((r) => (
              <li key={r.id} className="rounded-lg border border-line px-3 py-2 text-sm">
                <div className="flex items-center gap-2 text-[11px] text-muted"><Stars label="Review" value={r.stars} size={12} />{day(r.at)}<span className="ml-auto"><IconButton label="Delete review" size={24} onClick={() => void drop("reviews", r.id, "review")}><Trash2 size={12} /></IconButton></span></div>
                <p className="whitespace-pre-wrap break-words">{r.text}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  );
}
