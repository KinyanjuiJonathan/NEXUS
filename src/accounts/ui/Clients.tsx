import { useMemo, useState } from "react";
import { BellRing, Briefcase, Building2, ListPlus, Pencil, Plus, Search, StickyNote, UserRound } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, Toggle, cx } from "@/components/ui";
import { accountSummary, money, parseMoney } from "../finance";
import { PLATFORMS, PLATFORM_CATEGORIES, WORK_TYPE_LABEL, platformById, type PlatformCategory } from "../platforms";
import { ACCOUNT_STATUSES, type Account, type EntryKind, type KnownStatus, type Person, type WorkType } from "../types";
import { accounts, useAccounts } from "../useAccounts";
import { FileButton, PrivateFileDialog } from "./PrivateFile";
import { Figure, Pill, Table, num, td } from "./parts";

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local
export const statusOf = (a: Account) => {
  const key = a.status || "working";
  const known = ACCOUNT_STATUSES[key as KnownStatus];
  return known ? { key, ...known } : { key, label: key, tone: "var(--accent-2)" };
};
const TYPE_TONE: Record<WorkType, string> = { "1099": "var(--accent)", W2: "var(--accent-2)", either: "var(--muted)", "": "var(--muted)" };
export const TypePill = ({ type }: { type?: WorkType }) => (type ? <Pill tone={TYPE_TONE[type]}>{type === "either" ? "1099 / W-2" : type === "W2" ? "W-2" : type}</Pill> : null);
export const followUpDue = (a: Account, day = today()) => !!a.followUpOn && a.followUpOn <= day && a.active;

// ------------------------------------------------------------------ the extra fields of an account

/** Platform, status, work, referrer and dates: the part of the account form added in 1.1.58. */
export function AccountFields({ edit, setEdit, people }: { edit: Partial<Account>; setEdit: (a: Partial<Account>) => void; people: Person[] }) {
  const custom = !!edit.status && !(edit.status in ACCOUNT_STATUSES);
  const [own, setOwn] = useState(custom);
  const referrers = people.filter((p) => p.referrer && p.active && p.id !== edit.ownerId);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Platform" hint="From the list of platforms, or leave as Other">
          <Select
            value={edit.platformId ?? ""}
            onChange={(e) => {
              const pf = platformById(e.target.value);
              setEdit({ ...edit, platformId: e.target.value || undefined, workType: pf ? pf.type : edit.workType });
            }}
          >
            <option value="">Other / not listed</option>
            {(Object.keys(PLATFORM_CATEGORIES) as PlatformCategory[]).map((c) => (
              <optgroup key={c} label={PLATFORM_CATEGORIES[c]}>
                {PLATFORMS.filter((p) => p.category === c).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Paid as" hint="What the contract on this account says">
          <Select value={edit.workType ?? ""} onChange={(e) => setEdit({ ...edit, workType: e.target.value as WorkType })}>
            {(Object.keys(WORK_TYPE_LABEL) as WorkType[]).map((t) => <option key={t} value={t}>{WORK_TYPE_LABEL[t]}</option>)}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Status">
          <Select
            value={own ? "__own" : edit.status || "working"}
            onChange={(e) => {
              if (e.target.value === "__own") {
                setOwn(true);
                setEdit({ ...edit, status: "" });
              } else {
                setOwn(false);
                setEdit({ ...edit, status: e.target.value });
              }
            }}
          >
            {(Object.keys(ACCOUNT_STATUSES) as KnownStatus[]).map((k) => <option key={k} value={k}>{ACCOUNT_STATUSES[k].label}</option>)}
            <option value="__own">My own wording…</option>
          </Select>
        </Field>
        {own ? <Field label="Status in your words"><Input value={edit.status ?? ""} maxLength={40} onChange={(e) => setEdit({ ...edit, status: e.target.value })} /></Field> : <Field label="Check in again on"><Input type="date" value={edit.followUpOn ?? ""} onChange={(e) => setEdit({ ...edit, followUpOn: e.target.value || undefined })} /></Field>}
      </div>
      {own && <Field label="Check in again on"><Input type="date" value={edit.followUpOn ?? ""} onChange={(e) => setEdit({ ...edit, followUpOn: e.target.value || undefined })} /></Field>}
      <Toggle checked={!!edit.hasWork} onChange={(v) => setEdit({ ...edit, hasWork: v })} label="Has work now" description="There is a project on this account at the moment. Accounts with work and no tasker helping are pointed out under Clients." />
      {edit.hasWork && <Field label="The work" hint="The project on the platform, in a few words"><Input value={edit.workNote ?? ""} onChange={(e) => setEdit({ ...edit, workNote: e.target.value })} /></Field>}
      <div className="grid grid-cols-[1fr_120px] gap-3">
        <Field label="Referred by" hint="Mark a person as a referrer under People first">
          <Select value={edit.referrerId ?? ""} onChange={(e) => setEdit({ ...edit, referrerId: e.target.value || null, referrerPct: e.target.value ? edit.referrerPct ?? 5 : edit.referrerPct })}>
            <option value="">Nobody</option>
            {referrers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label="Referrer %" hint="Of revenue after tax"><Input type="number" min={0} max={100} step={0.5} disabled={!edit.referrerId} value={edit.referrerPct ?? 0} onChange={(e) => setEdit({ ...edit, referrerPct: Number(e.target.value) })} /></Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Account opened"><Input type="date" value={edit.openedOn ?? ""} onChange={(e) => setEdit({ ...edit, openedOn: e.target.value || undefined })} /></Field>
        <Field label="Activated"><Input type="date" value={edit.activatedOn ?? ""} onChange={(e) => setEdit({ ...edit, activatedOn: e.target.value || undefined })} /></Field>
        <Field label="First project"><Input type="date" value={edit.firstProjectOn ?? ""} onChange={(e) => setEdit({ ...edit, firstProjectOn: e.target.value || undefined })} /></Field>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ choosing platforms for a client

function PlatformPicker({ client, onClose }: { client: Person | null; onClose: () => void }) {
  const list = useAccounts((s) => s.books.accounts);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const held = new Set(list.filter((a) => a.ownerId === client?.id && a.platformId).map((a) => a.platformId!));
  const shown = PLATFORMS.filter((p) => !q.trim() || `${p.name} ${p.note} ${PLATFORM_CATEGORIES[p.category]} ${p.type}`.toLowerCase().includes(q.trim().toLowerCase()));
  const close = () => {
    setPicked(new Set());
    setQ("");
    setError(null);
    onClose();
  };
  const add = async () => {
    const r = await accounts().addPlatformAccounts(client!.id, [...picked]);
    if (typeof r === "string") return setError(r);
    close();
  };
  return (
    <Modal open={!!client} onClose={close} title={`Accounts for ${client?.name ?? ""}`} width={680} footer={<><span className="mr-auto text-xs text-muted">{picked.size} chosen</span><Button variant="ghost" onClick={close}>Cancel</Button><Button variant="primary" disabled={!picked.size} onClick={() => void add()}>Add {picked.size || ""} account{picked.size === 1 ? "" : "s"}</Button></>}>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted leading-relaxed">Tick the platforms this client has an account on. Each one is added as “Not yet activated” with {`15%`} withholding; change the status, split and dates on each account afterwards.</p>
        <Input autoFocus placeholder="Search platforms, e.g. outlier, W-2, tutoring" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="max-h-[420px] overflow-auto scroll-y flex flex-col gap-3 pr-1">
          {(Object.keys(PLATFORM_CATEGORIES) as PlatformCategory[]).map((c) => {
            const rows = shown.filter((p) => p.category === c);
            if (!rows.length) return null;
            return (
              <div key={c}>
                <div className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted mb-1">{PLATFORM_CATEGORIES[c]}</div>
                <div className="grid sm:grid-cols-2 gap-1.5">
                  {rows.map((p) => {
                    const has = held.has(p.id);
                    const on = picked.has(p.id);
                    return (
                      <label key={p.id} title={p.note} className={cx("flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm cursor-pointer", on ? "border-accent bg-[color-mix(in_oklab,var(--accent)_8%,transparent)]" : "border-line", has && "opacity-50 cursor-default")}>
                        <input type="checkbox" disabled={has} checked={on || has} onChange={() => { const n = new Set(picked); if (on) n.delete(p.id); else n.add(p.id); setPicked(n); }} />
                        <span className="truncate flex-1">{p.name}</span>
                        {has ? <span className="text-[10px] text-muted">has it</span> : <TypePill type={p.type} />}
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {shown.length === 0 && <p className="text-sm text-muted">No platform matches. Add the account by hand under Accounts, with the platform left as Other.</p>}
        </div>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ one account, in full

const QUICK: { kind: EntryKind; label: string }[] = [
  { kind: "income", label: "Earnings received" },
  { kind: "expense", label: "Working expense" },
  { kind: "tax", label: "Tax paid" },
];

function AccountDetail({ id, onClose, onEdit }: { id: string | null; onClose: () => void; onEdit: (a: Account) => void }) {
  const books = useAccounts((s) => s.books);
  const a = books.accounts.find((x) => x.id === id) ?? null;
  const [kind, setKind] = useState<EntryKind>("income");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [log, setLog] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!a) return null;
  const s = accountSummary(books, a);
  const name = (pid: string | null | undefined) => books.people.find((p) => p.id === pid)?.name ?? "—";
  const owner = books.people.find((p) => p.id === a.ownerId);
  const entries = books.entries.filter((e) => e.accountId === a.id).sort((x, y) => y.at - x.at);
  const st = statusOf(a);
  const record = async () => {
    const value = parseMoney(amount);
    if (value == null) return setError("Enter the amount as a number.");
    const why = await accounts().addEntry({ accountId: a.id, kind, amount: value, personId: null, jobId: null, note: note.trim() });
    setError(why);
    if (!why) {
      setAmount("");
      setNote("");
    }
  };
  const addLog = async () => {
    const why = await accounts().addLog(a.id, log);
    setError(why);
    if (!why) setLog("");
  };
  const LABEL: Record<EntryKind, string> = { income: "Earnings", expense: "Expense", tax: "Tax paid", tasker_pay: "Paid a tasker", owner_payout: "Paid to owner", referrer_pay: "Paid the referrer" };
  const dates: [string, string | undefined][] = [["Opened", a.openedOn], ["Activated", a.activatedOn], ["First project", a.firstProjectOn], ["Check in on", a.followUpOn]];
  return (
    <Modal open onClose={onClose} title={a.name} width={760} footer={<><Button variant="ghost" icon={<Pencil size={14} />} className="mr-auto" onClick={() => onEdit(a)}>Edit account</Button><Button variant="primary" onClick={onClose}>Done</Button></>}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <Pill tone={st.tone}>{st.label}</Pill>
          <TypePill type={a.workType} />
          {a.hasWork ? <Pill tone="var(--success)">Has work{a.workNote ? `: ${a.workNote}` : ""}</Pill> : <Pill>No work now</Pill>}
          <span>Client: {owner ? `${owner.name}${owner.clientNo ? ` (no. ${owner.clientNo})` : ""}` : "not set"}</span>
          {a.referrerId && <span>· Referred by {name(a.referrerId)} at {a.referrerPct ?? 0}%</span>}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Figure label="Revenue" value={money(s.revenue, a.currency)} hint="Earnings recorded + approved tasks" />
          <Figure label={`Tax at ${a.taxPct}%`} value={money(s.tax, a.currency)} />
          <Figure label="Tax paid" value={money(s.taxPaid, a.currency)} />
          <Figure label="Tax held" value={money(s.taxDue, a.currency)} tone={s.taxDue > 0 ? "var(--warning)" : undefined} hint="Tax worked out on the revenue and not yet recorded as paid" />
          <Figure label="Working expenses" value={money(s.expenses, a.currency)} />
          <Figure label="Referrer" value={money(s.referrerShare, a.currency)} hint={`Paid ${money(s.referrerPaid, a.currency)} · still owed ${money(s.referrerDue, a.currency)}`} />
          <Figure label="Profit" value={money(s.profit, a.currency)} tone={s.profit < 0 ? "var(--danger)" : undefined} hint="Revenue − tax − taskers − expenses − referrer" />
          <Figure label={`Owner ${a.ownerSharePct}%`} value={money(s.ownerShare, a.currency)} hint={`Paid out ${money(s.ownerPaid, a.currency)} · still owed ${money(s.ownerDue, a.currency)}`} />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          {dates.map(([l, v]) => <div key={l} className="rounded-lg border border-line px-2.5 py-1.5"><div className="text-[10px] uppercase tracking-widest text-muted">{l}</div><div className="tabular">{v || "—"}</div></div>)}
        </div>

        <div>
          <div className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted mb-1.5">Record on this account</div>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void record(); }}>
            <Select className="!w-44" value={kind} onChange={(e) => setKind(e.target.value as EntryKind)} aria-label="What">{QUICK.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}</Select>
            <Input className="!w-32" inputMode="decimal" placeholder={`Amount ${a.currency}`} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
            <Input className="flex-1 min-w-[140px]" placeholder="Note (what for, which week)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
            <Button type="submit" variant="soft" icon={<Plus size={14} />}>Record</Button>
          </form>
          <p className="text-[11px] text-muted mt-1">Payments to taskers, owners and referrers are recorded under Ledger, where you choose who was paid.</p>
        </div>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}

        {entries.length > 0 && (
          <Table head={["Date", "What", "Who", "Note", "Amount"]} className="rounded-xl border border-line max-h-[200px]">
            {entries.map((e) => (
              <tr key={e.id}>
                <td className={`${td} tabular text-fg-2 whitespace-nowrap`}>{new Date(e.at).toLocaleDateString()}</td>
                <td className={td}>{LABEL[e.kind]}</td>
                <td className={td}>{e.personId ? name(e.personId) : "—"}</td>
                <td className={`${td} text-fg-2`}>{e.note || "—"}</td>
                <td className={num}>{money(e.amount, a.currency)}</td>
              </tr>
            ))}
          </Table>
        )}

        <div>
          <div className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted mb-1.5 flex items-center gap-1.5"><StickyNote size={12} /> History</div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void addLog(); }}>
            <Input className="flex-1" placeholder="Add a note: got a project, paused, advice given…" value={log} onChange={(e) => setLog(e.target.value)} aria-label="History note" />
            <Button type="submit" variant="soft">Add note</Button>
          </form>
          <ul className="mt-2 flex flex-col gap-1 max-h-[160px] overflow-auto scroll-y">
            {[...(a.log ?? [])].reverse().map((n, i) => <li key={i} className="text-sm"><span className="text-[11px] text-muted tabular mr-2">{new Date(n.at).toLocaleDateString()}</span>{n.text}</li>)}
            {!(a.log ?? []).length && <li className="text-xs text-muted">No notes yet.</li>}
          </ul>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ clients and all their accounts

type Filter = "all" | "has_work" | "needs_tasker" | "follow_up" | KnownStatus;

/** Every client with their accounts: status, work, who is helping, and the money, in one place. */
export function ClientsTab({ onEditAccount }: { onEditAccount: (a: Account) => void }) {
  const books = useAccounts((s) => s.books);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [picker, setPicker] = useState<Person | null>(null);
  const [fileOf, setFileOf] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const day = today();
  const summaries = useMemo(() => new Map(books.accounts.map((a) => [a.id, accountSummary(books, a)])), [books]);
  const match = (a: Account) =>
    filter === "all" ? true : filter === "has_work" ? !!a.hasWork : filter === "needs_tasker" ? !!a.hasWork && a.memberIds.length === 0 : filter === "follow_up" ? followUpDue(a, day) : statusOf(a).key === filter;
  const text = q.trim().toLowerCase();
  const clients = books.people.filter((p) => p.owner);
  const groups: { client: Person | null; list: Account[] }[] = [
    ...clients.map((c) => ({ client: c as Person | null, list: books.accounts.filter((a) => a.ownerId === c.id) })),
    { client: null, list: books.accounts.filter((a) => !a.ownerId || !clients.some((c) => c.id === a.ownerId)) },
  ]
    .map((g) => ({ client: g.client, list: g.list.filter((a) => match(a) && (!text || `${a.name} ${g.client?.name ?? ""} ${g.client?.clientNo ?? ""} ${platformById(a.platformId)?.name ?? ""} ${a.workNote ?? ""}`.toLowerCase().includes(text))) }))
    .filter((g) => (g.client ? g.list.length > 0 || (filter === "all" && (!text || `${g.client.name} ${g.client.clientNo ?? ""}`.toLowerCase().includes(text))) : g.list.length > 0));
  const count = (f: Filter) => books.accounts.filter((a) => (f === "has_work" ? !!a.hasWork : f === "needs_tasker" ? !!a.hasWork && a.memberIds.length === 0 : followUpDue(a, day))).length;
  const save = async (a: Account, patch: Partial<Account>) => setError(await accounts().saveAccount({ ...a, ...patch }));

  if (!clients.length && !books.accounts.length) return <Card><EmptyState icon={<UserRound size={22} />} title="No clients yet" body="Add each client under People (marked “Owns accounts”, with their client number), then come back here to choose the platforms they have accounts on." /></Card>;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <Input className="!w-64 !pl-8" placeholder="Client, number, platform…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        </div>
        <Select className="!w-60" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Show">
          <option value="all">All accounts ({books.accounts.length})</option>
          <option value="has_work">Has work now ({count("has_work")})</option>
          <option value="needs_tasker">Has work, no tasker helping ({count("needs_tasker")})</option>
          <option value="follow_up">Check-in due ({count("follow_up")})</option>
          <optgroup label="By status">{(Object.keys(ACCOUNT_STATUSES) as KnownStatus[]).map((k) => <option key={k} value={k}>{ACCOUNT_STATUSES[k].label} ({books.accounts.filter((a) => statusOf(a).key === k).length})</option>)}</optgroup>
        </Select>
        <span className="text-xs text-muted">Only the manager sees this screen.</span>
      </div>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      {groups.length === 0 && <p className="text-sm text-muted">Nothing matches.</p>}
      {groups.map(({ client, list }) => (
        <Card key={client?.id ?? "none"}>
          <CardHeader
            title={client ? client.name : "Accounts without a client"}
            icon={<UserRound size={16} />}
            subtitle={client ? [client.clientNo ? `Client no. ${client.clientNo}` : "No client number", client.contact, `${list.length} account${list.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ") : "Give each of these an owner under Accounts"}
            right={client ? <span className="flex gap-1"><FileButton file={client.file} name={client.name} onClick={() => setFileOf(client.id)} /><Button size="sm" variant="soft" icon={<ListPlus size={14} />} onClick={() => setPicker(client)}>Add accounts</Button></span> : undefined}
          />
          {list.length === 0 ? <p className="px-5 pb-4 text-sm text-muted">No accounts yet. Use “Add accounts” to tick the platforms this client is on.</p> : (
            <Table head={["Account", "Status", "Work", "Taskers helping", "Revenue", "Tax held", ""]} className="px-2 pb-3">
              {list.map((a) => {
                const s = summaries.get(a.id)!;
                const st = statusOf(a);
                const known = st.key in ACCOUNT_STATUSES;
                const needs = !!a.hasWork && a.memberIds.length === 0;
                return (
                  <tr key={a.id} className={cx(!a.active && "opacity-50")}>
                    <td className={td}>
                      <button type="button" className="text-left font-medium hover:text-accent" onClick={() => setDetail(a.id)}>{platformById(a.platformId)?.name ?? a.name}</button>
                      <span className="ml-1.5"><TypePill type={a.workType} /></span>
                      {followUpDue(a, day) && <span className="ml-1.5" title={`Check in was due ${a.followUpOn}`}><Pill tone="var(--warning)"><BellRing size={9} className="inline -mt-0.5" /> check in</Pill></span>}
                    </td>
                    <td className={td}>
                      <select aria-label={`Status of ${a.name}`} value={known ? st.key : "__own"} onChange={(e) => e.target.value !== "__own" && void save(a, { status: e.target.value })} className="h-7 rounded-lg border border-line bg-transparent px-1.5 text-xs font-semibold" style={{ color: st.tone }}>
                        {(Object.keys(ACCOUNT_STATUSES) as KnownStatus[]).map((k) => <option key={k} value={k}>{ACCOUNT_STATUSES[k].label}</option>)}
                        {!known && <option value="__own">{st.label}</option>}
                      </select>
                    </td>
                    <td className={td}>
                      <button type="button" aria-pressed={!!a.hasWork} onClick={() => void save(a, { hasWork: !a.hasWork })} title={a.hasWork ? a.workNote || "Has work. Click to mark as no work." : "No work now. Click to mark as having work."} className={cx("h-7 px-2 rounded-lg border text-xs font-medium inline-flex items-center gap-1", a.hasWork ? "border-success text-success" : "border-line text-muted")}>
                        <Briefcase size={11} /> {a.hasWork ? "Has work" : "No work"}
                      </button>
                    </td>
                    <td className={`${td} text-xs`}>
                      {a.memberIds.length ? a.memberIds.map((m) => books.people.find((p) => p.id === m)?.name).filter(Boolean).join(", ") : needs ? <span className="text-warning font-medium">Nobody yet</span> : <span className="text-muted">—</span>}
                    </td>
                    <td className={num}>{money(s.revenue, a.currency)}</td>
                    <td className={num} style={s.taxDue > 0 ? { color: "var(--warning)" } : undefined}>{money(s.taxDue, a.currency)}</td>
                    <td className={`${td} text-right whitespace-nowrap`}>
                      <Button size="sm" variant="ghost" onClick={() => setDetail(a.id)}>Open</Button>
                      <Button size="sm" variant="ghost" icon={<Pencil size={13} />} aria-label={`Edit ${a.name}`} onClick={() => onEditAccount(a)} />
                    </td>
                  </tr>
                );
              })}
            </Table>
          )}
        </Card>
      ))}
      <PrivateFileDialog target={fileOf ? { kind: "person", id: fileOf } : null} onClose={() => setFileOf(null)} />
      <PlatformPicker client={picker} onClose={() => setPicker(null)} />
      {detail && <AccountDetail id={detail} onClose={() => setDetail(null)} onEdit={(a) => { setDetail(null); onEditAccount(a); }} />}
    </div>
  );
}

// ------------------------------------------------------------------ the catalogue

export function PlatformsTab() {
  const list = useAccounts((s) => s.books.accounts);
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | WorkType>("all");
  const used = new Map<string, number>();
  for (const a of list) if (a.platformId) used.set(a.platformId, (used.get(a.platformId) ?? 0) + 1);
  const shown = PLATFORMS.filter((p) => (type === "all" || p.type === type) && (!q.trim() || `${p.name} ${p.note} ${PLATFORM_CATEGORIES[p.category]}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <Card>
      <CardHeader title="Platforms" icon={<Building2 size={16} />} subtitle={`${PLATFORMS.length} platforms, checked in December 2026. “Paid as” is the usual arrangement in the US; each account's contract decides.`} />
      <div className="px-5 pb-3 flex flex-wrap gap-2">
        <Input className="!w-64" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search platforms" />
        <Select className="!w-48" value={type} onChange={(e) => setType(e.target.value as "all" | WorkType)} aria-label="Paid as">
          <option value="all">1099 and W-2</option>
          <option value="1099">1099 contractor</option>
          <option value="W2">W-2 employee</option>
          <option value="either">Depends on the role</option>
        </Select>
      </div>
      <Table head={["Platform", "Kind", "Paid as", "About", "Your accounts"]} className="px-2 pb-3">
        {shown.map((p) => (
          <tr key={p.id}>
            <td className={`${td} font-medium whitespace-nowrap`}>{p.name}</td>
            <td className={`${td} text-xs text-fg-2 whitespace-nowrap`}>{PLATFORM_CATEGORIES[p.category]}</td>
            <td className={td}><TypePill type={p.type} /></td>
            <td className={`${td} text-xs text-fg-2`}>{p.note}</td>
            <td className={`${td} tabular text-center`}>{used.get(p.id) ?? "—"}</td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}
