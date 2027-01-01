import { StrictMode, lazy, Suspense } from "react";
import { watchScale } from "./lib/refit";
import { WindowEdges } from "./components/WindowEdges";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { bootstrapStore } from "./store";
import { isTauri } from "./data/backend";

const App = lazy(() => import("./App"));
const OverlayApp = lazy(() => import("./overlay/OverlayApp"));
const RegionPicker = lazy(() => import("./region/RegionPicker"));
const RegionFrame = lazy(() => import("./region/RegionFrame"));
const TypeQuestApp = lazy(() => import("./typequest"));
const LabApp = lazy(() => import("./lab/LabApp"));
const ScreensBar = lazy(() => import("./screens-bar"));

async function detectWindow(): Promise<"main" | "overlay" | "region" | "frame" | "typequest" | "lab" | "tabs"> {
  // one picker window per monitor: region-0, region-1, …
  const named = (label: string | null) => (label === "overlay" ? "overlay" : label === "frame" ? "frame" : label === "typequest" ? "typequest" : label === "lab" ? "lab" : label?.startsWith("region") ? "region" : label?.startsWith("tabs") ? "tabs" : "main");
  if (isTauri()) {
    const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
    return named(getCurrentWebviewWindow().label);
  }
  return named(new URLSearchParams(location.search).get("window"));
}

async function boot() {
  const kind = await detectWindow();
  // The full-size windows put right a page drawn at the wrong scale (see lib/refit.ts).
  if (kind === "main" || kind === "lab" || kind === "typequest") watchScale();
  if (kind === "overlay") document.documentElement.classList.add("overlay");
  if (kind === "frame") {
    // The outline around the region being read: see-through, no data, no app shell.
    document.documentElement.classList.add("overlay");
    createRoot(document.getElementById("root")!).render(
      <Suspense fallback={null}>
        <RegionFrame />
      </Suspense>,
    );
    return;
  }
  if (kind === "region") {
    // The region picker is a see-through sheet over the screen: no data, no app shell.
    document.documentElement.classList.add("overlay");
    createRoot(document.getElementById("root")!).render(
      <Suspense fallback={null}>
        <RegionPicker />
      </Suspense>,
    );
    return;
  }
  if (kind === "tabs") {
    // The bar above windows that share a place (Screens): no data, no app shell.
    createRoot(document.getElementById("root")!).render(
      <Suspense fallback={null}>
        <ScreensBar />
      </Suspense>,
    );
    return;
  }
  if (kind === "typequest") {
    // The typing game keeps its own state and talks to the database through its own commands:
    // it never loads the NEXUS store, so nothing it does can touch tasks, timers or settings.
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <Suspense fallback={null}>
          <TypeQuestApp />
        </Suspense>
      </StrictMode>,
    );
    return;
  }
  await bootstrapStore();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Suspense fallback={null}>{kind === "overlay" ? <OverlayApp /> : kind === "lab" ? <LabApp /> : <App />}</Suspense>
      {kind === "main" && <WindowEdges />}
    </StrictMode>,
  );
}

boot().catch((e) => {
  const root = document.getElementById("root")!;
  root.innerHTML = `<div style="padding:32px;font-family:Segoe UI,sans-serif;color:#e6edf7;background:#070a12;height:100%">
    <h2>NEXUS could not start</h2><p style="color:#fca5a5">${String(e?.message ?? e).replace(/</g, "&lt;")}</p>
    <p style="color:#7e8ba3">Your data has not been modified. See README → Troubleshooting.</p></div>`;
});
