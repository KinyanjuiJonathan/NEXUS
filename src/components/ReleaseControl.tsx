import { checkManagerPc } from "@/lib/managerPc";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Circle, Eye, Hourglass, KeyRound, Package, RefreshCw, RotateCcw, Rocket, ShieldCheck, Undo2 } from "lucide-react";
import { nexus, useNexus } from "@/store";
import { useUI } from "@/store/ui";
import { appFlavor, native, openExternal, previewOpen, releaseKeyClear, releaseKeySet, releaseApprove, releaseKeyStatus, releaseList, releasePublish, releaseRollBack, releaseWithdraw, type ReleaseRow } from "@/lib/platform";
import { checkForUpdate } from "./Updates";
import { formatWithZone } from "@/lib/time";
import { buildOf, isBuilding, bundleOf, fallbacks, releaseGate, upTo, type ReleaseLimit } from "@/lib/releaseControl";
import { confirm } from "./Confirm";
import { Button, Input, cx, Toggle } from "./ui";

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

/** The manager's own brake: how many releases may go out in how many days. */
function LimitSetting({ limit }: { limit: ReleaseLimit }) {
  const set = (x: Partial<ReleaseLimit>) => void nexus().setSetting("releaseLimit", { ...limit, ...x });
  const num = (k: "max" | "days", top: number, label: string) => (
    <Input type="number" min={1} max={top} value={limit[k]} disabled={!limit.enabled} aria-label={label} className="!w-16 !h-7 text-center" onChange={(e) => set({ [k]: Math.min(top, Math.max(1, Math.round(Number(e.target.value)) || 1)) })} />
  );
  return (
    <div className="flex flex-col gap-1">
      <Toggle checked={limit.enabled} onChange={(v) => set({ enabled: v })} label="Let updates build up before a release" description="Approved versions wait and go out together as one update." />
      <div className={cx("flex flex-wrap items-center gap-2 text-xs text-fg-2", !limit.enabled && "opacity-50")}>
        At most {num("max", 20, "Releases allowed")} release{limit.max === 1 ? "" : "s"} every {num("days", 90, "Days")} day{limit.days === 1 ? "" : "s"}
      </div>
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
  const { onApprove, limit, zone, hour12 } = useNexus((s) => ({ onApprove: s.settings.releaseOnApprove, limit: s.settings.releaseLimit, zone: s.settings.homeZone, hour12: s.settings.hour12 }));
  const [allBuilds, setAllBuilds] = useState(false);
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
  // The list keeps itself up to date: every minute while it is on screen, and on coming back to NEXUS.
  const working = useRef(false);
  working.current = busy !== null;
  useEffect(() => {
    if (!native || !connected) return;
    let last = Date.now();
    let gone = false;
    const again = (after: number) => {
      if (working.current || document.hidden || Date.now() - last < after) return;
      last = Date.now();
      void releaseList().then((r) => { if (!gone && !working.current) { setRows(r); setProblem(null); } }).catch(() => {});
    };
    const back = () => again(5_000);
    const timer = setInterval(() => again(55_000), 60_000);
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      gone = true;
      clearInterval(timer);
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, [connected]);

  if (!native || connected === null) return null;
  if (!connected) return <Connect onDone={() => { setConnected(true); void checkManagerPc(); void load(); }} />;

  const bundle = bundleOf(rows ?? []);
  const latest = bundle.latest;
  const waiting = [...bundle.builds].reverse();
  const earlier = fallbacks(rows ?? []).slice(0, 6);
  const gate = releaseGate(rows ?? [], limit, Date.now());
  const opens = gate.nextAt != null ? formatWithZone(gate.nextAt, zone, hour12) : "";
  /** Approving releases too, unless the limit says to wait. */
  const atOnce = onApprove && gate.open;
  const withdrawn = (rows ?? []).filter((r) => r.withdrawn).slice(0, 4);

  /** The version may have been built again since this list was read: approve and release only what is shown. */
  const unchanged = async (r: ReleaseRow) => {
    const cur = (await releaseList()).find((x) => x.tag === r.tag);
    if (cur && buildOf(cur.notes) === buildOf(r.notes) && !isBuilding(cur.notes)) return;
    await load();
    throw new Error(`${version(r.tag)} was built again with more changes. Preview it once more, then approve it.`);
  };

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
      // the version may have been built again since this list was read, with another installer and checksum
      const all = await releaseList();
      setRows(all);
      const cur = all.find((x) => x.tag === r.tag);
      if (!cur) throw new Error(`${version(r.tag)} is no longer on GitHub.`);
      if (isBuilding(cur.notes)) throw new Error(`${version(r.tag)} is being built again right now. Try again in about 15 minutes.`);
      await previewOpen(cur.previewUrl, cur.previewSha256);
      nexus().dismissToast(wait);
      nexus().toast({ kind: "success", title: "NEXUS Preview is installing", body: "It opens in a moment, with a copy of your data. Work in it as usual and tick off the checks; nothing you do there changes your real data.", ttl: 12_000 });
    } catch (e) {
      nexus().dismissToast(wait);
      nexus().toast({ kind: "error", title: "The preview could not be opened", body: errText(e), ttl: 10_000 });
    } finally {
      setBusy(null);
    }
  };

  const names = (list: ReleaseRow[]) => list.map((b) => version(b.tag)).join(", ");
  const EVERYONE = "Every copy of NEXUS moves to it by itself: each one checks at start-up and every hour, downloads it, and installs it when its user steps away or closes NEXUS.";

  /** Approve `r` and the builds before it (it contains them); with "release when I approve", send it to everyone too. */
  const approve = async (r: ReleaseRow) => {
    const list = upTo(bundle.builds, r);
    if (atOnce) {
      const ok = await confirm({
        title: `Approve ${version(r.tag)} and send it to everyone?`,
        body: `${list.length > 1 ? `It contains ${names(list)}. ` : ""}${EVERYONE} You can go back afterwards.`,
        confirmLabel: "Approve and release",
      });
      if (!ok) return;
    }
    await act(
      `approve-${r.tag}`,
      async () => {
        await unchanged(r);
        for (const b of list) if (!b.approved) await releaseApprove(b.tag, true);
        if (atOnce) await releasePublish(r.tag);
      },
      atOnce ? `${version(r.tag)} is approved and released: every copy moves to it` : gate.open ? `${version(r.tag)} is approved. Release it when you're ready` : `${version(r.tag)} is approved. It waits for the next release, from ${opens}`,
    );
  };
  const unapprove = (r: ReleaseRow) => act(`approve-${r.tag}`, () => releaseApprove(r.tag, false), `Approval of ${version(r.tag)} taken back`);

  /** Send the newest approved build to everyone, with everything before it. */
  const release = async () => {
    const t = bundle.target;
    if (!t) return;
    const ok = await confirm({
      title: gate.open ? `Release ${version(t.tag)} to everyone?` : `Release ${version(t.tag)} before your limit ends?`,
      danger: !gate.open,
      body: `${gate.open ? "" : `You set at most ${limit.max} release${limit.max === 1 ? "" : "s"} every ${limit.days} day${limit.days === 1 ? "" : "s"}, so the next one is due from ${opens}. Do this only for a fix that cannot wait: the ${limit.days} day${limit.days === 1 ? "" : "s"} then start again from now. `}${bundle.included.length > 1 ? `One update with every change in ${names(bundle.included)}. ` : ""}${EVERYONE} You can go back afterwards.`,
      confirmLabel: gate.open ? "Release" : "Release now anyway",
    });
    if (ok) await act(`release-${t.tag}`, async () => { await unchanged(t); await releasePublish(t.tag); }, `${version(t.tag)} is released: every copy moves to it`);
  };

  const withdraw = async (r: ReleaseRow) => {
    const ok = await confirm({ title: `Withdraw test build ${version(r.tag)}?`, body: "Nobody will be offered it. Its page stays on GitHub, marked withdrawn.", confirmLabel: "Withdraw", danger: true });
    if (ok) await act(`withdraw-${r.tag}`, () => releaseWithdraw(r.tag), `Test build ${version(r.tag)} is withdrawn`);
  };

  const rollBack = async (r: ReleaseRow) => {
    const cur = latest ? version(latest.tag) : "the current version";
    const ok = await confirm({
      title: `Take everyone back to ${version(r.tag)}?`,
      body: `${cur} is withdrawn and ${version(r.tag)} becomes the version everyone runs. Every copy on ${cur} goes back to it within about an hour, or when NEXUS is next started; their data is kept.`,
      confirmLabel: `Go back to ${version(r.tag)}`,
      danger: true,
    });
    if (!ok) return;
    await act(`rollback-${r.tag}`, () => releaseRollBack(r.tag), `Everyone goes back to ${version(r.tag)}`);
    // This PC can be ahead of everyone, on a test build that the roll-back does not touch.
    const mine = bundle.builds.find((b) => version(b.tag) === __APP_VERSION__);
    if (!mine) return;
    const too = await confirm({
      title: "Take this PC back as well?",
      body: `This PC runs the test build ${__APP_VERSION__}, which is newer than what everyone had, so it stays on it. To go back too, ${__APP_VERSION__} has to be withdrawn.`,
      confirmLabel: `Withdraw ${__APP_VERSION__} and go back`,
      danger: true,
    });
    if (!too) return;
    await act(`withdraw-${mine.tag}`, () => releaseWithdraw(mine.tag), `Test build ${__APP_VERSION__} is withdrawn`);
    await checkForUpdate(true);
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
              if (!(await confirm({ title: "Disconnect release control?", body: "The GitHub key is removed from this PC. Accounts is hidden too, because it only shows on the computer with the key; nothing in it is deleted. You can connect it again later.", confirmLabel: "Disconnect" }))) return;
              await releaseKeyClear();
              void checkManagerPc();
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
            <LimitSetting limit={limit} />
            <Toggle checked={onApprove} onChange={(v) => void nexus().setSetting("releaseOnApprove", v)} label="Release to everyone as soon as I approve" description={limit.enabled ? "On: approving sends it out at once when your limit allows it; if not, it waits and NEXUS reminds you. Off: approved versions wait until you press Release." : "On: approving a version sends it to every copy. Off: approved versions wait until you press Release."} />
            {!gate.open && (
              <div role="status" className="rounded-lg border border-[color-mix(in_oklab,var(--warning)_40%,transparent)] px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <Hourglass size={14} className="text-warning shrink-0" />
                <span className="text-fg-2"><b className="text-fg">Building up: {bundle.included.length} approved so far.</b> You can release from {opens}.</span>
                <span className="text-muted basis-full">Last release: {version(gate.recent[0].tag)}, {formatWithZone(gate.recent[0].at, zone, hour12)}. Going back to an earlier version is always possible.</span>
              </div>
            )}
            {waiting.length === 0 && <p className="text-xs text-muted">No test builds. When I publish one, it appears here.</p>}
            {waiting.length > 0 && (
              <div className="rounded-lg border border-line p-3 flex flex-col gap-2">
                <p className="text-xs text-muted leading-relaxed">
                  New changes are added to the same version until you release it; only then does the next number begin. Each time some are added it is built again, with a higher build number, and has to be approved again.
                </p>
                <div className="flex flex-wrap gap-2">
                  {bundle.target && (
                    <Button size="sm" variant={gate.open ? "primary" : "ghost"} icon={<Rocket size={13} />} disabled={!!busy || isBuilding(bundle.target.notes)} onClick={() => void release()}>
                      {busy?.startsWith("release-") ? "Releasing…" : gate.open ? `Release ${version(bundle.target.tag)} to everyone` : "Urgent fix: release now"}
                    </Button>
                  )}
                  {bundle.newest && (
                    <Button size="sm" variant="outline" icon={<Eye size={13} />} disabled={!!busy || isBuilding(bundle.newest.notes) || !bundle.newest.previewUrl || bundle.newest.previewSha256.length !== 64} onClick={() => void preview(bundle.newest!)} title="Install NEXUS Preview with a copy of your data and try every change in this update for real">
                      {busy === `preview-${bundle.newest.tag}` ? "Preparing…" : "Preview the whole update"}
                    </Button>
                  )}
                </div>
              </div>
            )}
            {(allBuilds ? waiting : waiting.slice(0, 5)).map((r) => (
              <div key={r.tag} className={cx("rounded-lg border p-3 flex flex-col gap-2", r.approved ? "border-[color-mix(in_oklab,var(--success)_45%,transparent)]" : "border-[color-mix(in_oklab,var(--accent)_45%,transparent)] bg-[color-mix(in_oklab,var(--accent)_6%,transparent)]")}>
                <div className="flex flex-wrap items-center gap-2">
                  {r.approved ? <CheckCircle2 size={15} className="text-success" /> : <Circle size={15} className="text-muted" />}
                  <b className="text-sm">{version(r.tag)}</b>
                  <span className={cx("text-[10.5px] px-2 h-5 inline-flex items-center rounded-full font-semibold", r.approved ? "bg-[color-mix(in_oklab,var(--success)_16%,transparent)] text-success" : "bg-[color-mix(in_oklab,var(--accent)_16%,transparent)] text-accent")}>{isBuilding(r.notes) ? "being built" : r.approved ? "approved" : "waiting"}</span>
                  {buildOf(r.notes) > 0 && <span className="text-[11px] text-muted tabular">build {buildOf(r.notes)}</span>}
                  <span className="text-[11px] text-muted">{day(r.publishedAt)}</span>
                </div>
                <Notes row={r} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant={r.approved ? "ghost" : "outline"} icon={r.approved ? <Undo2 size={13} /> : <CheckCircle2 size={13} />} disabled={!!busy || isBuilding(r.notes)} onClick={() => void (r.approved ? unapprove(r) : approve(r))}>
                    {r.approved ? "Take back approval" : atOnce ? "Approve and release" : "Approve"}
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
            {waiting.length > 5 && <Button size="sm" variant="ghost" className="self-start" onClick={() => setAllBuilds(!allBuilds)}>{allBuilds ? "Show only the newest 5" : `Show all ${waiting.length} builds`}</Button>}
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
                {earlier[0] && sameFormat(earlier[0]) && <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} disabled={!!busy} onClick={() => void rollBack(earlier[0])}>Withdraw it: everyone goes to {version(earlier[0].tag)}</Button>}
              </div>
            ) : (
              <p className="text-xs text-muted">No full release yet.</p>
            )}
          </section>

          {earlier.length > 0 && (
            <section className="flex flex-col gap-1.5">
              <p className="text-[10px] uppercase tracking-widest text-muted">Go back to an earlier approved version</p>
              {earlier.map((r) => (
                <div key={r.tag} className="flex flex-wrap items-center gap-2 text-sm py-1 border-t border-line first:border-t-0">
                  <span className="w-16">{version(r.tag)}</span>
                  <span className="text-[11px] text-muted w-28">{day(r.publishedAt)}</span>
                  {sameFormat(r) ? (
                    <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} disabled={!!busy} onClick={() => void rollBack(r)}>Go back to this</Button>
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

/** On the PC that publishes: say once, for each version, when the limit has passed and approved updates can go out. */
export function useReleaseReminder() {
  const ready = useNexus((s) => s.ready);
  useEffect(() => {
    if (!ready || !native) return;
    const look = async () => {
      const { releaseLimit, releaseReminded } = nexus().settings;
      if (!releaseLimit.enabled || (await appFlavor())?.preview || !(await releaseKeyStatus())) return;
      const rows = await releaseList();
      const { target, included } = bundleOf(rows);
      if (!target || target.tag === releaseReminded || !releaseGate(rows, releaseLimit, Date.now()).open) return;
      await nexus().setSetting("releaseReminded", target.tag);
      nexus().toast({
        kind: "info",
        title: `${included.length} approved update${included.length === 1 ? " is" : "s are"} ready to release`,
        body: `Your limit allows a release now. ${version(target.tag)} brings everything you approved.`,
        action: { label: "Open Release control", run: () => { useUI.getState().setView("settings"); useUI.getState().openSettings("about"); } },
        keep: true,
        ttl: 0,
      });
    };
    const quiet = () => void look().catch(() => {});
    const first = setTimeout(quiet, 90_000);
    const again = setInterval(quiet, 60 * 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [ready]);
}
