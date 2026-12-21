import { useEffect, useState } from "react";
import { native } from "@/lib/platform";

type Edge = "North" | "South" | "East" | "West" | "NorthEast" | "NorthWest" | "SouthEast" | "SouthWest";

/**
 * Resize borders NEXUS draws itself, along the window's edges and corners. The window has no
 * Windows frame, and with two monitors at different scales the borders Windows gives a frameless
 * window can stop answering until the window is maximized and restored. These always work. Hidden
 * while the window is maximized, when there is nothing to resize.
 */
export function WindowEdges() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!native) return;
    let off: (() => void) | undefined;
    let gone = false;
    void (async () => {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const w = getCurrentWindow();
      const check = async () => !gone && setShow(!(await w.isMaximized()) && !(await w.isFullscreen()));
      await check();
      const u = await w.onResized(() => void check());
      if (gone) u();
      else off = u;
    })().catch(() => {});
    return () => {
      gone = true;
      off?.();
    };
  }, []);
  if (!show) return null;
  const grab = (edge: Edge) => (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => getCurrentWindow().startResizeDragging(edge)).catch(() => {});
  };
  const edges: [Edge, string][] = [
    ["North", "we-n"], ["South", "we-s"], ["East", "we-e"], ["West", "we-w"],
    ["NorthWest", "we-nw"], ["NorthEast", "we-ne"], ["SouthWest", "we-sw"], ["SouthEast", "we-se"],
  ];
  return (
    <>
      {edges.map(([edge, cls]) => (
        <div key={edge} className={`win-edge ${cls}`} onMouseDown={grab(edge)} aria-hidden />
      ))}
    </>
  );
}
