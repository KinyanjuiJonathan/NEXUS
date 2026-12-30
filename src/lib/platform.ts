import type { PcDay } from "./pcTime";
import { isTauri } from "@/data/backend";
import type { OverlayMode, Shortcuts } from "@/data/types";
import type { StartupStatus } from "@/lib/startup";

/**
 * Thin wrappers over native capabilities. Each degrades gracefully in a plain
 * browser so the UI can be developed and previewed without the desktop shell.
 */

async function core() {
  return import("@tauri-apps/api/core");
}

export const native = isTauri();

export async function invokeSafe<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await core();
  return invoke<T>(cmd, args);
}

export async function signalReady() {
  if (native) await invokeSafe("main_ready").catch(() => {});
}

// ---------------------------------------------------------------- window controls

export async function currentWindow() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}

export async function minimizeWindow() {
  if (native) (await currentWindow()).minimize();
}
export async function toggleMaximize() {
  if (native) (await currentWindow()).toggleMaximize();
}
/**
 * Full screen: NEXUS covers the whole of the screen it is on, the taskbar of that screen included.
 * Other screens are not affected.
 */
export async function setFullScreen(on: boolean) {
  if (native) await (await currentWindow()).setFullscreen(on);
}
export async function isFullScreen(): Promise<boolean> {
  return native ? (await currentWindow()).isFullscreen() : false;
}
export async function closeWindow() {
  if (native) (await currentWindow()).close();
}
export async function quitApp() {
  if (native) await invokeSafe("app_quit");
}

// ---------------------------------------------------------------- overlay

export interface OverlayState {
  visible: boolean;
  clickThrough: boolean;
  pinned: boolean;
}

export async function setOverlayVisible(visible: boolean) {
  if (native) await invokeSafe("overlay_show", { visible });
}
export async function toggleOverlay() {
  if (native) await invokeSafe("overlay_toggle");
}
export async function setClickThrough(enabled: boolean) {
  if (native) await invokeSafe("overlay_set_click_through", { enabled });
}
/** Where the click-through button is in the overlay window (physical pixels), so it stays clickable while click-through is on. */
export async function setOverlayButtonArea(area: [number, number, number, number] | null) {
  if (native) await invokeSafe("overlay_button_area", { area });
}
export async function setPinned(pinned: boolean) {
  if (native) await invokeSafe("overlay_set_pinned", { pinned });
}
export async function getOverlayState(): Promise<OverlayState> {
  if (!native) return { visible: false, clickThrough: false, pinned: true };
  return invokeSafe<OverlayState>("overlay_state");
}

export async function onOverlayState(cb: (s: OverlayState) => void): Promise<() => void> {
  return listenTo<OverlayState>("nexus://overlay-state", cb);
}

export async function listenTo<T>(event: string, cb: (p: T) => void): Promise<() => void> {
  if (!native) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<T>(event, (e) => cb(e.payload));
}

export async function resizeOverlay(mode: OverlayMode, size: { w: number; h: number }) {
  if (!native) return;
  const { LogicalSize } = await import("@tauri-apps/api/dpi");
  const w = await currentWindow();
  await w.setSize(new LogicalSize(size.w, size.h));
  void mode;
}

// ---------------------------------------------------------------- performance

export interface PerfSnapshot {
  cpu: number;
  ramUsed: number;
  ramTotal: number;
  /** Memory in use as a share of installed memory, 0–100. */
  ramPercent: number;
  gpu: number | null;
  gpuName: string | null;
  vramUsed: number | null;
  vramTotal: number | null;
  fps: number | null;
  fpsApp: string | null;
  fpsStatus: "ok" | "idle" | "off" | "no_permission" | "unsupported";
  gpuTemp: number | null;
  cpuTemp: number | null;
}

// ---------------------------------------------------------------- activity monitor

export interface ActivitySnapshot {
  /** False where system-wide activity can't be read (anything but the Windows desktop app). */
  supported: boolean;
  away: boolean;
  since: number | null;
  idleSeconds: number | null;
  locked: boolean;
}

/** Current state of the native activity monitor; null in a plain browser. */
export async function activityState(): Promise<ActivitySnapshot | null> {
  if (!native) return null;
  return invokeSafe<ActivitySnapshot>("activity_state").catch(() => null);
}

/** Tell the monitor how long without input counts as away. */
export async function activityConfigure(idleSeconds: number) {
  if (native) await invokeSafe("activity_configure", { idleSeconds: Math.round(idleSeconds) }).catch(() => {});
}

/** How long the PC was on and idle in the last `days` days; empty in a plain browser. */
export async function pcTime(days: number): Promise<PcDay[]> {
  return native ? invokeSafe<PcDay[]>("pc_time", { days }) : [];
}

// ---------------------------------------------------------------- idle detection

let lastLocalInput = Date.now();
if (typeof window !== "undefined") {
  for (const ev of ["mousemove", "mousedown", "keydown", "wheel", "touchstart"]) {
    window.addEventListener(ev, () => (lastLocalInput = Date.now()), { passive: true, capture: true });
  }
}

/**
 * Seconds since the last keyboard/mouse input anywhere in Windows. In a plain
 * browser only input inside this page can be seen, so it's an approximation.
 */
/** Sent by the background monitor every few seconds while nobody is at the PC, and once when somebody is back. */
export interface IdleNews {
  idleMs: number;
  /** When the PC last woke up, or NEXUS started. */
  wokeAt: number;
  /** Another program (a video, a call, a download) asked Windows not to sleep. */
  keptAwake: boolean;
  /** Already sent to sleep, with nobody back since. */
  asleep?: boolean;
}
/** Put the PC to sleep, unless somebody used it less than `minIdleMs` ago (then false). On most PCs this returns once it is awake again. */
export async function sleepNow(minIdleMs: number): Promise<boolean> {
  return native ? invokeSafe<boolean>("power_sleep", { minIdleMs }) : false;
}

export async function idleSeconds(): Promise<number> {
  if (native) {
    const v = await invokeSafe<number | null>("idle_seconds").catch(() => null);
    if (v != null) return v;
  }
  return Math.floor((Date.now() - lastLocalInput) / 1000);
}

/**
 * Live system stats (desktop app only; null in a plain browser).
 * `fps`: true measures the foreground app's frame rate, false stops measuring
 * it, null leaves it alone (for windows that don't show FPS).
 */
export async function perfSnapshot(fps: boolean | null): Promise<PerfSnapshot | null> {
  if (!native) return null;
  return invokeSafe<PerfSnapshot>("perf_snapshot", { fps });
}

export async function perfStop() {
  if (native) await invokeSafe("perf_stop").catch(() => {});
}

// ---------------------------------------------------------------- auto typer

export interface TyperStatus {
  state: "idle" | "countdown" | "waiting" | "typing" | "paused" | "done" | "stopped" | "error";
  secondsLeft: number | null;
  /** 0–1 share of planned keystrokes already sent. */
  progress: number;
  locked: boolean;
  message: string | null;
}

export async function typerStart(job: { events: { t: number; down: boolean; key: string }[]; countdown: number; lock: boolean; /** A Typing Lab run: may type into the Lab window. */ lab?: boolean }) {
  return invokeSafe<void>("typer_start", { job });
}
/** Claim (or give back) the global start/stop shortcut. Returns shortcuts that could not be registered. */
export async function typerShortcut(enabled: boolean): Promise<string[]> {
  if (!native) return [];
  return invokeSafe<string[]>("typer_shortcut", { enabled }).catch(() => []);
}
export async function typerStop() {
  if (native) await invokeSafe("typer_stop").catch(() => {});
}
export async function typerStatus(): Promise<TyperStatus | null> {
  if (!native) return null;
  return invokeSafe<TyperStatus>("typer_status").catch(() => null);
}

// ---------------------------------------------------------------- shortcuts / autostart

export async function applyShortcuts(shortcuts: Shortcuts): Promise<string[]> {
  if (!native) return [];
  return invokeSafe<string[]>("shortcuts_apply", { shortcuts });
}

export async function getAutostart(): Promise<boolean> {
  if (!native) return false;
  const { isEnabled } = await import("@tauri-apps/plugin-autostart");
  return isEnabled();
}

export async function setAutostart(on: boolean) {
  if (!native) return;
  const m = await import("@tauri-apps/plugin-autostart");
  if (on) await m.enable();
  else await m.disable();
}

// ---------------------------------------------------------------- notifications

export async function ensureNotificationPermission(): Promise<boolean> {
  if (native) {
    const n = await import("@tauri-apps/plugin-notification");
    if (await n.isPermissionGranted()) return true;
    return (await n.requestPermission()) === "granted";
  }
  if (typeof Notification === "undefined") return false;
  if (Notification.permission === "granted") return true;
  return (await Notification.requestPermission()) === "granted";
}

/** A system notification that asks for nothing: it is shown only when notifications are already allowed, and it never takes the focus. */
export async function notifyQuietly(title: string, body: string) {
  try {
    if (native) {
      const n = await import("@tauri-apps/plugin-notification");
      if (await n.isPermissionGranted()) n.sendNotification({ title, body });
    } else if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification(title, { body });
    }
  } catch {
    /* a notification is never worth an error */
  }
}

export async function testNotification() {
  if (native) {
    const n = await import("@tauri-apps/plugin-notification");
    n.sendNotification({ title: "NEXUS reminders are working", body: "You'll see reminders like this even when NEXUS is minimized." });
  } else if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    new Notification("NEXUS reminders are working");
  }
}

/** Short synthesized chime (no audio files needed). */
export function playChime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const notes = [880, 1318.5];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t0 = ctx.currentTime + i * 0.16;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.65);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch {
    /* audio unavailable */
  }
}

// ---------------------------------------------------------------- files / backup

export async function pickSavePath(defaultName: string, ext: string, label: string): Promise<string | null> {
  if (!native) return null;
  const { save } = await import("@tauri-apps/plugin-dialog");
  return save({ defaultPath: defaultName, filters: [{ name: label, extensions: [ext] }] });
}

export async function pickOpenPath(ext: string, label: string): Promise<string | null> {
  if (!native) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const r = await open({ multiple: false, filters: [{ name: label, extensions: [ext] }] });
  return typeof r === "string" ? r : null;
}

/** Choose any files (several at once), or one folder. Desktop app only. */
export async function pickPaths(folder: boolean): Promise<string[]> {
  if (!native) return [];
  const { open } = await import("@tauri-apps/plugin-dialog");
  const r = await open(folder ? { directory: true } : { multiple: true });
  return r == null ? [] : Array.isArray(r) ? r : [r];
}
export const documentAdd = (id: string, path: string) => invokeSafe<{ name: string; size: number }>("document_add", { id, path });
export const documentRemove = (id: string) => invokeSafe<void>("document_remove", { id });
export const documentOpen = (id: string, reveal = false) => invokeSafe<void>("document_open", { id, reveal });
export const folderOpen = (path: string) => invokeSafe<void>("folder_open", { path });

export async function relaunch() {
  if (!native) return location.reload();
  const { relaunch } = await import("@tauri-apps/plugin-process");
  await relaunch();
}

export interface DataInfo {
  dbPath: string;
  dataDir: string;
  backupsDir: string;
  schemaVersion: number;
  backups: string[];
}

export async function dataInfo(): Promise<DataInfo | null> {
  if (!native) return null;
  return invokeSafe<DataInfo>("data_info");
}

// ---------------------------------------------------------------- AI

export async function aiHasKey(): Promise<boolean> {
  if (!native) return false;
  return invokeSafe<boolean>("ai_has_key");
}
export async function aiSetKey(key: string) {
  return invokeSafe("ai_set_key", { key });
}
export async function aiClearKey() {
  return invokeSafe("ai_clear_key");
}
export async function aiRequest<T>(kind: "breakdown" | "plan" | "interpret", prompt: string, context: unknown): Promise<T> {
  if (!native) throw new Error("The AI assistant runs in the desktop app (it keeps your API key out of the web UI).");
  return invokeSafe<T>("ai_request", { req: { kind, prompt, context } });
}


// ------------------------------------------------------------------ updates and feedback

export interface ReleaseInfo {
  version: string;
  name: string;
  notes: string;
  url: string;
  publishedAt: string;
  /** The Windows installer and its published SHA-256; empty when the release has none. */
  installerUrl: string;
  installerSha256: string;
  installerSize: number;
  /** A test build (pre-release), offered only with "Get test builds" on. */
  prerelease: boolean;
}

/** Download the release's installer, verify it, and run it without its wizard. NEXUS closes and comes back updated. */
export async function installUpdate(rel: ReleaseInfo): Promise<void> {
  await invokeSafe("update_install", { url: rel.installerUrl, sha256: rel.installerSha256 });
}

/** Download and check an update in the background; it waits until it is run, or NEXUS is closed. */
export const stageUpdate = (rel: ReleaseInfo) => invokeSafe<void>("update_stage", { url: rel.installerUrl, sha256: rel.installerSha256 });
export const unstageUpdate = () => invokeSafe<void>("update_unstage");
export const runStagedUpdate = () => invokeSafe<void>("update_run_staged");

export interface UsageStats {
  installs: number;
  today: number;
  week: number;
  month: number;
  versions: { version: string; pcs: number }[];
  windows: { windows: string; pcs: number }[];
  daily: { day: string; pcs: number }[];
  new_weekly: { week: string; pcs: number }[];
}
/** Count this PC as used today. False when this copy is never counted (NEXUS Preview). */
export const usagePing = (windows: string) => invokeSafe<boolean>("usage_ping", { windows });
export const usageConnect = (code: string) => invokeSafe<UsageStats>("usage_connect", { code });
export const usageDisconnect = () => invokeSafe<void>("usage_disconnect");
export interface Downloads {
  version: string;
  day: string;
  count: number;
  /** A test build: not released yet. */
  test: boolean;
}
/** The text to run in Supabase, so this computer can read the totals (manager's computer only). */
export const usageSetup = () => invokeSafe<string>("usage_setup");
export const usageFinish = () => invokeSafe<UsageStats>("usage_finish");
/** Downloads of each version, newest first, as GitHub counts them. */
export const usageDownloads = () => invokeSafe<Downloads[]>("usage_downloads");
export const usageStats = () => invokeSafe<UsageStats | null>("usage_stats");

/** The latest published release, or null when none exists. Throws when the server cannot be reached. */
export async function latestRelease(testBuilds = false): Promise<ReleaseInfo | null> {
  if (!native) return null;
  return invokeSafe<ReleaseInfo | null>("update_check", { testBuilds });
}

// ---------------------------------------------------------------- release control

export interface ReleaseRow {
  tag: string;
  name: string;
  notes: string;
  publishedAt: string;
  url: string;
  prerelease: boolean;
  withdrawn: boolean;
  /** A test build approved for the next bundled release. */
  approved: boolean;
  /** The latest full release: what every copy runs. */
  latest: boolean;
  schema: number | null;
  previewUrl: string;
  previewSha256: string;
}

export interface VersionStatus {
  found: boolean;
  withdrawn: boolean;
  prerelease: boolean;
  schema: number | null;
}

/** Whether this copy is NEXUS Preview, and the data format it uses. */
export interface Flavor {
  preview: boolean;
  schema: number;
}

let flavorCache: Flavor | null = null;
export async function appFlavor(): Promise<Flavor> {
  if (flavorCache) return flavorCache;
  flavorCache = native ? await invokeSafe<Flavor>("app_flavor") : { preview: new URLSearchParams(location.search).has("preview"), schema: 6 };
  return flavorCache;
}

export const releaseKeyStatus = () => (native ? invokeSafe<boolean>("release_key_status") : Promise.resolve(false));
export const releaseKeySet = (key: string) => invokeSafe<string>("release_key_set", { key });
export const releaseKeyClear = () => invokeSafe<void>("release_key_clear");
export const releaseList = () => invokeSafe<ReleaseRow[]>("release_list");
export const releasePublish = (tag: string) => invokeSafe<void>("release_publish", { tag });
export const releaseRollBack = (to: string) => invokeSafe<string>("release_roll_back", { to });
export const releaseApprove = (tag: string, approved: boolean) => invokeSafe<void>("release_approve", { tag, approved });
export const releaseWithdraw = (tag: string) => invokeSafe<void>("release_withdraw", { tag });
export const releaseReport = (tag: string, title: string, body: string) => invokeSafe<string>("release_report", { tag, title, body });
export const releaseStatus = (tag: string) => invokeSafe<VersionStatus>("release_status", { tag });
/** Copy the data to NEXUS Preview, install the test build's preview and open it. */
export const previewOpen = (url: string, sha256: string) => invokeSafe<void>("preview_open", { url, sha256 });

/** Open the Typing Lab window (in a browser: the Lab page in a new tab). */
export async function openTypingLab(): Promise<void> {
  if (!native) {
    window.open(`${location.pathname}?window=lab`, "_blank", "noopener");
    return;
  }
  await invokeSafe<void>("lab_open");
}

/** Open a project page or a mailto link in the default browser / mail program. */
export async function openExternal(url: string): Promise<void> {
  if (!native) {
    window.open(url, "_blank", "noopener");
    return;
  }
  await invokeSafe("open_external", { url });
}


// ------------------------------------------------------------------ start-up and recovery


/** What start-up found: where the data is, why it could not be opened, and the backups available. */
export async function startupStatus(): Promise<StartupStatus | null> {
  if (!native) return null;
  return invokeSafe<StartupStatus>("startup_status");
}
/** Try opening the database again. */
export const startupRetry = () => invokeSafe<void>("startup_retry");
/** Put a backup in place; the current file is copied aside first. Resolves to where it was kept. */
export const startupRestore = (path: string) => invokeSafe<string | null>("startup_restore", { path });
/** Start with an empty database; the current file is copied aside first. */
export const startupFresh = () => invokeSafe<string | null>("startup_fresh");
export const openDataFolder = () => invokeSafe<void>("open_data_folder");

// ------------------------------------------------------------------ screen text (Auto Typer: mirror a region)

/** A rectangle on the screen in physical pixels. */
export interface ScreenRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The text currently shown in a region of the screen: one entry per line, with the line's box inside the region. */
export async function screenRead(region: ScreenRegion): Promise<{ text: string; x: number; y: number; w: number; h: number }[]> {
  if (!native) throw new Error("Reading text from the screen runs in the NEXUS desktop app for Windows.");
  return invokeSafe("screen_read", { region });
}
/**
 * Open the reading region on the screen: a frame the user can drag and resize. Nothing is read until
 * they right-click inside it. `on` hears about captures, moves and the region being closed.
 * Resolves with a function that stops listening.
 */
export async function openRegion(region: ScreenRegion, on: { capture(region: ScreenRegion): void; changed(region: ScreenRegion): void; closed(): void }): Promise<() => void> {
  if (!native) throw new Error("The reading region runs in the NEXUS desktop app for Windows.");
  const offs = await Promise.all([
    listenTo<ScreenRegion>("nexus://region-capture", on.capture),
    listenTo<ScreenRegion>("nexus://region-changed", on.changed),
    listenTo<null>("nexus://region-closed", () => on.closed()),
  ]);
  const off = () => offs.forEach((o) => o());
  try {
    await invokeSafe("region_open", { region });
  } catch (e) {
    off();
    throw e;
  }
  return off;
}
/** Bring the NEXUS window back to the front (from the reading region's bar). */
export const showMainWindow = () => invokeSafe<void>("region_show_main").catch(() => {});
/** Close the reading region: the frame goes away and nothing more can be captured. */
export const closeRegion = () => invokeSafe<void>("region_close").catch(() => {});
/** Tell the frame what the last capture did ("found:3", "none", "error"), to show for a moment. */
export const regionNote = (note: string) => invokeSafe<void>("region_note", { note }).catch(() => {});
/** Open the full-screen picker; resolves with the region the user marks, or null when they cancel. */
export async function pickRegion(aside = false): Promise<ScreenRegion | null> {
  if (!native) throw new Error("Selecting a region of the screen runs in the NEXUS desktop app for Windows.");
  return new Promise<ScreenRegion | null>((resolve, reject) => {
    let off: (() => void) | null = null;
    void listenTo<ScreenRegion | null>("nexus://region-picked", (r) => {
      off?.();
      resolve(r);
    }).then((u) => {
      off = u;
      // aside: once a region is marked, NEXUS stays minimised instead of coming back in front of it
      return invokeSafe<void>("region_pick", { aside });
    }).catch((e) => {
      off?.();
      reject(e);
    });
  });
}
/** Called by the picker window itself. */
export const regionDone = (rect: { x: number; y: number; w: number; h: number } | null) => invokeSafe<void>("region_done", { rect });


// ------------------------------------------------------------------ continuous dictation

export interface DictationEvent {
  /** "partial": words so far in the phrase being spoken. "phrase": a finished phrase. */
  kind: "partial" | "phrase" | "ended" | "error";
  text: string;
  /** False when Windows was not confident about a finished phrase. */
  sure: boolean;
}

/** Listen continuously; `on` receives every partial and finished phrase. Resolves to a function that stops listening. */
export async function startDictation(language: string, on: (e: DictationEvent) => void): Promise<() => void> {
  const off = await listenTo<DictationEvent>("nexus://dictation", on);
  try {
    await invokeSafe<void>("dictation_start", { language });
  } catch (e) {
    off();
    throw e;
  }
  return () => {
    off();
    void invokeSafe<void>("dictation_stop").catch(() => {});
  };
}

// ------------------------------------------------------------------ Windows Hello (Accounts sign-in)

/** Whether Windows Hello (fingerprint, face or PIN) is set up on this PC. */
export async function helloAvailable(): Promise<boolean> {
  if (!native) return false;
  return invokeSafe<boolean>("hello_available").catch(() => false);
}
/** Ask Windows to verify the user. True when verified; false when they cancelled or it failed. */
export async function helloVerify(message: string): Promise<boolean> {
  if (!native) return false;
  return invokeSafe<boolean>("hello_verify", { message });
}


// ------------------------------------------------------------------ linked chats (OpenAI)

export interface LinkChatSend {
  id: string;
  model: string;
  instructions: string;
  input: string;
  previous: string | null;
  history: { role: "user" | "assistant"; text: string }[];
}
export interface LinkChatResult {
  responseId: string;
  text: string;
  rebuilt: boolean;
}

export const openaiHasKey = () => (native ? invokeSafe<boolean>("openai_has_key") : Promise.resolve(false));
export const openaiSetKey = (key: string) => invokeSafe<void>("openai_set_key", { key });
export const openaiClearKey = () => invokeSafe<void>("openai_clear_key");
export const openaiModels = () => invokeSafe<{ models: string[]; suggested: string | null }>("openai_models");

/** Send one message to a linked chat; `onDelta` gets the answer as it is written. */
export async function linkChatSend(req: LinkChatSend, onDelta: (text: string) => void): Promise<LinkChatResult> {
  if (!native) throw new Error("Linked chats run in the NEXUS desktop app for Windows.");
  const off = await listenTo<{ id: string; delta: string }>("nexus://linkchat", (e) => e.id === req.id && onDelta(e.delta));
  try {
    return await invokeSafe<LinkChatResult>("linkchat_send", { req });
  } finally {
    off();
  }
}
export const linkChatCancel = (id: string) => invokeSafe<void>("linkchat_cancel", { id }).catch(() => {});

/** Copy text straight through Windows (desktop app only), whichever window has focus. */
export const clipboardSet = (text: string) => invokeSafe<void>("clipboard_set", { text });

/** Copy text: through the page when it has focus, otherwise through Windows directly. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    if (!native) throw new Error("Could not copy. Select the text and press Ctrl+C.");
  }
  await invokeSafe<void>("clipboard_set", { text });
}

/* ── Relay: a message to another app and the answer back ── */

/** Where the mouse pointer is on the screen (physical pixels). */
export async function relayPoint(): Promise<{ x: number; y: number }> {
  if (!native) throw new Error("Saving a place on the screen runs in the NEXUS desktop app for Windows.");
  return invokeSafe("relay_point");
}
/** The text on the clipboard. */
export async function relayClipboard(): Promise<string> {
  if (!native) return "";
  return invokeSafe("relay_clipboard");
}
/** The text on the clipboard, read through Windows in the desktop app (no permission prompt) or the page in a browser. */
export async function readClipboard(): Promise<string> {
  if (native) return invokeSafe<string>("relay_clipboard");
  return navigator.clipboard.readText();
}
/** Click the text box at a saved place and paste `text` there (and press Enter when asked). */
export async function relayPaste(at: { x: number; y: number }, text: string, enter: boolean): Promise<void> {
  if (!native) throw new Error("Sending text to another app runs in the NEXUS desktop app for Windows.");
  return invokeSafe("relay_paste", { x: at.x, y: at.y, text, enter });
}
/** Whether NEXUS was started from the "NEXUS Auto Typer" entry (the Auto Typer alone). */
export async function typerAloneAsked(): Promise<boolean> {
  if (!native) return new URLSearchParams(location.search).get("typer") === "alone";
  return invokeSafe<boolean>("typer_alone_asked").catch(() => false);
}
