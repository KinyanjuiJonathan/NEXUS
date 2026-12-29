import { useEffect, useState } from "react";
import { Download, RefreshCw, Users as UsersIcon } from "lucide-react";
import { confirm } from "@/components/Confirm";
import { Button, Card, CardHeader, Field, Input } from "@/components/ui";
import { native, usageConnect, usageDisconnect, usageDownloads, usageStats, type Downloads, type UsageStats } from "@/lib/platform";
import { Figure } from "./parts";

const label = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Every day (or week) from the first to the last, with zero where nothing was recorded. */
export function fillDays(rows: { day: string; pcs: number }[], days: number, today: string): { day: string; pcs: number }[] {
  const have = new Map(rows.map((r) => [r.day, r.pcs]));
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, pcs: have.get(day) ?? 0 };
  });
}

function Bars({ rows, unit }: { rows: { day: string; pcs: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.pcs));
  return (
    <div>
      <div className="flex items-end gap-[3px] h-28 border-b border-line" role="img" aria-label={rows.map((r) => `${label(r.day)}: ${r.pcs}`).join(", ")}>
        {rows.map((r) => (
          <div key={r.day} title={`${label(r.day)}: ${r.pcs} ${unit}`} className="flex-1 h-full flex items-end">
            <div className="w-full rounded-t-[3px] bg-accent" style={{ height: `${(r.pcs / max) * 100}%`, minHeight: r.pcs ? 3 : 0 }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10.5px] text-muted mt-1 tabular"><span>{rows[0] && label(rows[0].day)}</span><span>most: {Math.max(0, ...rows.map((r) => r.pcs))}</span><span>{rows.length > 0 && label(rows[rows.length - 1].day)}</span></div>
    </div>
  );
}

function Shares({ rows, total }: { rows: { name: string; pcs: number }[]; total: number }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="flex justify-between"><span>{r.name}</span><span className="tabular text-fg-2">{r.pcs}</span></div>
          <div className="h-1.5 rounded-full bg-hover mt-0.5"><div className="h-full rounded-full bg-accent" style={{ width: `${(r.pcs / Math.max(1, total)) * 100}%` }} /></div>
        </li>
      ))}
      {rows.length === 0 && <li className="text-sm text-muted">Nothing yet.</li>}
    </ul>
  );
}

export function UsersView({ stats }: { stats: UsageStats }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="px-5 pb-5 flex flex-col gap-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Figure label="Used today" value={String(stats.today)} />
        <Figure label="Last 7 days" value={String(stats.week)} />
        <Figure label="Last 30 days" value={String(stats.month)} />
        <Figure label="PCs ever" value={String(stats.installs)} />
      </div>
      <section>
        <h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-2">PCs using NEXUS each day</h4>
        <Bars rows={fillDays(stats.daily, 30, today)} unit="PCs" />
      </section>
      <div className="grid md:grid-cols-3 gap-6">
        <section><h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-2">Version (last 30 days)</h4><Shares total={stats.month} rows={stats.versions.map((v) => ({ name: v.version, pcs: v.pcs }))} /></section>
        <section><h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-2">Windows (last 30 days)</h4><Shares total={stats.month} rows={stats.windows.map((v) => ({ name: v.windows, pcs: v.pcs }))} /></section>
        <section>
          <h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-2">New PCs by week</h4>
          <ul className="text-sm flex flex-col gap-1">{[...stats.new_weekly].reverse().slice(0, 8).map((w) => <li key={w.week} className="flex justify-between"><span>Week of {label(w.week)}</span><span className="tabular text-fg-2">{w.pcs}</span></li>)}{stats.new_weekly.length === 0 && <li className="text-muted">Nothing yet.</li>}</ul>
        </section>
      </div>
      <p className="text-[11px] text-muted leading-relaxed">Counts PCs, not people: someone with two PCs counts twice. PCs that have not been online yet, or that run a version before 1.1.63, are missing. The first contact can also be blocked by a firewall. Days are in UTC.</p>
    </div>
  );
}

export function DownloadsView({ rows }: { rows: Downloads[] }) {
  const [all, setAll] = useState(false);
  const total = rows.reduce((n, r) => n + r.count, 0);
  return (
    <div className="px-5 pb-5 flex flex-col gap-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Figure label="All downloads" value={String(total)} />
        {rows[0] && <Figure label={`Newest, ${rows[0].version}`} value={String(rows[0].count)} />}
      </div>
      <Shares total={Math.max(1, ...rows.map((r) => r.count))} rows={(all ? rows : rows.slice(0, 6)).map((r) => ({ name: `${r.version} · ${label(r.day)}`, pcs: r.count }))} />
      {rows.length > 6 && <Button size="sm" variant="ghost" className="self-start" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${rows.length} versions`}</Button>}
      <p className="text-[11px] text-muted leading-relaxed">Every time an installer was fetched from GitHub. A PC that updates itself is counted again for each version, and so are tests, so this is always higher than the number of PCs. NEXUS Preview is left out.</p>
    </div>
  );
}

/** Downloads come from GitHub's public numbers, so they show without the manager code. */
function DownloadsCard() {
  const [rows, setRows] = useState<Downloads[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => {
    setError(null);
    usageDownloads().then(setRows).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (native) load();
  }, []);
  return (
    <Card>
      <CardHeader title="Downloads" icon={<Download size={16} />} subtitle="How often each version was downloaded" right={<Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} disabled={!native} onClick={load}>Refresh</Button>} />
      {error ? <p role="alert" className="px-5 pb-5 text-sm text-danger">{error}</p> : rows ? <DownloadsView rows={rows} /> : <p className="px-5 pb-5 text-sm text-muted">{native ? "Reading the numbers…" : "This works in the NEXUS desktop app."}</p>}
    </Card>
  );
}

/** How many PCs use NEXUS. Needs the manager code from Supabase, asked for once. */
export function UsersTab() {
  const [stats, setStats] = useState<UsageStats | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<UsageStats | null>) => {
    setBusy(true);
    setError(null);
    try {
      setStats(await work());
      setCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStats((s) => s ?? null);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (native) void run(usageStats);
    else setStats(null);
  }, []);
  const disconnect = async () => {
    if (!(await confirm({ title: "Remove the manager code from this PC?", body: "The counting goes on. To see the numbers again you need the code.", confirmLabel: "Remove" }))) return;
    await usageDisconnect().catch((e) => setError(String(e)));
    setStats(null);
  };
  return (
    <div className="flex flex-col gap-5">
    <Card>
      <CardHeader title="Users" icon={<UsersIcon size={16} />} subtitle="How many PCs use NEXUS" right={stats ? <span className="flex gap-1"><Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} disabled={busy} onClick={() => void run(usageStats)}>Refresh</Button><Button size="sm" variant="ghost" onClick={() => void disconnect()}>Disconnect</Button></span> : undefined} />
      {error && <p role="alert" className="px-5 pb-3 text-sm text-danger">{error}</p>}
      {stats === undefined && !error && <p className="px-5 pb-5 text-sm text-muted">Reading the numbers…</p>}
      {stats && <UsersView stats={stats} />}
      {stats === null && (
        <form className="px-5 pb-5 flex flex-col gap-3 max-w-xl" onSubmit={(e) => { e.preventDefault(); void run(() => usageConnect(code)); }}>
          <Field label="Manager code" hint="The 64 characters Supabase showed after you ran nexus-users.sql. It is kept in the Windows Credential Manager on this PC."><Input type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
          <Button type="submit" variant="primary" className="self-start" disabled={busy || !native || code.trim().length < 32}>{busy ? "Checking…" : "Show the numbers"}</Button>
          {!native && <p className="text-xs text-muted">This works in the NEXUS desktop app.</p>}
        </form>
      )}
    </Card>
    <DownloadsCard />
    </div>
  );
}
