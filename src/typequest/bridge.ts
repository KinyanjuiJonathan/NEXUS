import { isTauri } from "@/data/backend";
import type { WindowMode } from "./types";

/**
 * The few ways the game window and the rest of NEXUS talk to each other.
 *
 * NEXUS opens the game only when the user asks (a button, the tray, the
 * shortcut). The game tells NEXUS when a round starts and stops, so the work
 * clock can treat play as a break. Everything else goes through the
 * database: the game saves, and NEXUS is told that game data changed.
 *
 * In a plain browser (development and automated tests) the same calls are
 * carried by a second tab and local storage.
 */

export const native = isTauri();

const PLAY_KEY = "nexus.typequest.play";

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const core = await import("@tauri-apps/api/core");
  return core.invoke<T>(cmd, args);
}

async function listen<T>(event: string, cb: (payload: T) => void): Promise<() => void> {
  if (!native) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<T>(event, (e) => cb(e.payload));
}

/** Open the game window (or bring it to the front), optionally straight on something: "break:3", "continue", "mode:race" … */
export async function openTypeQuest(launch?: string): Promise<void> {
  if (native) {
    await invoke("typequest_open", { launch: launch ?? null });
    return;
  }
  const url = new URL(location.href);
  url.search = `?window=typequest${launch ? `&launch=${encodeURIComponent(launch)}` : ""}`;
  window.open(url.toString(), "nexus-typequest", "popup,width=1180,height=760");
}

/** Called by the game once it has drawn: shows the window. Resolves to what it was launched for, if anything. */
export async function typequestReady(): Promise<string | null> {
  if (native) return invoke<string | null>("typequest_ready").catch(() => null);
  return new URLSearchParams(location.search).get("launch");
}

/** The game was asked to open on something while it was already running. */
export function onLaunch(cb: (launch: string) => void): Promise<() => void> {
  return listen<string>("nexus://typequest-launch", cb);
}

/** NEXUS asks the game to save and close ("close"). */
export function onWindowCommand(cb: (command: string) => void): Promise<() => void> {
  return listen<string>("nexus://typequest-window", cb);
}

export async function closeTypeQuest(): Promise<void> {
  if (native) await invoke("typequest_close").catch(() => {});
  else window.close();
}

export async function minimizeTypeQuest(): Promise<void> {
  if (!native) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeTypeQuest(): Promise<void> {
  if (!native) {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    return;
  }
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().toggleMaximize();
}

/** Apply how the window sits on the screen. `size` is given when the mode has its own remembered size. */
export async function applyWindowMode(mode: WindowMode, pinned: boolean, size?: { w: number; h: number }): Promise<void> {
  if (native) {
    await invoke("typequest_window", { mode, pinned, width: size?.w ?? null, height: size?.h ?? null }).catch(() => {});
    return;
  }
  // a browser can only do full screen
  try {
    if (mode === "fullscreen" && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    else if (mode !== "fullscreen" && document.fullscreenElement) await document.exitFullscreen();
  } catch {
    /* not allowed without a click: ignore */
  }
}

/** The size of the game window in CSS pixels, to remember it per mode. */
export async function windowSize(): Promise<{ w: number; h: number }> {
  return { w: window.innerWidth, h: window.innerHeight };
}

export interface PlayState {
  playing: boolean;
  at: number;
}

/** Tell NEXUS that a round is being played (repeat every few seconds while it is) or has stopped. */
export function setPlaying(playing: boolean): void {
  if (native) {
    void invoke("typequest_play", { playing }).catch(() => {});
    return;
  }
  try {
    localStorage.setItem(PLAY_KEY, JSON.stringify({ playing, at: Date.now() } satisfies PlayState));
  } catch {
    /* not essential */
  }
}

/** Hear when a round starts, carries on or stops (main window). */
export async function onPlay(cb: (state: PlayState) => void): Promise<() => void> {
  if (native) return listen<PlayState>("nexus://typequest-play", cb);
  const on = (e: StorageEvent) => {
    if (e.key !== PLAY_KEY || !e.newValue) return;
    try {
      cb(JSON.parse(e.newValue) as PlayState);
    } catch {
      /* ignore */
    }
  };
  window.addEventListener("storage", on);
  return () => window.removeEventListener("storage", on);
}

export interface GameWindowStatus {
  open: boolean;
  visible: boolean;
  focused: boolean;
  minimized: boolean;
  playing: boolean;
}

export async function typequestStatus(): Promise<GameWindowStatus> {
  if (!native) return { open: false, visible: false, focused: false, minimized: false, playing: false };
  return invoke<GameWindowStatus>("typequest_status").catch(() => ({ open: false, visible: false, focused: false, minimized: false, playing: false }));
}

export function onGameWindow(cb: (status: GameWindowStatus) => void): Promise<() => void> {
  return listen<GameWindowStatus>("nexus://typequest-state", cb);
}

/**
 * Whether the NEXUS Auto Typer is sending keystrokes right now. A round typed
 * by it is not typing practice, so it is not counted.
 */
export async function watchAutoTyper(cb: (typing: boolean) => void): Promise<() => void> {
  if (!native) return () => {};
  const busy = (s: { state?: string } | null) => !!s && (s.state === "typing" || s.state === "countdown" || s.state === "waiting");
  void invoke<{ state?: string } | null>("typer_status").then((s) => cb(busy(s))).catch(() => {});
  return listen<{ state?: string }>("nexus://typer", (s) => cb(busy(s)));
}

/** Save a PNG made by the game (a certificate) where the user chooses. Resolves to the path, or null when cancelled. */
export async function savePng(name: string, blob: Blob): Promise<string | null> {
  if (!native) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return name;
  }
  const { save } = await import("@tauri-apps/plugin-dialog");
  const path = await save({ defaultPath: name, filters: [{ name: "PNG picture", extensions: ["png"] }] });
  if (!path) return null;
  const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
  await invoke("tq_save_image", { path: path.toLowerCase().endsWith(".png") ? path : `${path}.png`, bytes });
  return path;
}
