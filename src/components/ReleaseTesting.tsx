import { useEffect, useState } from "react";
import { Bug, CheckCircle2, ClipboardCheck, ExternalLink, FlaskConical, Rocket, XCircle } from "lucide-react";
import { nexus } from "@/store";
import { useUI, type View } from "@/store/ui";
import { appFlavor, openTypingLab, releaseApprove, releaseKeyStatus, releaseList, releasePublish, releaseReport, setOverlayVisible, type Flavor, type ReleaseRow } from "@/lib/platform";
import { buildOf, isBuilding, bundleChecks, bundleOf, checksFor, problemReport, readyToPublish, releaseGate, type CheckAction, type CheckMark, type ReleaseCheck } from "@/lib/releaseControl";
import { isNewer } from "@/lib/updates";
import { formatWithZone } from "@/lib/time";
import { confirm } from "./Confirm";
import { Button, Modal, Textarea, cx } from "./ui";

const TAG = `v${__APP_VERSION__}`;
const KEY = `nexus.preview.marks.${__APP_VERSION__}`;
const isNewerTag = (a: string, b: string) => isNewer(a, b);
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function loadMarks(): Record<string, CheckMark> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, CheckMark>;
  } catch {
    return {};
  }
}

async function openPlace(a: CheckAction) {
  if (a === "lab") return openTypingLab();
  if (a === "overlay-typer") {
    await nexus().setSetting("overlayFace", "typer");
    return setOverlayVisible(true);
  }
  useUI.getState().setView(a as View);
}

function CheckRow({ check, mark, onMark }: { check: ReleaseCheck; mark?: CheckMark; onMark: (m: CheckMark | undefined) => void }) {
  return (
    <li className={cx("rounded-xl border p-3 flex flex-col gap-2", mark?.mark === "works" ? "border-[color-mix(in_oklab,var(--success)_50%,transparent)]" : mark?.mark === "problem" ? "border-[color-mix(in_oklab,var(--danger)_50%,transparent)]" : "border-line")}>
      <div className="flex items-start gap-2">
        {mark?.mark === "works" ? <CheckCircle2 size={16} className="text-success mt-0.5 shrink-0" /> : mark?.mark === "problem" ? <XCircle size={16} className="text-danger mt-0.5 shrink-0" /> : <span className="h-4 w-4 mt-0.5 rounded-full border border-line shrink-0" />}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">{check.title}</p>
          <p className="text-xs text-muted leading-relaxed">{check.how}</p>
        </div>
        {check.open && (
          <Button size="sm" variant="ghost" icon={<ExternalLink size={12} />} onClick={() => void openPlace(check.open!).catch(() => {})}>Try it</Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pl-6">
        <button type="button" className="ot-chip" aria-pressed={mark?.mark === "works"} onClick={() => onMark(mark?.mark === "works" ? undefined : { mark: "works" })}>✓ Works</button>
        <button type="button" className="ot-chip" aria-pressed={mark?.mark === "problem"} onClick={() => onMark(mark?.mark === "problem" ? undefined : { mark: "problem", note: mark?.note })}>✗ Problem</button>
      </div>
      {mark?.mark === "problem" && (
        <Textarea rows={2} className="ml-6 w-[calc(100%-1.5rem)] text-xs" placeholder="What happened? (sent with the report)" value={mark.note ?? ""} onChange={(e) => onMark({ mark: "problem", note: e.target.value })} />
      )}
    </li>
  );
}

/**
 * The checklist of this test build: try each change for real, mark it, then approve or report.
 * It covers every test build since the latest full release (this one holds them all), grouped by
 * version, so the whole next update is tried in one go.
 */
function TestPanel({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<ReleaseRow[] | null>(null);
  const [marks, setMarks] = useState<Record<string, CheckMark>>(loadMarks);
  const [extra, setExtra] = useState("");
  const [key, setKey] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void releaseKeyStatus().then((k) => {
      setKey(k);
      if (k) void releaseList().then(setRows).catch(() => {});
    });
  }, []);
  const bundle = rows ? bundleOf(rows) : null;
  const gate = releaseGate(rows ?? [], nexus().settings.releaseLimit, Date.now());
  const groups = bundle ? bundleChecks(__APP_VERSION__, bundle.latest?.tag ?? null) : [{ version: __APP_VERSION__, checks: checksFor(__APP_VERSION__) }];
  // ids are made unique per version, since versions can reuse one
  const checks: ReleaseCheck[] = groups.flatMap((g) => g.checks.map((c) => ({ ...c, id: g.version === __APP_VERSION__ ? c.id : `${g.version}:${c.id}` })));
  const versionOf = (id: string) => (id.includes(":") ? id.split(":")[0] : __APP_VERSION__);
  /** The test builds this approval covers: this one and those before it in the bundle. */
  const covered = (bundle?.builds ?? []).filter((b) => !isNewerTag(b.tag, TAG));
  const isNewest = !bundle || bundle.newest?.tag === TAG;
  const mark = (id: string, m: CheckMark | undefined) => {
    const next = { ...marks };
    if (m) next[id] = m;
    else delete next[id];
    setMarks(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* not essential */
    }
  };
  const ready = readyToPublish(checks, marks);
  const report = problemReport(checks, marks, extra);
  const done = checks.filter((c) => marks[c.id]).length;

  /** Mark every test build up to this one approved on GitHub. */
  const approveAll = async () => {
    const cur = (await releaseList()).find((r) => r.tag === TAG);
    if (cur && __APP_BUILD_NO__ > 0 && (isBuilding(cur.notes) || buildOf(cur.notes) > __APP_BUILD_NO__)) throw new Error(`${__APP_VERSION__} was built again with more changes than this preview has. Open the preview again from Release control in your normal NEXUS.`);
    for (const b of covered.length ? covered : [{ tag: TAG, approved: false }]) if (!b.approved) await releaseApprove(b.tag, true);
  };
  const approve = async () => {
    setBusy(true);
    try {
      await approveAll();
      nexus().toast({ kind: "success", title: "Approved for the next update", body: "Release it from Release control in your normal NEXUS when you're ready, together with anything else waiting. You can close NEXUS Preview.", ttl: 12_000 });
      onClose();
    } catch (e) {
      nexus().toast({ kind: "error", title: "It could not be approved", body: errText(e), ttl: 10_000 });
    } finally {
      setBusy(false);
    }
  };
  const publish = async () => {
    const all = covered.map((b) => b.tag.replace(/^v/i, ""));
    const ok = await confirm({
      title: `Release ${__APP_VERSION__} to everyone?`,
      body: `${all.length > 1 ? `One update with every change in ${all.join(", ")}. ` : ""}Every check works. It becomes the version every copy of NEXUS runs, and each one installs it by itself the next time it checks. Your normal NEXUS too. You can roll back from Release control.`,
      confirmLabel: "Release",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await approveAll();
      await releasePublish(TAG);
      nexus().toast({ kind: "success", title: `${__APP_VERSION__} is published`, body: "Every copy of NEXUS installs it the next time it checks, at start-up or once a day. Your normal NEXUS updates the same way. You can close NEXUS Preview.", ttl: 15_000 });
      onClose();
    } catch (e) {
      nexus().toast({ kind: "error", title: "It could not be published", body: errText(e), ttl: 10_000 });
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    if (!report) return;
    setBusy(true);
    try {
      const url = await releaseReport(TAG, report.title, report.body);
      nexus().toast({ kind: "success", title: "Problem reported", body: `It's on GitHub${url ? ` (${url.replace(/^https:\/\/github.com\//, "")})` : ""}. The test build stays unpublished until a fixed one replaces it.`, ttl: 12_000 });
    } catch (e) {
      nexus().toast({ kind: "error", title: "The report could not be sent", body: errText(e), ttl: 10_000 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Test this update · ${__APP_VERSION__}`} width={640}>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted leading-relaxed">
          This is NEXUS Preview: version {__APP_VERSION__} running for real, with a copy of your data. Anything you change here stays here. Try each change below where you'd use it, and mark it.
        </p>
        {checks.length === 0 && <p className="text-sm text-muted">This version has no checklist. Use it as you normally would, then publish or report.</p>}
        {groups.length > 1 && <p className="text-xs text-muted">This version holds the changes of {groups.length} test builds. Their checks are all here.</p>}
        {groups.map((g) => (
          <div key={g.version} className="flex flex-col gap-2">
            {groups.length > 1 && <p className="text-[10px] uppercase tracking-widest text-muted">{g.version}</p>}
            <ul className="flex flex-col gap-2">
              {checks.filter((c) => versionOf(c.id) === g.version).map((c) => <CheckRow key={c.id} check={c} mark={marks[c.id]} onMark={(m) => mark(c.id, m)} />)}
            </ul>
          </div>
        ))}
        <Textarea rows={2} placeholder="Anything else you noticed (optional)" value={extra} onChange={(e) => setExtra(e.target.value)} className="text-xs" />
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-muted tabular">{done} of {checks.length} checked</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="ghost" icon={<Bug size={14} />} disabled={busy || !report || !key} onClick={() => void send()}>Report problem</Button>
            <Button variant={isNewest && gate.open ? "outline" : "primary"} icon={<CheckCircle2 size={14} />} disabled={busy || !ready || !key} onClick={() => void approve()}>Approve</Button>
            {isNewest && gate.open && <Button variant="primary" icon={<Rocket size={14} />} disabled={busy || !ready || !key} onClick={() => void publish()}>Approve and release now</Button>}
          </div>
        </div>
        {key && !gate.open && <p className="text-[11px] text-muted">Your limit lets the next release go out from {formatWithZone(gate.nextAt!, nexus().settings.homeZone, nexus().settings.hour12)}. Approve this now and it goes out with that one.</p>}
        {key === false && <p className="text-[11px] text-warning">Connect release control first: in your normal NEXUS, Settings → About → I publish NEXUS updates.</p>}
        {key && !ready && checks.length > 0 && <p className="text-[11px] text-muted">Approve unlocks when every check is marked ✓ Works. Approving collects this in the next update; release it now, or later from Release control together with more changes.</p>}
      </div>
    </Modal>
  );
}

/** The strip that says this is NEXUS Preview, with the checklist one click away. */
export function PreviewBar() {
  const [flavor, setFlavor] = useState<Flavor | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => void appFlavor().then(setFlavor).catch(() => {}), []);
  if (!flavor?.preview) return null;
  return (
    <>
      <div className="relative z-10 flex flex-wrap items-center gap-3 px-4 py-1.5 text-[12px] bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border-b border-amber-500/40">
        <FlaskConical size={14} className="text-warning" />
        <b className="text-warning">NEXUS Preview</b>
        <span className="text-fg-2">Test build {__APP_VERSION__} with a copy of your data. Your real NEXUS isn't affected.</span>
        <Button size="sm" variant="primary" className="ml-auto" icon={<ClipboardCheck size={13} />} onClick={() => setOpen(true)}>Test this update</Button>
      </div>
      {open && <TestPanel onClose={() => setOpen(false)} />}
    </>
  );
}
