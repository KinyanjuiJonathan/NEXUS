import { useEffect, useState } from "react";
import { CheckCircle2, ChevronDown, Circle, Eye, KeyRound, Package, RefreshCw, RotateCcw, Rocket, ShieldCheck, Undo2 } from "lucide-react";
import { nexus } from "@/store";
import { native, openExternal, previewOpen, releaseKeyClear, releaseKeySet, releaseApprove, releaseKeyStatus, releaseList, releasePublish, releaseRollBack, releaseWithdraw, type ReleaseRow } from "@/lib/platform";
import { isNewer } from "@/lib/updates";
import { bundleOf } from "@/lib/releaseControl";
import { confirm } from "./Confirm";
import { Button, Input, cx } from "./ui";

const TOKEN_PAGE = "https://github.com/settings/personal-access-tokens/new";
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
const version = (tag: string) => tag.replace(/^v/i, "");
/** Release notes without the hidden data-format marker. */
const notesOf = (r: ReleaseRow) => r.notes.replace(/<!--[\s\S]*?-->/g, "").trim();

function Notes({ row }: { row: ReleaseRow }) {
  const [open, setOpen] = useState(false);
  const text = notesOf(row);
  if (!text) return null;
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs text-accent inline-flex items-center gap-1">
        <ChevronDown size={12} className={cx("transition", open && "rotate-180")} /> {open ? "Hide what changed" : "What changed"}
      </button>
      {open && <pre className="mt-1.5 max-h-[260px] overflow-auto scroll-y whitespace-pre-wrap text-[12px] leading-relaxed text-fg-2 font-sans rounded-lg bg-hover p-3">{text}</pre>}
    </div>
  );
}

/** Connecting the GitHub key: the one thing that makes this PC the one that controls releases. */
function Connect({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs text-muted hover:text-accent inline-flex items-center gap-1.5 self-start">
        <KeyRound size={12} /> I publish NEXUS updates
      </button>
    );
  }
  const connect = async () => {
    setBusy(true);
    try {
      const repo = await releaseKeySet(key);
      setKey("");
      nexus().toast({ kind: "success", title: "Release control connected", body: `This PC now controls the releases of ${repo}. The key is kept in Windows Credential Manager.`, ttl: 7000 });
      onDone();
    } catch (e) {
      nexus().toast({ kind: "error", title: "The key was not accepted", body: errText(e), ttl: 9000 });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xl border border-line p-4 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <KeyRound size={16} className="text-accent" />
        <p className="text-sm font-medium">Connect release control</p>
      </div>
      <p className="text-xs text-muted leading-relaxed">
        Approving, withdrawing and rolling back change the NEXUS releases on GitHub, so this PC needs a GitHub key that can do only that. You make it once on GitHub; it is kept in Windows Credential Manager on this PC alone, so nobody else's NEXUS can publish.
      </p>
      <ol className="text-xs text-fg-2 leading-relaxed list-decimal pl-5 flex flex-col gap-1">
        <li>
          <button type="button" className="text-accent underline" onClick={() => void openExternal(TOKEN_PAGE).catch(() => {})}>Open GitHub's page for a new key</button> (signed in as KinyanjuiJonathan).
        </li>
        <li>Name it <b>NEXUS releases</b> and pick an expiry (a year is fine).</li>
        <li>Under <b>Repository access</b>, choose <b>Only select repositories</b> and pick <b>NEXUS</b>.</li>
        <li>Under <b>Permissions → Repository permissions</b>, set <b>Contents</b> and <b>Issues</b> to <b>Read and write</b>. Nothing else is needed.</li>
        <li>Press <b>Generate token</b>, copy it (it starts with <code>github_pat_</code>) and paste it below.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Input type="password" autoComplete="off" spellCheck={false} placeholder="github_pat_…" value={key} onChange={(e) => setKey(e.target.value)} className="flex-1 min-w-[240px] font-mono" aria-label="GitHub key" />
        <Button variant="primary" icon={<ShieldCheck size={14} />} disabled={busy || key.trim().length < 20} onClick={() => void connect()}>{busy ? "Checking…" : "Connect"}</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}

/**
 * Settings → About → Release control, on the PC that publishes NEXUS: the test builds waiting
 * for approval (preview, approve, withdraw), the version everyone runs, and earlier versions to
 * roll back to.
 */
export function ReleaseControl() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [rows, setRows] = useState<ReleaseRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = async () => {
    setProblem(null);
    try {
      setRows(await releaseList());
    } catch (e) {
      setProblem(errText(e));
    }
  };
  useEffect(() => {
    if (!native) return setConnected(false);
    void releaseKeyStatus().then((c) => {
      setConnected(c);
      if (c) void load();
    });
  }, []);

  if (!native || connected === null) return null;
  if (!connected) return <Connect onDone={() => { setConnected(true); void load(); }} />;

  const bundle = bundleOf(rows ?? []);
  const latest = bundle.latest;
  const waiting = [...bundle.builds].reverse();
  const earlier = (rows ?? []).filter((r) => !r.prerelease && !r.withdrawn && !r.latest && latest && isNewer(latest.tag, r.tag)).slice(0, 6);
  const withdrawn = (rows ?? []).filter((r) => r.withdrawn).slice(0, 4);

  const act = async (id: string, run: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await run();
      nexus().toast({ kind: "success", title: done, ttl: 8000 });
      await load();
    } catch (e) {
      nexus().toast({ kind: "error", title: "That didn't work", body: errText(e), ttl: 10_000 });
    } finally {
      setBusy(null);
    }
  };

  const preview = async (r: ReleaseRow) => {
    setBusy(`preview-${r.tag}`);
    const wait = nexus().toast({ kind: "info", title: `Preparing NEXUS Preview ${version(r.tag)}…`, body: "Copying your data and downloading the preview. It opens by itself next to this NEXUS, which keeps running.", keep: true, ttl: 0 });
    try {
      await previewOpen(r.previewUrl, r.previewSha256);
      nexus().dismissToast(wait);
      nexus().toast({ kind: "success", title: "NEXUS Preview is installing", body: "It opens in a moment, with a copy of your data. Work in it as usual and tick off the checks; nothing you do there changes your real data.", ttl: 12_000 });
    } catch (e) {
      nexus().dismissToast(wait);
      nexus().toast({ kind: "error", title: "The preview could not be opened", body: errText(e), ttl: 10_000 });
    } finally {
      setBusy(null);
    }
  };

  const approve = (r: ReleaseRow, on: boolean) =>
    act(`approve-${r.tag}`, () => releaseApprove(r.tag, on), on ? `${version(r.tag)} is approved for the next update` : `Approval of ${version(r.tag)} taken back`);

  /** Release the bundle: publish the newest test build, which holds every change before it. */
  const release = async (force = false) => {
    const n = bundle.newest;
    if (!n) return;
    const list = bundle.builds.map((b) => version(b.tag)).join(", ");
    const missing = bundle.builds.filter((b) => !b.approved).map((b) => version(b.tag));
    const ok = await confirm({
      title: `Release ${version(n.tag)} to everyone?`,
      body:
        (bundle.builds.length > 1 ? `One update with every change in ${list}. ` : "") +
        (force && missing.length ? `Not approved yet: ${missing.join(", ")}. ` : "") +
        "Every copy of NEXUS installs it by itself the next time it checks (at start-up and once a day), with the full list of changes. You can roll back afterwards.",
      confirmLabel: "Release",
      danger: force && missing.length > 0,
    });
    if (ok) await act(`release-${n.tag}`, () => releasePublish(n.tag), `${version(n.tag)} is released: every copy will update to it`);
  };

  const withdraw = async (r: ReleaseRow) => {
    const ok = await confirm({ title: `Withdraw test build ${version(r.tag)}?`, body: "Nobody will be offered it. Its page stays on GitHub, marked withdrawn.", confirmLabel: "Withdraw", danger: true });
    if (ok) await act(`withdraw-${r.tag}`, () => releaseWithdraw(r.tag), `Test build ${version(r.tag)} is withdrawn`);
  };

  const rollBack = async (r: ReleaseRow) => {
    const cur = latest ? version(latest.tag) : "the current version";
    const ok = await confirm({
      title: `Roll everyone back to ${version(r.tag)}?`,
      body: `${cur} is withdrawn and ${version(r.tag)} becomes the version everyone runs. Every copy on ${cur} goes back to ${version(r.tag)} by itself the next time it checks; their data is kept.`,
      confirmLabel: `Roll back to ${version(r.tag)}`,
      danger: true,
    });
    if (ok) await act(`rollback-${r.tag}`, () => releaseRollBack(r.tag), `Rolled back: everyone goes back to ${version(r.tag)}`);
  };

  const sameFormat = (r: ReleaseRow) => latest != null && r.schema != null && latest.schema != null && r.schema === latest.schema;

  return (
    <div className="rounded-xl border border-line p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Rocket size={16} className="text-accent" />
        <p className="text-sm font-medium">Release control</p>
        <span className="text-[11px] text-muted">this PC decides which version every copy of NEXUS runs</span>
        <div className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={() => void load()}>Refresh</Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              if (!(await confirm({ title: "Disconnect release control?", body: "The GitHub key is removed from this PC. You can connect it again later.", confirmLabel: "Disconnect" }))) return;
              await releaseKeyClear();
              setConnected(false);
              setRows(null);
            }}
          >
            Disconnect
          </Button>
        </div>
      </div>
      {problem && <p className="text-xs text-danger">{problem}</p>}
      {!rows && !problem && <p className="text-xs text-muted">Reading the releases…</p>}

      {rows && (
        <>
          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Package size={14} className="text-accent" />
              <p className="text-[10px] uppercase tracking-widest text-muted">Next update</p>
              {bundle.builds.length > 0 && <span className="text-[11px] text-muted">{bundle.approved} of {bundle.builds.length} approved</span>}
            </div>
            {waiting.length === 0 && <p className="text-xs text-muted">No test builds. When I publish one, it appears here.</p>}
            {waiting.length > 0 && (
              <div className="rounded-lg border border-line p-3 flex flex-col gap-2">
                <p className="text-xs text-muted leading-relaxed">
                  Test builds collect here until you release them. Each one holds every change before it, so trying the newest one in the preview tries them all. Approve each change as you're happy with it, then release them together as one update.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" icon={<Rocket size={13} />} disabled={!!busy || !bundle.ready} onClick={() => void release()} title={bundle.ready ? "" : "Approve every test build first"}>
                    {busy?.startsWith("release-") ? "Releasing…" : bundle.builds.length > 1 ? `Release all ${bundle.builds.length} as ${version(bundle.newest!.tag)}` : `Release ${version(bundle.newest!.tag)}`}
                  </Button>
                  {bundle.newest && (
                    <Button size="sm" variant="outline" icon={<Eye size={13} />} disabled={!!busy || !bundle.newest.previewUrl || bundle.newest.previewSha256.length !== 64} onClick={() => void preview(bundle.newest!)} title="Install NEXUS Preview with a copy of your data and try every change in this update for real">
                      {busy === `preview-${bundle.newest.tag}` ? "Preparing…" : "Preview the whole update"}
                    </Button>
                  )}
                  {!bundle.ready && (
                    <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void release(true)}>Release without every approval…</Button>
                  )}
                </div>
              </div>
            )}
            {waiting.map((r) => (
              <div key={r.tag} className={cx("rounded-lg border p-3 flex flex-col gap-2", r.approved ? "border-[color-mix(in_oklab,var(--success)_45%,transparent)]" : "border-[color-mix(in_oklab,var(--accent)_45%,transparent)] bg-[color-mix(in_oklab,var(--accent)_6%,transparent)]")}>
                <div className="flex flex-wrap items-center gap-2">
                  {r.approved ? <CheckCircle2 size={15} className="text-success" /> : <Circle size={15} className="text-muted" />}
                  <b className="text-sm">{version(r.tag)}</b>
                  <span className={cx("text-[10.5px] px-2 h-5 inline-flex items-center rounded-full font-semibold", r.approved ? "bg-[color-mix(in_oklab,var(--success)_16%,transparent)] text-success" : "bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] text-accent")}>{r.approved ? "approved" : "waiting"}</span>
                  <span className="text-[11px] text-muted">{day(r.publishedAt)}</span>
                </div>
                <Notes row={r} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant={r.approved ? "ghost" : "outline"} icon={r.approved ? <Undo2 size={13} /> : <CheckCircle2 size={13} />} disabled={!!busy} onClick={() => void approve(r, !r.approved)}>
                    {r.approved ? "Take back approval" : "Approve"}
                  </Button>
                  {r !== bundle.newest && (
                    <Button size="sm" variant="ghost" icon={<Eye size={13} />} disabled={!!busy || !r.previewUrl || r.previewSha256.length !== 64} onClick={() => void preview(r)}>
                      {busy === `preview-${r.tag}` ? "Preparing…" : "Preview this one"}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" icon={<Undo2 size={13} />} disabled={!!busy} onClick={() => void withdraw(r)}>Withdraw</Button>
                </div>
              </div>
            ))}
            {waiting.length > 1 && (
              <p className="text-[11px] text-muted leading-relaxed">Withdrawing a test build hides it, but its change is still inside the builds after it. To leave a change out of the update, ask for it to be taken out; a new test build then replaces it.</p>
            )}
          </section>

          <section className="flex flex-col gap-1.5">
            <p className="text-[10px] uppercase tracking-widest text-muted">Everyone runs</p>
            {latest ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <b>{version(latest.tag)}</b>
                <span className="text-[11px] text-muted">{day(latest.publishedAt)}</span>
                {latest.tag.replace(/^v/i, "") === __APP_VERSION__ && <span className="text-[11px] text-success">this PC too</span>}
              </div>
            ) : (
              <p className="text-xs text-muted">No full release yet.</p>
            )}
          </section>

          {earlier.length > 0 && (
            <section className="flex flex-col gap-1.5">
              <p className="text-[10px] uppercase tracking-widest text-muted">Roll back to an earlier version</p>
              {earlier.map((r) => (
                <div key={r.tag} className="flex flex-wrap items-center gap-2 text-sm py-1 border-t border-line first:border-t-0">
                  <span className="w-16">{version(r.tag)}</span>
                  <span className="text-[11px] text-muted w-28">{day(r.publishedAt)}</span>
                  {sameFormat(r) ? (
                    <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} disabled={!!busy} onClick={() => void rollBack(r)}>Roll back to this</Button>
                  ) : (
                    <span className="text-[11px] text-muted">Can't roll back: {r.schema == null || latest?.schema == null ? "its data format isn't known" : "it uses a different data format, so it couldn't open today's data"}</span>
                  )}
                </div>
              ))}
            </section>
          )}

          {withdrawn.length > 0 && (
            <p className="text-[11px] text-muted">Withdrawn: {withdrawn.map((r) => version(r.tag)).join(", ")}</p>
          )}
        </>
      )}
    </div>
  );
}
