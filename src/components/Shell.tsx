import { usePreview } from "@/lib/usePreview";
import { useManagerPc } from "@/lib/managerPc";
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Landmark } from "lucide-react";
import { CalendarDays, Gamepad2, Globe, Keyboard, LayoutDashboard, LineChart, ListTodo, Maximize2, Mic, Minimize2, Minus, MonitorUp, PanelTop, Plus, Settings, Square, Timer, X } from "lucide-react";
import { launchTypeQuest, useTypeQuest } from "@/typequest/nexus";
import { useUI, type View } from "@/store/ui";
import { useNexus, nexus } from "@/store";
import { closeWindow, minimizeWindow, native, setOverlayVisible, toggleMaximize, toggleOverlay } from "@/lib/platform";
import { useOverlayState } from "@/lib/useOverlay";
import { isBusy, useTyper } from "@/lib/typer/controller";
import { AiMaverix, Flags, PoweredBy, VersionBadge } from "./Brand";
import { ZoneClock } from "./DualClock";

const CLOCK_ACCENTS = ["#22d3ee", "#a78bfa", "#34d399", "#fbbf24", "#f472b6", "#60a5fa"];
import { IconButton, Kbd, cx } from "./ui";
import { useNow } from "@/lib/ticker";
import { formatClock, remainingMs, elapsedMs } from "@/lib/countdown";

export const NAV: { view: View; label: string; icon: ReactNode; key: string }[] = [
  { view: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} />, key: "1" },
  { view: "tasks", label: "Tasks", icon: <ListTodo size={18} />, key: "2" },
  { view: "calendar", label: "Calendar", icon: <CalendarDays size={18} />, key: "3" },
  { view: "focus", label: "Focus & Timers", icon: <Timer size={18} />, key: "4" },
  { view: "insights", label: "Insights", icon: <LineChart size={18} />, key: "5" },
  { view: "typer", label: "Auto Typer", icon: <Keyboard size={18} />, key: "6" },
  { view: "screens", label: "Screens", icon: <MonitorUp size={18} />, key: "8" },
  { view: "accounts", label: "Accounts", icon: <Landmark size={18} />, key: "7" },
];

function ActiveTimerPill() {
  const now = useNow();
  const timers = useNexus((s) => s.timers);
  const t = timers.find((x) => x.state === "running") ?? timers.find((x) => x.state === "paused");
  const setView = useUI((s) => s.setView);
  if (!t) return null;
  const val = t.kind === "stopwatch" ? elapsedMs(t, now) : remainingMs(t, now);
  return (
    <button onClick={() => setView("focus")} className="no-drag flex items-center gap-2 h-7 px-2.5 rounded-full glass text-xs hover:border-accent transition" title="Open Focus">
      <span className={cx("h-1.5 w-1.5 rounded-full", t.state === "running" ? "bg-success animate-pulse" : "bg-warning")} />
      <span className="font-mono tabular text-fg">{formatClock(val)}</span>
      <span className="text-muted max-w-[120px] truncate">{t.label}</span>
    </button>
  );
}

export function TitleBar() {
  const settings = useNexus((s) => s.settings);
  const openCommand = useUI((s) => s.openCommand);
  const overlay = useOverlayState();
  const preview = usePreview();
  return (
    <header data-tauri-drag-region className="drag-region h-11 shrink-0 flex items-center gap-3 pl-4 pr-1 border-b border-line">
      <div data-tauri-drag-region className="flex items-center gap-2 min-w-[180px]">
        <img src="/logo.svg" alt="" className="h-5 w-5 pointer-events-none" />
        <span data-tauri-drag-region className="font-display font-semibold tracking-[0.25em] text-[13px] text-gradient">NEXUS</span>
        {preview && <span data-tauri-drag-region className="font-display font-semibold tracking-[0.18em] text-[11px] text-warning border border-[color-mix(in_oklab,var(--warning)_50%,transparent)] rounded-md px-1.5 leading-[18px]">PREVIEW</span>}
        <span data-tauri-drag-region className="hidden lg:flex items-center gap-2 pl-2 border-l border-line pointer-events-none">
          <AiMaverix className="text-[9px]" />
          <VersionBadge className="text-[9px] text-muted" />
        </span>
      </div>
      <div data-tauri-drag-region className="flex-1 flex items-center justify-center gap-4">
        {/* The clocks are the way to the world clock page: converter, day planner, and which clocks show here. */}
        <button type="button" onClick={() => useUI.getState().setView("clocks")} title="World clocks: open the converter and choose the clocks shown here" className="no-drag hidden md:flex items-center gap-3 h-8 px-2.5 rounded-lg hover:bg-hover transition">
          {settings.headerClocks.map((c, i) => (
            <span key={c.zone + i} className="flex items-center gap-3">
              {i > 0 && <span className="h-3 w-px bg-line-strong" />}
              <ZoneClock zone={c.label === "TX" ? settings.texasZone : c.zone} label={c.label} flag={c.label} hour12={settings.hour12} compact accent={CLOCK_ACCENTS[i % CLOCK_ACCENTS.length]} />
            </span>
          ))}
          {settings.headerClocks.length === 0 && <span className="flex items-center gap-1.5 text-xs text-muted"><Globe size={14} /> World clocks</span>}
        </button>
        <ActiveTimerPill />
      </div>
      <div className="no-drag flex items-center gap-1">
        <button onClick={() => openCommand(false)} className="hidden lg:flex items-center gap-2 h-7 px-2.5 rounded-lg text-xs text-muted hover:text-fg hover:bg-hover transition">
          Command <Kbd>Ctrl K</Kbd>
        </button>
        <button
          onClick={() => useUI.getState().openTimeHours(true)}
          title="Time zone & working hours"
          aria-label={`Time zone and working hours. Times are shown in ${settings.homeZone}`}
          className="flex items-center gap-1.5 h-7 px-2 rounded-lg text-xs text-muted hover:text-fg hover:bg-hover transition"
        >
          <Globe size={14} className="text-accent" />
          <span className="hidden xl:inline tabular">{settings.homeZone.split("/").pop()!.replace(/_/g, " ")}</span>
        </button>
        <IconButton label="Voice command (Ctrl+Shift+V)" onClick={() => openCommand(true)}>
          <Mic size={16} />
        </IconButton>
        <IconButton label={`${overlay.visible ? "Hide" : "Show"} the floating overlay (${settings.shortcuts.toggleOverlay.replace("CommandOrControl", "Ctrl")})`} active={overlay.visible} onClick={() => void toggleOverlay()} disabled={!native}>
          <PanelTop size={16} />
        </IconButton>
        {native && (
          <IconButton label={settings.fullScreen ? "Leave full screen (F11)" : "Full screen: cover this whole screen, its taskbar included (F11)"} active={settings.fullScreen} onClick={() => void nexus().setSetting("fullScreen", !settings.fullScreen)}>
            {settings.fullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </IconButton>
        )}
        {native && (
          <div className="flex items-center ml-1">
            <IconButton label="Minimize" onClick={() => void minimizeWindow()} size={40} className="!rounded-none h-11">
              <Minus size={15} />
            </IconButton>
            <IconButton label="Maximize" onClick={() => void toggleMaximize()} size={40} className="!rounded-none h-11">
              <Square size={13} />
            </IconButton>
            <IconButton label="Close to tray" onClick={() => void closeWindow()} size={40} className="!rounded-none h-11 hover:!bg-red-600 hover:!text-white">
              <X size={16} />
            </IconButton>
          </div>
        )}
      </div>
    </header>
  );
}

export function Sidebar() {
  const view = useUI((s) => s.view);
  const manager = useManagerPc((s) => s.is);
  const setView = useUI((s) => s.setView);
  const openTask = useUI((s) => s.openTask);
  const overdue = useNexus((s) => s.tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== "done" && t.dueAt != null && t.dueAt < Date.now()).length);
  const overlay = useOverlayState();
  const typing = useTyper((s) => isBusy(s.status));
  const gameOpen = useTypeQuest((s) => s.window.open);
  const shortcut = useNexus((s) => s.settings.shortcuts.toggleTypeQuest);
  return (
    <nav aria-label="Main" className="w-[72px] lg:w-[220px] shrink-0 flex flex-col gap-1 p-3 border-r border-line">
      <button
        onClick={() => openTask(null)}
        className="mb-3 h-10 rounded-xl flex items-center justify-center lg:justify-start gap-2 lg:px-3 font-medium text-white bg-gradient-to-r from-sky-500 via-blue-500 to-violet-500 shadow-[0_6px_24px_-8px_rgba(56,189,248,0.7)] hover:brightness-110 active:scale-[0.98] transition"
        title="New task (N)"
      >
        <Plus size={18} />
        <span className="hidden lg:inline">New task</span>
        <span className="hidden lg:inline ml-auto"><Kbd>N</Kbd></span>
      </button>
      {NAV.filter((n) => n.view !== "accounts" || manager).map((n) => (
        <button
          key={n.view}
          onClick={() => setView(n.view)}
          aria-current={view === n.view ? "page" : undefined}
          title={n.key ? `${n.label} (${n.key})` : n.label}
          className={cx("relative h-10 rounded-xl flex items-center justify-center lg:justify-start gap-3 lg:px-3 text-sm transition-colors", view === n.view ? "text-fg" : "text-muted hover:text-fg hover:bg-hover")}
        >
          {view === n.view && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-hover border border-line" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
          {view === n.view && <motion.span layoutId="nav-bar" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-gradient-to-b from-cyan-400 to-violet-500" />}
          <span className={cx("relative", view === n.view && "text-accent")}>{n.icon}</span>
          <span className="relative hidden lg:inline">{n.label}</span>
          {n.view === "typer" && typing && <span className="relative lg:ml-auto absolute lg:static top-2 right-2 h-2 w-2 rounded-full bg-success animate-pulse" title="Typing now" />}
          {n.view === "tasks" && overdue > 0 && (
            <span className="relative lg:ml-auto absolute lg:static top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center" title={`${overdue} overdue`}>
              {overdue}
            </span>
          )}
        </button>
      ))}
      <div className="flex-1" />
      {/* The typing game opens in its own window; NEXUS carries on underneath. */}
      <button
        onClick={() => launchTypeQuest()}
        title={`TypeQuest, the typing game (${shortcut.replace("CommandOrControl", "Ctrl")})`}
        className={cx("relative h-10 rounded-xl flex items-center justify-center lg:justify-start gap-3 lg:px-3 text-sm transition-colors", gameOpen ? "text-fg" : "text-muted hover:text-fg hover:bg-hover")}
      >
        <Gamepad2 size={18} className={cx(gameOpen && "text-accent")} />
        <span className="hidden lg:inline">TypeQuest</span>
        {gameOpen && <span className="lg:ml-auto absolute lg:static top-2 right-2 h-2 w-2 rounded-full bg-accent" title="The game window is open" />}
      </button>
      {/* Always-visible switch for the floating overlay: closing the overlay only hides it. */}
      <button
        role="switch"
        aria-checked={overlay.visible}
        disabled={!native}
        onClick={() => void setOverlayVisible(!overlay.visible)}
        title={native ? (overlay.visible ? "Hide the floating overlay" : "Show the floating overlay") : "The floating overlay is part of the desktop app"}
        className={cx("relative h-10 rounded-xl flex items-center justify-center lg:justify-start gap-3 lg:px-3 text-sm transition-colors disabled:opacity-50", overlay.visible ? "text-fg" : "text-muted hover:text-fg hover:bg-hover")}
      >
        <PanelTop size={18} className={cx(overlay.visible && "text-accent")} />
        <span className="hidden lg:inline">Overlay</span>
        <span className={cx("hidden lg:block ml-auto relative h-5 w-9 rounded-full transition-colors", overlay.visible ? "bg-gradient-to-r from-sky-500 to-violet-500" : "bg-line-strong")}>
          <span className={cx("absolute top-0.5 left-0 h-4 w-4 rounded-full bg-white shadow transition-transform", overlay.visible ? "translate-x-[18px]" : "translate-x-0.5")} />
        </span>
        <span className={cx("lg:hidden absolute h-1.5 w-1.5 rounded-full translate-x-3 -translate-y-3", overlay.visible ? "bg-accent" : "hidden")} />
      </button>
      <button
        onClick={() => { useUI.getState().openSettings(null); setView("settings"); }}
        aria-current={view === "settings" ? "page" : undefined}
        className={cx("h-10 rounded-xl flex items-center justify-center lg:justify-start gap-3 lg:px-3 text-sm transition-colors", view === "settings" ? "text-fg bg-hover" : "text-muted hover:text-fg hover:bg-hover")}
        title="Settings (,)"
      >
        <Settings size={18} />
        <span className="hidden lg:inline">Settings</span>
      </button>
      <div className="mt-2 pt-3 border-t border-line flex flex-col items-center lg:items-start gap-1 lg:px-3" aria-label="AI Maverix. Powered by Digital Nomads, Kenya and United States">
        <AiMaverix className="hidden lg:inline text-[10px]" />
        <div className="hidden lg:block"><PoweredBy className="text-[10px]" flagHeight={9} /></div>
        <button type="button" onClick={() => { useUI.getState().setView("settings"); useUI.getState().openSettings("about"); }} className="hidden lg:block text-left hover:text-accent" title="See what changed in this version">
          <VersionBadge full className="text-[9px] text-muted" />
        </button>
        <Flags height={9} className="lg:hidden flex-col !gap-1" />
      </div>
    </nav>
  );
}
