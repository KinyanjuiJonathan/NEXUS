import { useEffect, useState } from "react";
import { Download, FlaskConical, MessageSquarePlus, RefreshCw } from "lucide-react";
import { useNexus, nexus } from "@/store";
import { appFlavor, installUpdate, latestRelease, native, openExternal, openTypingLab, releaseStatus, idleSeconds, runStagedUpdate, stageUpdate, unstageUpdate, type ReleaseInfo, type VersionStatus } from "@/lib/platform";
import { buildOf, decideUpdate, isBuilding, newerBuild } from "@/lib/releaseControl";
import { isBusy, useTyper } from "@/lib/typer/controller";
import { ReleaseControl } from "./ReleaseControl";
import { CHANGELOG, versionLabel } from "@/lib/changelog";
import { REPO_URL, feedbackBody, feedbackTitle, feedbackUrl, isNewer, type FeedbackKind } from "@/lib/updates";
import { Button, Select, Toggle, cx } from "./ui";

const AREAS = ["", "Dashboard", "Tasks & work order", "Calendar", "Scheduling", "Work clock", "Auto Typer", "Overlay", "Settings", "Installer / update"];

const AUTO_SECONDS = 30;
/** Soon after start-up nobody is in the middle of anything yet: updates install after the short notice. */
const STARTUP_MS = 3 * 60_000;
const CHECK_EVERY_MS = 3600_000;

/** Download, check and install `rel`, with a notice that stays until NEXUS closes for the update. */
async function install(rel: ReleaseInfo, name: string) {
  const s = nexus();
  const page = () => void openExternal(rel.url || `${REPO_URL}/releases/latest`).catch(() => {});
  const wait = s.toast({ kind: "info", title: `Downloading ${name}…`, body: "NEXUS will close, update and open again by itself. There is nothing to click.", keep: true, ttl: 0 });
  try {
    await installUpdate(rel);
  } catch (e) {
    s.dismissToast(wait);
    s.toast({ kind: "warning", title: "The update could not be installed automatically", body: `${e instanceof Error ? e.message : String(e)} You can still install it from the download page.`, action: { label: "Open download page", run: page }, keep: true, ttl: 0 });
  }
}

/** Installing waits this long without a key or the mouse being touched. */
const AWAY_SECONDS = 5 * 60;
const LATER_MS = 24 * 3600_000;
/** The version being got ready, and those the user put off, so an hourly check never asks twice. */
let pending: string | null = null;
const later = new Map<string, number>();
const offered = new Set<string>();

/** A version can be built again with more changes: each build is asked about once. */
const keyOf = (rel: ReleaseInfo) => `${rel.version}+${buildOf(rel.notes)}`;
const fresher = (rel: ReleaseInfo) => isNewer(rel.version, __APP_VERSION__) || newerBuild(rel, __APP_VERSION__, __APP_BUILD_NO__);
const putOff = (rel: ReleaseInfo) => {
  later.set(keyOf(rel), Date.now() + LATER_MS);
  pending = null;
  void unstageUpdate().catch(() => {});
};

/** At start-up, and when going back from a withdrawn version: install after a short notice, unless the user says Later. */
function installSoon(rel: ReleaseInfo, name: string, goingBack: boolean) {
  const s = nexus();
  pending = keyOf(rel);
  let cancelled = false;
  const id = s.toast({
    kind: goingBack ? "warning" : "info",
    title: goingBack ? `Going back to ${name} in ${AUTO_SECONDS} seconds` : `Updating to ${name} in ${AUTO_SECONDS} seconds`,
    body: goingBack
      ? `The version you have (${__APP_VERSION__}) was withdrawn, so NEXUS goes back to ${name}. Your tasks, history and settings are kept.`
      : `NEXUS installs it by itself, closes for a moment and opens again. Your tasks, history and settings are kept.`,
    action: { label: "Install now", run: () => { cancelled = true; void install(rel, name); } },
    secondary: { label: "Later", run: () => { cancelled = true; putOff(rel); } },
    keep: true,
    ttl: 0,
  });
  const go = () => {
    if (cancelled) return;
    if (isBusy(useTyper.getState().status)) return void setTimeout(go, 60_000); // never in the middle of typing
    s.dismissToast(id);
    void install(rel, name);
  };
  setTimeout(go, AUTO_SECONDS * 1000);
}

/**
 * While NEXUS is in use: download in the background, then install when the user has been away for
 * a few minutes, or on the way out when NEXUS is closed. Never while the Auto Typer is typing.
 */
async function installWhenAway(rel: ReleaseInfo, name: string) {
  const s = nexus();
  pending = keyOf(rel);
  try {
    await stageUpdate(rel);
  } catch {
    pending = null; // the next check tries again
    return;
  }
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    clearInterval(timer);
    s.dismissToast(id);
    // the file is checked once more before it runs; if that fails, download it afresh
    void runStagedUpdate().catch(() => install(rel, name));
  };
  const id = s.toast({
    kind: "info",
    title: `${name} is ready`,
    body: "It installs by itself when you step away for 5 minutes, or when you close NEXUS. Your tasks, history and settings are kept.",
    action: { label: "Install now", run },
    secondary: { label: "Later", run: () => { done = true; clearInterval(timer); putOff(rel); } },
    keep: true,
    ttl: 0,
  });
  const timer = setInterval(() => {
    const typer = useTyper.getState();
    if (done || isBusy(typer.status) || typer.starting) return;
    void idleSeconds().then((idle) => { if (idle >= AWAY_SECONDS) run(); }).catch(() => {});
  }, 30_000);
}

/**
 * Look for a newer release, or learn that this version was withdrawn. Returns the release acted on.
 * Quiet unless asked to report. With automatic updates on, a new full release installs by itself
 * after a short notice; a withdrawn version always goes back. NEXUS Preview never updates itself.
 */
export async function checkForUpdate(report: boolean): Promise<ReleaseInfo | null> {
  const s = nexus();
  const flavor = await appFlavor().catch(() => ({ preview: false, schema: 6 }));
  if (flavor.preview) {
    if (report) s.toast({ kind: "info", title: "NEXUS Preview doesn't update itself", body: "To try a newer test build, open it from Release control in your normal NEXUS: it replaces this preview.", ttl: 7000 });
    return null;
  }
  try {
    let rel = await latestRelease(s.settings.updateTestBuilds);
    let status: VersionStatus | null | undefined;
    if (rel?.prerelease && !fresher(rel)) {
      // This copy is on the newest test build, or ahead of it. If its own version was withdrawn, it
      // follows the version everyone runs, like every other copy.
      status = await releaseStatus(`v${__APP_VERSION__}`).catch(() => null);
      if (status?.withdrawn) rel = await latestRelease(false);
    }
    const name = rel ? `NEXUS ${rel.version.replace(/^v/i, "")}${rel.prerelease ? " (test build)" : ""}` : "";
    const page = () => void openExternal(rel?.url || `${REPO_URL}/releases/latest`).catch(() => {});
    // One click when the release carries a verifiable installer; otherwise the download page.
    const direct = !!rel?.installerUrl && rel.installerSha256.length === 64;
    const offer = (r: ReleaseInfo) =>
      s.toast({
        kind: "info",
        title: `${name} is available`,
        body: `You have ${__APP_VERSION__}${newerBuild(r, __APP_VERSION__, __APP_BUILD_NO__) ? `, build ${__APP_BUILD_NO__}; this is build ${buildOf(r.notes)} of the same version, with more changes` : ""}. ${r.prerelease ? "This is a test build: only you are offered it. " : ""}${direct ? "Install now downloads it, checks it and updates NEXUS without the installer's questions." : "Installing the new version over this one keeps your data."} Your tasks, history and settings are kept.`,
        action: direct ? { label: "Install now", run: () => void install(r, name) } : { label: "Open download page", run: page },
        keep: true,
        ttl: 0,
      });
    // a test build (only with "Get test builds" on) is offered, never installed by itself
    if (rel?.prerelease) {
      if (fresher(rel) && !isBuilding(rel.notes)) {
        if (report || !offered.has(keyOf(rel))) offer(rel);
        offered.add(keyOf(rel));
        return rel;
      }
    } else {
      const ahead = !!rel && isNewer(__APP_VERSION__, rel.version);
      if (ahead && status === undefined) status = await releaseStatus(`v${__APP_VERSION__}`).catch(() => null);
      const d = decideUpdate({ current: __APP_VERSION__, build: __APP_BUILD_NO__, latest: rel ? { version: rel.version, notes: rel.notes } : null, status: status ?? null, preview: false, schema: flavor.schema });
      const waiting = !!rel && !report && (pending === keyOf(rel) || (later.get(keyOf(rel)) ?? 0) > Date.now());
      if (waiting) return rel;
      if (rel && d.kind === "update") {
        if (direct && s.settings.updateAuto && !report) {
          if (performance.now() < STARTUP_MS) installSoon(rel, name, false);
          else await installWhenAway(rel, name);
        } else if (report || !offered.has(keyOf(rel))) {
          offered.add(keyOf(rel));
          offer(rel);
        }
        return rel;
      }
      if (rel && d.kind === "rollback") {
        if (direct) installSoon(rel, name, true);
        else s.toast({ kind: "warning", title: `Version ${__APP_VERSION__} was withdrawn`, body: `Install ${name} from the download page to go back. Your data is kept.`, action: { label: "Open download page", run: page }, keep: true, ttl: 0 });
        return rel;
      }
      if (d.kind === "blocked") {
        s.toast({ kind: "warning", title: `Version ${__APP_VERSION__} was withdrawn`, body: `${d.reason} Keep using this version until a fixed one is published.`, keep: true, ttl: 0 });
        return null;
      }
    }
    if (report) s.toast({ kind: "success", title: rel ? "NEXUS is up to date" : "No newer version has been published", body: `You have ${__APP_VERSION__}.`, ttl: 5000 });
  } catch (e) {
    // The check can fail for reasons outside NEXUS (no connection, a limit on the network). The download page
    // opens in the browser and does not depend on any of that, so the user is never left without a way to update.
    if (report) {
      s.toast({
        kind: "warning",
        title: "Could not check for updates",
        body: `${e instanceof Error ? e.message : String(e)} The newest version can still be installed from the download page.`,
        action: { label: "Open download page", run: () => void openExternal(`${REPO_URL}/releases/latest`).catch(() => {}) },
        ttl: 30_000,
      });
    }
  }
  return null;
}

/** Once at start-up and then every hour: notice that the app was updated, and look for a newer version. */
export function useUpdates() {
  const ready = useNexus((s) => s.ready);
  useEffect(() => {
    if (!ready) return;
    const s = nexus();
    const last = s.settings.lastVersion;
    if (last !== __APP_VERSION__) {
      void (async () => {
        if (last) {
          await s.setSetting("previousVersion", last);
          s.toast({ kind: "success", title: `Updated to NEXUS ${__APP_VERSION__}`, body: `Everything carried on from where it was: your work clock, the task under way and your timers. Your data from ${last} was kept.`, ttl: 12_000 });
        }
        await s.setSetting("lastVersion", __APP_VERSION__);
      })();
    }
    if (!native) return;
    const run = () => {
      if (nexus().settings.updateAuto) void checkForUpdate(false);
    };
    const first = setTimeout(run, 20_000);
    const hourly = setInterval(run, CHECK_EVERY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(hourly);
    };
  }, [ready]);
}

/** Settings → About: version, update check and the feedback form. */
export function UpdatesAndFeedback() {
  const { auto, testBuilds, previous } = useNexus((s) => ({ auto: s.settings.updateAuto, testBuilds: s.settings.updateTestBuilds, previous: s.settings.previousVersion }));
  const [checking, setChecking] = useState(false);
  const [allVersions, setAllVersions] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>("problem");
  const [area, setArea] = useState("");
  const [text, setText] = useState("");
  const s = nexus();
  const input = { kind, area, text, version: __APP_VERSION__, previousVersion: previous, platform: typeof navigator !== "undefined" ? navigator.userAgent.replace(/\s+/g, " ").slice(0, 120) : "" };

  const send = async () => {
    try {
      await openExternal(feedbackUrl(input));
      s.toast({ kind: "success", title: "Feedback opened in your browser", body: "Review it and press Submit there. Nothing was sent by NEXUS itself.", ttl: 7000 });
      setText("");
    } catch (e) {
      s.toast({ kind: "warning", title: "Could not open the browser", body: `${e instanceof Error ? e.message : String(e)} Use Copy instead and paste it wherever you send feedback.`, ttl: 8000 });
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${feedbackTitle(input)}\n\n${feedbackBody(input)}`);
      s.toast({ kind: "success", title: "Feedback copied", ttl: 3000 });
    } catch {
      s.toast({ kind: "warning", title: "Could not copy", ttl: 4000 });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm">Version <b className="font-mono">{versionLabel(__APP_VERSION__, __APP_BUILD__, __APP_BUILT_ON__)}</b>{previous && previous !== __APP_VERSION__ ? <span className="text-muted"> · updated from v{previous}</span> : null}</span>
        <Button size="sm" variant="outline" icon={<RefreshCw size={14} className={cx(checking && "animate-spin")} />} disabled={checking || !native} onClick={async () => { setChecking(true); await checkForUpdate(true); setChecking(false); }}>Check for updates</Button>
        <Button size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => void openExternal(`${REPO_URL}/releases`).catch(() => {})}>All versions</Button>
      </div>
      <Toggle checked={auto} onChange={(v) => void s.setSetting("updateAuto", v)} label="Install updates automatically" description="At start-up and every hour NEXUS asks whether a newer version has been approved. It downloads it in the background and installs it when you step away for 5 minutes or close NEXUS (at start-up, after 30 seconds). Press Later to wait a day. Your tasks, history and settings are kept. A version that was withdrawn always goes back to the last good one." />
      <Toggle
        checked={testBuilds}
        onChange={(v) => {
          void s.setSetting("updateTestBuilds", v);
          if (v && native) void checkForUpdate(true);
        }}
        label="Get test builds"
        description="Also offers versions published for testing before they are released to everyone (pre-releases). Copies of NEXUS with this off never see them. Install one, try it in the Typing Lab, and it is released to everyone once it passes. Turning this off again doesn't go back a version, unless yours was withdrawn: the next full release takes over."
      />
      <ReleaseControl />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" icon={<FlaskConical size={14} />} onClick={() => void openTypingLab().catch(() => {})}>Open the Typing Lab</Button>
        <span className="text-xs text-muted">Types sample texts into real code editors on this PC and checks the result.</span>
      </div>
      <div className="rounded-xl border border-line p-3 flex flex-col gap-3">
        <div className="text-sm font-medium">What changed in each version</div>
        {(allVersions ? CHANGELOG : CHANGELOG.slice(0, 3)).map((r) => (
          <div key={r.version}>
            <div className="flex items-baseline gap-2 text-sm">
              <b className={cx("font-mono", r.version === __APP_VERSION__ ? "text-accent" : "text-fg-2")}>v{r.version}</b>
              <span className="text-fg-2">{r.title}</span>
              {r.version === __APP_VERSION__ && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full text-success bg-[color-mix(in_oklab,var(--success)_14%,transparent)]">installed</span>}
              <span className="ml-auto text-[11px] text-muted tabular">{r.date}</span>
            </div>
            <ul className="mt-1 text-[12px] text-muted list-disc pl-5 space-y-0.5">
              {r.changes.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        ))}
        <Button size="sm" variant="ghost" className="self-start" onClick={() => setAllVersions(!allVersions)}>{allVersions ? "Show only the latest" : `Show all ${CHANGELOG.length} versions`}</Button>
      </div>
      <div className="rounded-xl border border-line p-3 flex flex-col gap-2.5">
        <div className="flex items-center gap-2 text-sm font-medium"><MessageSquarePlus size={15} className="text-accent" /> Send feedback</div>
        <div className="flex flex-wrap gap-2">
          <Select className="!w-44" value={kind} onChange={(e) => setKind(e.target.value as FeedbackKind)} aria-label="Kind of feedback">
            <option value="problem">Something is wrong</option>
            <option value="idea">An idea</option>
            <option value="praise">Something works well</option>
          </Select>
          <Select className="!w-48" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Part of NEXUS">
            {AREAS.map((a) => <option key={a} value={a}>{a || "Any part of NEXUS"}</option>)}
          </Select>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder={previous && previous !== __APP_VERSION__ ? `What changed for you since ${previous}? What should be different?` : "What happened, and what did you expect?"} aria-label="Your feedback" className="rounded-xl bg-hover border border-line px-3 py-2 text-sm text-fg placeholder:text-muted outline-none focus:border-accent resize-y" />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" disabled={!text.trim()} onClick={() => void send()}>Open as a report</Button>
          <Button size="sm" variant="ghost" disabled={!text.trim()} onClick={() => void copy()}>Copy</Button>
          <span className="text-[11px] text-muted">Your version{previous && previous !== __APP_VERSION__ ? ` and the one before (${previous})` : ""} are added. It opens in your browser for you to review and submit.</span>
        </div>
      </div>
    </div>
  );
}
