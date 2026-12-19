import { create } from "zustand";
import { nexus } from "@/store";
import { listenTo, native, typerStart, typerStatus, typerStop, type TyperStatus } from "@/lib/platform";
import { buildPlan } from "./engine";
import { addRecent, parseRecent, type RecentText } from "./quick";
import { useRelay } from "@/lib/relay/store";

const TEXT_KEY = "nexus.typer.text";
const RECENT_KEY = "nexus.typer.recent";
const IDLE: TyperStatus = { state: "idle", secondsLeft: null, progress: 0, locked: false, message: null };

const loadText = () => {
  try {
    return localStorage.getItem(TEXT_KEY) ?? "";
  } catch {
    return "";
  }
};

const loadRecent = () => {
  try {
    return parseRecent(localStorage.getItem(RECENT_KEY));
  } catch {
    return [];
  }
};

let saveTimer: ReturnType<typeof setTimeout> | null = null;

interface TyperStore {
  /** Text to type, with its formatting markers. Kept on this PC only. */
  text: string;
  status: TyperStatus;
  /** True between pressing Start and the native side taking over. */
  starting: boolean;
  /** Texts typed recently, newest first (shown in the overlay's Auto Typer). Kept on this PC only. */
  recent: RecentText[];
  setText(text: string): void;
  /** Save the text box now instead of after the short pause (before another window reads it). */
  flush(): void;
  forgetRecent(text?: string): void;
  /** Type the text box, or `text` when given (the text box is left as it is). */
  start(text?: string): Promise<void>;
  stop(): Promise<void>;
  toggle(): Promise<void>;
}

export const isBusy = (s: TyperStatus) => s.state === "countdown" || s.state === "waiting" || s.state === "typing" || s.state === "paused";

export const useTyper = create<TyperStore>((set, get) => ({
  text: loadText(),
  status: IDLE,
  starting: false,
  recent: loadRecent(),
  setText: (text) => {
    set({ text });
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(TEXT_KEY, text);
      } catch {
        /* storage full or unavailable: the text still works for this session */
      }
    }, 400);
  },
  flush: () => {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      localStorage.setItem(TEXT_KEY, get().text);
    } catch {
      /* not essential */
    }
  },
  forgetRecent: (text) => {
    const recent = text == null ? [] : get().recent.filter((r) => r.text !== text);
    set({ recent });
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    } catch {
      /* not essential */
    }
  },
  start: async (given?: string) => {
    if (get().starting || isBusy(get().status)) return;
    const toast = nexus().toast;
    const options = nexus().settings.typer;
    const text = typeof given === "string" ? given : get().text;
    if (!text.trim()) {
      toast({ kind: "warning", title: "Nothing to type", body: "Add some text to the Auto Typer first.", ttl: 4000 });
      return;
    }
    if (!native) {
      toast({ kind: "info", title: "Auto Typer runs in the desktop app", body: "It sends real keystrokes through Windows, which a browser preview can't do.", ttl: 6000 });
      return;
    }
    set({ starting: true });
    try {
      const plan = buildPlan(text, options);
      await typerStart({ events: plan.events, countdown: Math.min(600, Math.max(0, Math.round(options.countdown) || 0)), lock: options.lock });
      const recent = addRecent(loadRecent(), text, Date.now());
      set({ recent });
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
      } catch {
        /* not essential */
      }
    } catch (e) {
      set({ status: { ...IDLE, state: "error", message: String(e) } });
      toast({ kind: "error", title: "Auto Typer couldn't start", body: String(e) });
    } finally {
      set({ starting: false });
    }
  },
  stop: async () => {
    await typerStop();
  },
  toggle: async () => {
    if (isBusy(get().status)) await get().stop();
    else await get().start();
  },
}));

let statusWired = false;

/**
 * Follow the native typing status, and keep the text box and the recent list in step with
 * the other NEXUS windows (the Auto Typer screen and the overlay's Auto Typer share them).
 * Safe to call from any window, any number of times.
 */
export function initTyperStatus() {
  if (statusWired) return;
  statusWired = true;
  void typerStatus().then((s) => s && useTyper.setState({ status: s }));
  void listenTo<TyperStatus>("nexus://typer", (status) => useTyper.setState({ status }));
  window.addEventListener("storage", (e) => {
    if (e.key === TEXT_KEY && typeof e.newValue === "string" && e.newValue !== useTyper.getState().text) {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      useTyper.setState({ text: e.newValue });
    }
    if (e.key === RECENT_KEY) useTyper.setState({ recent: parseRecent(e.newValue) });
  });
}

let wired = false;

/**
 * Listen for native status updates and the global start/stop shortcut.
 * Called once from the main window, so the shortcut works on any screen. Only the main
 * window answers the shortcut (it has the same text as the overlay), so a press starts
 * one run, never two.
 */
export function initTyper() {
  if (wired) return;
  wired = true;
  initTyperStatus();
  // One key for whichever mode is on screen: the relay's next step, or start/stop typing.
  void listenTo("nexus://typer-toggle", () => void (useRelay.getState().active ? useRelay.getState().advance() : useTyper.getState().toggle()));
}
