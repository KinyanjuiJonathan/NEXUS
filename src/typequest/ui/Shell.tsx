import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AlertTriangle, BarChart3, CalendarCheck, CheckCircle2, Gamepad2, Gift, Home, Info, Keyboard as KeyboardIcon, Map as MapIcon, Maximize, Minimize2, Minus, PictureInPicture2, Pin, Settings as SettingsIcon, Square, UserRound, Volume2, VolumeX, X } from "lucide-react";
import { sfx } from "../audio/sfx";
import { closeTypeQuest, minimizeTypeQuest, native, toggleMaximizeTypeQuest } from "../bridge";
import { seasonDue, seasonOf } from "../core/plans";
import { itemById } from "../core/rewards";
import { pauseActiveRound } from "../modes/useRound";
import { specLabel } from "../spec";
import { game, useGame, useLevel, type Screen } from "../store";
import { CoinCount, cx } from "./kit";

/**
 * The game window's frame: its own title bar (the window has no system
 * frame), the navigation, the animated backdrop and the notices.
 */

const TABS: { name: Screen["name"]; label: string; icon: ReactNode }[] = [
  { name: "home", label: "Dashboard", icon: <Home size={16} /> },
  { name: "modes", label: "Play", icon: <Gamepad2 size={16} /> },
  { name: "campaign", label: "Campaign", icon: <MapIcon size={16} /> },
  { name: "missions", label: "Missions", icon: <CalendarCheck size={16} /> },
  { name: "stats", label: "Analytics", icon: <BarChart3 size={16} /> },
  { name: "rewards", label: "Rewards", icon: <Gift size={16} /> },
  { name: "profile", label: "Profile", icon: <UserRound size={16} /> },
];

/** Save what is in progress, then close the window. */
export async function closeWindow(): Promise<void> {
  pauseActiveRound();
  await Promise.race([game().settle(), new Promise((r) => setTimeout(r, 900))]);
  await closeTypeQuest();
}

function TitleBar() {
  const settings = useGame((s) => s.state.settings);
  const coins = useGame((s) => s.state.profile.coins);
  const screen = useGame((s) => s.screen.name);
  const round = useGame((s) => s.round);
  const level = useLevel();
  const [full, setFull] = useState(false);
  const mode = settings.windowMode;
  const muted = !settings.sfxOn && !settings.musicOn;
  const g = game();

  return (
    <header className="tq-titlebar" data-tauri-drag-region>
      <span className="h-6 w-6 rounded-lg inline-flex items-center justify-center pointer-events-none" style={{ color: "#04121a", background: "linear-gradient(135deg, var(--tq-a), var(--tq-b))" }}>
        <KeyboardIcon size={14} />
      </span>
      <span data-tauri-drag-region className="tq-display text-[12.5px] font-semibold tracking-[0.24em]" style={{ color: "var(--tq-dim)" }}>
        NEXUS
      </span>
      <span data-tauri-drag-region className="tq-display text-[13.5px] font-bold tracking-[0.12em] tq-grad">
        TYPEQUEST
      </span>
      <span data-tauri-drag-region className="flex-1 min-w-0 text-center text-xs tq-dim truncate px-3">
        {screen === "play" && round ? specLabel(round.spec) : ""}
      </span>

      <span className="tq-hide-compact tq-hide-narrow inline-flex items-center gap-3 mr-2 pointer-events-none">
        <span className="tq-num text-[12px] font-semibold" style={{ color: "var(--tq-ink2)" }}>
          LV {level.level}
        </span>
        <CoinCount n={coins} size={13} className="text-[12.5px]" />
      </span>

      <button
        type="button"
        className={cx("tq-icon-btn", !muted && "on")}
        title={muted ? "Sound is off. Click to switch it on." : "Sound is on. Click to mute everything."}
        aria-label={muted ? "Unmute" : "Mute"}
        onClick={() => void g.setSettings(muted ? { sfxOn: true } : { sfxOn: false, musicOn: false })}
      >
        {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
      </button>
      <button type="button" className={cx("tq-icon-btn", settings.pinned && "on")} title={settings.pinned ? "Pinned above other windows. Click to unpin." : "Keep this window above other windows"} aria-label="Pin on top" aria-pressed={settings.pinned} onClick={() => void g.setWindowMode(mode, !settings.pinned)}>
        <Pin size={15} />
      </button>
      <button type="button" className={cx("tq-icon-btn", mode === "compact" && "on")} title={mode === "compact" ? "Back to the full window" : "Compact window: just the game, in a small window"} aria-label="Compact window" aria-pressed={mode === "compact"} onClick={() => void g.setWindowMode(mode === "compact" ? "window" : "compact")}>
        <Minimize2 size={15} />
      </button>
      <button type="button" className={cx("tq-icon-btn", mode === "floating" && "on")} title={mode === "floating" ? "Back to the full window" : "Floating window: small and always on top"} aria-label="Floating window" aria-pressed={mode === "floating"} onClick={() => void g.setWindowMode(mode === "floating" ? "window" : "floating")}>
        <PictureInPicture2 size={15} />
      </button>
      <button
        type="button"
        className={cx("tq-icon-btn", full && "on")}
        title={full ? "Leave full screen" : "Full screen"}
        aria-label="Full screen"
        aria-pressed={full}
        onClick={() => {
          setFull(!full);
          void g.setWindowMode("fullscreen");
        }}
      >
        <Maximize size={15} />
      </button>

      <span className="w-px h-4 mx-1" style={{ background: "var(--tq-line2)" }} />
      {native && (
        <>
          <button type="button" className="tq-win-btn" aria-label="Minimize" title="Minimize" onClick={() => void minimizeTypeQuest()}>
            <Minus size={15} />
          </button>
          <button type="button" className="tq-win-btn" aria-label="Maximize" title="Maximize" onClick={() => void toggleMaximizeTypeQuest()}>
            <Square size={12} />
          </button>
        </>
      )}
      <button type="button" className="tq-win-btn close" aria-label="Close" title="Close TypeQuest. Your progress is saved." onClick={() => void closeWindow()}>
        <X size={16} />
      </button>
    </header>
  );
}

function Nav() {
  const screen = useGame((s) => s.screen.name);
  const state = useGame((s) => s.state);
  const days = useGame((s) => s.days);
  const moment = useGame((s) => s.moment);
  // a dot on Missions when a season reward is waiting to be collected
  const due = seasonDue(seasonOf(moment().day, days, state.inventory, state.settings.dailyGoalMin, state.settings.practiceDays.length)).length > 0;
  const at = screen === "setup" || screen === "break" ? "modes" : screen;
  return (
    <nav className="tq-nav" aria-label="TypeQuest">
      {TABS.map((t) => (
        <button
          key={t.name}
          type="button"
          className={cx("tq-tab", at === t.name && "on")}
          aria-current={at === t.name ? "page" : undefined}
          title={t.label}
          onClick={() => {
            sfx.click();
            game().go({ name: t.name } as Screen);
          }}
        >
          {t.icon}
          <span>{t.label}</span>
          {t.name === "missions" && due && <i className="tq-dot" />}
        </button>
      ))}
      <span className="flex-1" />
      <button
        type="button"
        className={cx("tq-tab", screen === "settings" && "on")}
        title="Settings"
        aria-label="Settings"
        onClick={() => {
          sfx.click();
          game().go({ name: "settings" });
        }}
      >
        <SettingsIcon size={16} />
        <span>Settings</span>
      </button>
    </nav>
  );
}

function Notices() {
  const notices = useGame((s) => s.notices);
  const saveError = useGame((s) => s.saveError);
  return (
    <div className="absolute z-[80] right-4 bottom-4 flex flex-col gap-2 items-end pointer-events-none" aria-live="polite">
      {saveError && (
        <div className="tq-panel px-4 py-3 flex items-start gap-3 max-w-sm pointer-events-auto" style={{ borderColor: "color-mix(in oklab, var(--tq-gold) 50%, transparent)" }}>
          <AlertTriangle size={18} style={{ color: "var(--tq-gold)" }} className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="tq-display font-semibold text-[13px]">Saving is being retried</p>
            <p className="text-xs tq-dim">Nothing is lost: your progress is kept here and written as soon as the database answers.</p>
          </div>
        </div>
      )}
      {notices.map((n) => (
        <button key={n.id} type="button" className="tq-panel tq-rise px-4 py-3 flex items-start gap-3 max-w-sm text-left pointer-events-auto" onClick={() => game().dismiss(n.id)}>
          <span className="mt-0.5 shrink-0" style={{ color: n.kind === "good" ? "var(--tq-ok)" : n.kind === "bad" ? "var(--tq-bad)" : "var(--tq-a)" }}>{n.kind === "good" ? <CheckCircle2 size={18} /> : n.kind === "bad" ? <AlertTriangle size={18} /> : <Info size={18} />}</span>
          <span className="min-w-0">
            <span className="block tq-display font-semibold text-[13px]">{n.title}</span>
            {n.text && <span className="block text-xs tq-dim">{n.text}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const settings = useGame((s) => s.state.settings);
  const themeId = useGame((s) => s.state.profile.equipped.theme);
  const screen = useGame((s) => s.screen.name);
  const reduced = useGame((s) => s.nexus.reducedMotion);
  const theme = itemById(themeId)?.data;
  const compact = settings.windowMode !== "window";
  const anim = settings.animations === "full" && reduced ? "reduced" : settings.animations;
  const fx = anim === "off" ? 0 : anim === "reduced" ? Math.min(0.45, settings.intensity) : settings.intensity;
  const style = {
    ...(theme ? { "--tq-a": theme.a, "--tq-b": theme.b, "--tq-c": theme.c, "--tq-bg": theme.bg, "--tq-bg2": theme.bg2 } : {}),
    "--tq-scale": settings.textScale,
    "--tq-fx": fx,
  } as CSSProperties;

  // the window is an application, not a web page: no browser menu, no dragging of pictures or text
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    window.addEventListener("contextmenu", stop);
    window.addEventListener("dragstart", stop);
    return () => {
      window.removeEventListener("contextmenu", stop);
      window.removeEventListener("dragstart", stop);
    };
  }, []);

  const playing = screen === "play";
  return (
    <div className="tq" style={style} data-compact={compact ? "1" : undefined} data-anim={anim} data-screen={screen}>
      <div className="tq-backdrop" aria-hidden>
        <i />
        <i />
      </div>
      <TitleBar />
      {!playing && <Nav />}
      <main className={cx("tq-main", playing && "overflow-hidden")}>{children}</main>
      <Notices />
    </div>
  );
}
