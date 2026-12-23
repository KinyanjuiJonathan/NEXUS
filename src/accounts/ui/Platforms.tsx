import { useMemo, useState } from "react";
import { Building2, Plus } from "lucide-react";
import { Button, Card, CardHeader, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { EVIDENCE, type Evidence } from "../evidence";
import { PLATFORM_CATEGORIES, WORK_TYPE_LABEL, allPlatforms, myScore, type Platform, type PlatformCategory } from "../platforms";
import type { PlatformRecord, WorkType } from "../types";
import { accounts, useAccounts } from "../useAccounts";
import { TypePill } from "./Clients";
import { Stars } from "./PrivateFile";
import { FormDialog, Pill, Table, td } from "./parts";

type Reviews = NonNullable<Evidence["reviews"]>;
const month = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
const tone = (n: number) => (n >= 4 ? "var(--success)" : n >= 3 ? "var(--warning)" : "var(--danger)");
/** A score that hides something: mostly invited reviews, very few of them, or much worse lately. */
export const reviewCaution = (r: Reviews): string | null =>
  r.count < 30 ? "very few reviews" : (r.invitedPct ?? 0) >= 60 ? `${r.invitedPct}% invited by the company` : r.recent != null && r.score - r.recent >= 1 ? `newest reviews average ${r.recent.toFixed(1)}` : r.parent ? "score is for the whole company" : null;

const PayPill = ({ e }: { e?: Evidence }) => (e?.payment ? <Pill tone={e.payment.level === "pays" ? "var(--success)" : "var(--warning)"}>{e.payment.level === "pays" ? "Pays" : "Pays, with a risk"}</Pill> : <span className="text-muted text-xs">Not rated</span>);
const None = () => <span className="text-muted text-xs">Not rated</span>;

function PlatformDialog({ platform, onClose, onEdit }: { platform: Platform | null; onClose: () => void; onEdit: (p: Platform) => void }) {
  const record = useAccounts((s) => s.books.platforms).find((r) => r.id === platform?.id);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!platform) return null;
  const e = EVIDENCE[platform.id];
  const mine = record?.mine ?? {};
  const save = async (next: NonNullable<PlatformRecord["mine"]>) => setError(await accounts().ratePlatform(platform.id, next));
  const close = async () => {
    if (note != null && note.trim() !== (mine.note ?? "")) await save({ ...mine, note: note.trim() });
    setNote(null);
    setError(null);
    onClose();
  };
  const row = (key: "payment" | "tasks" | "reputation", label: string) => (
    <div className="flex items-center justify-between text-sm"><span className="text-fg-2">{label}</span><Stars label={label} value={mine[key] ?? 0} onChange={(n) => void save({ ...mine, [key]: n || undefined })} /></div>
  );
  return (
    <Modal open onClose={() => void close()} title={platform.name} width={600} footer={<>{record?.own && <Button variant="ghost" className="mr-auto" onClick={() => { void close(); onEdit(platform); }}>Edit platform</Button>}<Button variant="primary" onClick={() => void close()}>Done</Button></>}>
      <div className="flex flex-col gap-5">
        <p className="text-sm text-fg-2">{platform.note || "No description."} <TypePill type={platform.type} /></p>
        <section className="flex flex-col gap-2">
          <div className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted">What public sources say</div>
          {!e && <p className="text-sm text-muted">The sources used for this list didn't cover this platform. That says nothing good or bad about it.</p>}
          {e?.payment && <div className="text-sm"><PayPill e={e} /> <span className="ml-1">{e.payment.note}</span></div>}
          {e?.open != null && <p className="text-sm"><b className="tabular">{e.open.toLocaleString("en")}</b> listings open on humanswanted.io on 23 December 2026.</p>}
          {e?.reviews && (
            <p className="text-sm">
              <b style={{ color: tone(e.reviews.score) }} className="tabular">{e.reviews.score.toFixed(1)}</b> of 5 on Trustpilot from {e.reviews.count.toLocaleString("en")} reviews ({month(e.reviews.read)}).
              {e.reviews.recent != null && <> The newest 100 average {e.reviews.recent.toFixed(1)}.</>}
              {e.reviews.invitedPct != null && <> {e.reviews.invitedPct}% were invited by the company, and invited reviews tend to score higher.</>}
              {e.reviews.parent && <> This score is for the whole company, not only its work platform.</>}
            </p>
          )}
        </section>
        <section className="flex flex-col gap-2">
          <div className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted">My rating</div>
          {row("payment", "Pays as promised")}
          {row("tasks", "Enough tasks")}
          {row("reputation", "Experience and reviews")}
          <Textarea rows={2} aria-label="My note on this platform" placeholder="My note" value={note ?? mine.note ?? ""} onChange={(ev) => setNote(ev.target.value)} />
        </section>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

type Sort = "list" | "pay" | "open" | "reviews" | "mine" | "name";

export function PlatformsTab() {
  const { list, records } = useAccounts((s) => ({ list: s.books.accounts, records: s.books.platforms }));
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | WorkType>("all");
  const [cat, setCat] = useState<"all" | "mine" | PlatformCategory>("all");
  const [sort, setSort] = useState<Sort>("list");
  const [open, setOpen] = useState<Platform | null>(null);
  const [edit, setEdit] = useState<(NonNullable<PlatformRecord["own"]> & { id?: string }) | null>(null);
  const all = useMemo(() => allPlatforms(records), [records]);
  const byId = new Map(records.map((r) => [r.id, r]));
  const used = new Map<string, number>();
  for (const a of list) if (a.platformId) used.set(a.platformId, (used.get(a.platformId) ?? 0) + 1);
  const text = q.trim().toLowerCase();
  const rank: Record<Exclude<Sort, "list" | "name">, (p: Platform) => number> = {
    pay: (p) => ({ pays: 2, risk: 1 })[EVIDENCE[p.id]?.payment?.level ?? ("" as "pays")] ?? 0,
    open: (p) => EVIDENCE[p.id]?.open ?? -1,
    reviews: (p) => EVIDENCE[p.id]?.reviews?.score ?? -1,
    mine: (p) => myScore(byId.get(p.id)) ?? -1,
  };
  const shown = all.filter((p) => (type === "all" || p.type === type) && (cat === "all" || (cat === "mine" ? !!byId.get(p.id)?.own : p.category === cat)) && (!text || `${p.name} ${p.note} ${PLATFORM_CATEGORIES[p.category]}`.toLowerCase().includes(text)));
  if (sort === "name") shown.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort !== "list") shown.sort((a, b) => rank[sort](b) - rank[sort](a));
  return (
    <>
      <Card>
        <CardHeader title="Platforms" icon={<Building2 size={16} />} subtitle={`${all.length} platforms. Payment, listings and reviews come from public sources checked on 23 December 2026; press a platform for the details and to add your own rating.`} right={<Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => setEdit({ name: "", category: "ai", type: "1099", note: "" })}>Add platform</Button>} />
        <div className="px-5 pb-3 flex flex-wrap items-center gap-2">
          <Input className="!w-56" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search platforms" />
          <Select className="!w-56" value={cat} onChange={(e) => setCat(e.target.value as typeof cat)} aria-label="Kind">
            <option value="all">Every kind</option>
            <option value="mine">Added by me</option>
            {(Object.keys(PLATFORM_CATEGORIES) as PlatformCategory[]).map((c) => <option key={c} value={c}>{PLATFORM_CATEGORIES[c]}</option>)}
          </Select>
          <Select className="!w-44" value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Paid as">
            <option value="all">Any contract</option>
            <option value="1099">1099 contractor</option>
            <option value="W2">W-2 employee</option>
            <option value="either">Depends on the role</option>
            <option value="">Not stated</option>
          </Select>
          <Select className="!w-52" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
            <option value="list">In list order</option>
            <option value="pay">Payment confirmed first</option>
            <option value="open">Most open listings</option>
            <option value="reviews">Best reviews</option>
            <option value="mine">My rating</option>
            <option value="name">Name</option>
          </Select>
          <span className="text-xs text-muted">{shown.length} shown</span>
        </div>
        <Table head={["Platform", <span key="p">Payment</span>, "Open listings", "Trustpilot", "Mine", "Accounts"]} className="px-2 pb-3">
          {shown.map((p) => {
            const e = EVIDENCE[p.id];
            const score = myScore(byId.get(p.id));
            const caution = e?.reviews && reviewCaution(e.reviews);
            return (
              <tr key={p.id}>
                <td className={td}>
                  <button type="button" className="text-left font-medium hover:text-accent" onClick={() => setOpen(p)}>{p.name}</button> <TypePill type={p.type} />{byId.get(p.id)?.own && <span className="ml-1"><Pill tone="var(--accent-2)">Mine</Pill></span>}
                  <div className="text-[11px] text-muted">{p.note}</div>
                </td>
                <td className={`${td} whitespace-nowrap`} title={e?.payment?.note}><PayPill e={e} /></td>
                <td className={`${td} tabular whitespace-nowrap`}>{e?.open?.toLocaleString("en") ?? <span className="text-muted text-xs">Not known</span>}</td>
                <td className={`${td} whitespace-nowrap`}>{e?.reviews ? <><b className="tabular" style={{ color: tone(e.reviews.score) }}>{e.reviews.score.toFixed(1)}</b> <span className="text-xs text-muted tabular">({e.reviews.count.toLocaleString("en")})</span>{caution && <div className="text-[10.5px] text-warning">{caution}</div>}</> : <None />}</td>
                <td className={td}>{score != null ? <Stars label="My rating" value={score} size={12} /> : <span className="text-muted">—</span>}</td>
                <td className={`${td} tabular`}>{used.get(p.id) ?? "—"}</td>
              </tr>
            );
          })}
        </Table>
        {shown.length === 0 && <p className="px-5 pb-5 text-sm text-muted">No platform matches.</p>}
      </Card>
      <PlatformDialog key={open?.id ?? "none"} platform={open} onClose={() => setOpen(null)} onEdit={(p) => setEdit({ id: p.id, name: p.name, category: p.category, type: p.type, note: p.note })} />
      <FormDialog open={!!edit} title={edit?.id ? "Edit platform" : "Add platform"} onClose={() => setEdit(null)} onSave={() => accounts().saveOwnPlatform(edit!)} onRemove={edit?.id ? () => accounts().removeOwnPlatform(edit.id!) : undefined}>
        <Field label="Name"><Input autoFocus value={edit?.name ?? ""} onChange={(e) => setEdit({ ...edit!, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kind"><Select value={edit?.category ?? "ai"} onChange={(e) => setEdit({ ...edit!, category: e.target.value })}>{(Object.keys(PLATFORM_CATEGORIES) as PlatformCategory[]).map((c) => <option key={c} value={c}>{PLATFORM_CATEGORIES[c]}</option>)}</Select></Field>
          <Field label="Paid as"><Select value={edit?.type ?? ""} onChange={(e) => setEdit({ ...edit!, type: e.target.value as WorkType })}>{(Object.keys(WORK_TYPE_LABEL) as WorkType[]).map((t) => <option key={t} value={t}>{WORK_TYPE_LABEL[t]}</option>)}</Select></Field>
        </div>
        <Field label="About"><Input value={edit?.note ?? ""} onChange={(e) => setEdit({ ...edit!, note: e.target.value })} /></Field>
      </FormDialog>
    </>
  );
}
