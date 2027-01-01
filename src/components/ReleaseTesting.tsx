import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import { Bug, CheckCircle2, ChevronDown, ClipboardCheck, ExternalLink, FlaskConical, Rocket, Sparkles, X, XCircle } from "lucide-react";
import { nexus } from "@/store";
import { useUI, type View } from "@/store/ui";
import { usePreview } from "@/lib/usePreview";
import { openTypingLab, releaseApprove, releaseKeyStatus, releaseList, releasePublish, releaseReport, setOverlayVisible, type ReleaseRow } from "@/lib/platform";
import { buildOf, isBuilding, bundleChecks, bundleOf, checksFor, problemReport, readyToPublish, releaseGate, type CheckAction, type CheckMark, type ReleaseCheck } from "@/lib/releaseControl";
import { isNewer } from "@/lib/updates";
import { formatWithZone } from "@/lib/time";
import { confirm } from "./Confirm";
import { Button, IconButton, Modal, Textarea, cx } from "./ui";

const TAG = `v${__APP_VERSION__}`;
const KEY = `nexus.preview.marks.${__APP_VERSION__}`;
const isNewerTag = (a: string, b: string) => isNewer(a, b);
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function load<T>(key: string, empty: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? empty;
  } catch {
    return empty;
  }
}
function keep(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* not essential */
  }
}

/** The marks, shared by the checklist and the What's new bar. They are kept beside the data, so they stay when the Preview starts again. */
const useMarks = create<{ marks: Record<string, CheckMark>; mark: (id: string, m: CheckMark | undefined) => void }>((set, get) => ({
  marks: load<Record<string, CheckMark>>(KEY, {}),
  mark: (id, m) => {
    const marks = { ...get().marks };
    if (m) marks[id] = m;
    else delete marks[id];
    keep(KEY, marks);
    set({ marks });
  },
}));

/** What came with this build: the checks that the build tried before it did not have yet. */
function newInBuild(ids: string[]): Set<string> {
  const seen = load<{ build: number; ids: string[]; before: string[] | null }>(`${KEY}.seen`, { build: -1, ids: [], before: null });
  if (seen.build !== __APP_BUILD_NO__) {
    const before = seen.build < 0 ? null : seen.ids;
    keep(`${KEY}.seen`, { build: __APP_BUILD_NO__, ids, before });
    return new Set(before ? ids.filter((x) => !before.includes(x)) : []);
  }
  return new Set(seen.before ? ids.filter((x) => !seen.before!.includes(x)) : []);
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
  const { marks, mark } = useMarks();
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
          This is NEXUS Preview: version {__APP_VERSION__} running for real, with a copy of your data. Anything you change here stays here, and is gone when the Preview opens again. Try each change below where you'd use it, and mark it.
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

/** What this test build changed, as a list that opens under its button. Choosing one goes there. */
function WhatsNew({ checks, fresh, onPick, onClose }: { checks: ReleaseCheck[]; fresh: Set<string>; onPick: (c: ReleaseCheck) => void; onClose: () => void }) {
  const marks = useMarks((s) => s.marks);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const away = (e: PointerEvent) => !box.current?.parentElement?.contains(e.target as Node) && onClose();
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", away);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", away); };
  }, [onClose]);
  const order = [...checks].reverse().sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || Number(!!marks[a.id]) - Number(!!marks[b.id]));
  return (
    <div ref={box} role="menu" aria-label="What's new in this test build" className="absolute right-0 top-full mt-2 z-50 w-[360px] max-h-[60vh] overflow-y-auto scroll-y rounded-2xl border border-line-strong bg-[var(--bg-2)] shadow-2xl p-2">
      <p className="px-2.5 pt-1.5 pb-2 text-[11px] text-muted">Changed in {__APP_VERSION__}. Choose one to go there and try it.</p>
      {order.map((c) => (
        <button key={c.id} type="button" role="menuitem" onClick={() => onPick(c)} className="w-full text-left flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] hover:bg-hover">
          {marks[c.id]?.mark === "works" ? <CheckCircle2 size={15} className="text-success shrink-0" aria-label="Works" /> : marks[c.id]?.mark === "problem" ? <XCircle size={15} className="text-danger shrink-0" aria-label="Problem" /> : <span className="h-[15px] w-[15px] rounded-full border border-line-strong shrink-0" aria-label="Not checked yet" />}
          <span className="min-w-0 flex-1">{c.title}</span>
          {fresh.has(c.id) && <span className="shrink-0 text-[10px] font-semibold text-warning rounded-full px-1.5 bg-[color-mix(in_oklab,var(--warning)_18%,transparent)]">New</span>}
        </button>
      ))}
    </div>
  );
}

/** The strip that says this is NEXUS Preview, with what changed and the checklist one click away. Only the Preview has it. */
export function PreviewBar() {
  const preview = usePreview();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const { marks, mark } = useMarks();
  const checks = useMemo(() => checksFor(__APP_VERSION__), []);
  const fresh = useMemo(() => (preview ? newInBuild(checks.map((c) => c.id)) : new Set<string>()), [preview, checks]);
  const close = useCallback(() => setList(false), []);
  if (!preview) return null;
  const left = checks.filter((c) => !marks[c.id]).length;
  const at = checks.findIndex((c) => c.id === picked);
  const cur = checks[at] ?? null;
  const go = (c: ReleaseCheck) => {
    setPicked(c.id);
    setList(false);
    if (c.open) void openPlace(c.open).catch(() => {});
  };
  const following = cur ? ([...checks.slice(at + 1), ...checks.slice(0, at)].find((c) => !marks[c.id]) ?? null) : null;
  return (
    <>
      <div className="relative z-40 border-b border-amber-500/40 bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent text-[12px]">
        <div className="flex flex-wrap items-center gap-3 px-4 py-1.5">
          <FlaskConical size={14} className="text-warning" />
          <b className="text-warning">NEXUS Preview</b>
          <span className="text-fg-2">{__APP_VERSION__}{__APP_BUILD_NO__ > 0 && `, build ${__APP_BUILD_NO__}`}, on a copy of your data. Your real NEXUS isn't changed, and each time this opens it starts from your real data again.</span>
          <span className="ml-auto flex items-center gap-2">
            {checks.length > 0 && (
              <span className="relative">
                <Button size="sm" variant="soft" icon={<Sparkles size={13} />} aria-haspopup="menu" aria-expanded={list} onClick={() => setList(!list)}>
                  What's new{left > 0 && <span className="ml-1 tabular text-warning">{left}</span>}
                  <ChevronDown size={13} className={cx("ml-0.5 transition-transform", list && "rotate-180")} />
                </Button>
                {list && <WhatsNew checks={checks} fresh={fresh} onPick={go} onClose={close} />}
              </span>
            )}
            <Button size="sm" variant="primary" icon={<ClipboardCheck size={13} />} onClick={() => setOpen(true)}>Test this update</Button>
          </span>
        </div>
        {cur && (
          <div role="status" className="flex items-start gap-3 px-4 py-2 border-t border-amber-500/25">
            <div className="min-w-0 flex-1 max-h-24 overflow-y-auto scroll-y">
              <b>{cur.title}</b> <span className="text-fg-2 leading-relaxed">{cur.how}</span>
            </div>
            <span className="flex items-center gap-1.5 shrink-0">
              <button type="button" className="ot-chip" aria-pressed={marks[cur.id]?.mark === "works"} onClick={() => mark(cur.id, marks[cur.id]?.mark === "works" ? undefined : { mark: "works" })}>✓ Works</button>
              <button type="button" className="ot-chip" aria-pressed={marks[cur.id]?.mark === "problem"} onClick={() => { const on = marks[cur.id]?.mark === "problem"; mark(cur.id, on ? undefined : { mark: "problem" }); if (!on) setOpen(true); }} title="Mark it and write down what happened">✗ Problem</button>
              {following && <Button size="sm" variant="ghost" onClick={() => go(following)}>Next</Button>}
              <IconButton label="Close this" size={26} onClick={() => setPicked(null)}><X size={13} /></IconButton>
            </span>
          </div>
        )}
      </div>
      {open && <TestPanel onClose={() => setOpen(false)} />}
    </>
  );
}
