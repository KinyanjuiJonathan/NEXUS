import { native, invokeSafe } from "./platform";

/**
 * Whether a page is drawn at a different scale from its window's display: the sign of the WebView2
 * slip described in src-tauri/src/refit.rs (text far too large until the window is resized).
 */
export function scaledWrong(pixelRatio: number, scaleFactor: number): boolean {
  if (!Number.isFinite(pixelRatio) || !Number.isFinite(scaleFactor) || scaleFactor <= 0) return false;
  return Math.abs(pixelRatio - scaleFactor) > 0.01;
}

let busy = false;

/** Check once, and resize the window invisibly when the page is drawn at the wrong scale. */
export async function refitIfScaledWrong(): Promise<boolean> {
  if (!native || busy || document.visibilityState !== "visible") return false;
  busy = true;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const sf = await getCurrentWindow().scaleFactor();
    if (!scaledWrong(window.devicePixelRatio, sf)) return false;
    console.warn(`[nexus] page drawn at ${window.devicePixelRatio}× in a ${sf}× window: refitting`);
    return await invokeSafe<boolean>("window_refit");
  } catch {
    return false;
  } finally {
    busy = false;
  }
}

/**
 * Watch for the slip in this window: a few times while it opens (the window is moved into place and
 * shown in that time), whenever it comes back into view, and after the display's scale changes.
 */
export function watchScale() {
  if (!native) return;
  for (const ms of [300, 1200, 3000]) setTimeout(() => void refitIfScaledWrong(), ms);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") setTimeout(() => void refitIfScaledWrong(), 250);
  });
  window.addEventListener("focus", () => setTimeout(() => void refitIfScaledWrong(), 150));
  void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => getCurrentWindow().onScaleChanged(() => setTimeout(() => void refitIfScaledWrong(), 300))).catch(() => {});
}
