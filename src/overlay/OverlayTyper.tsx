import { useEffect, useMemo, useState, type ReactNode, useRef } from "react";
import { ClipboardPaste, ClipboardType, CornerDownLeft, MessageSquareText, Eraser, History, Lock, Maximize2, Minus, Play, Plus, Square, X, List, SlidersHorizontal } from "lucide-react";
import { useNexus, nexus } from "@/store";
import { useNow } from "@/lib/ticker";
import { clockFor, KENYA_ZONE } from "@/lib/time";
import { native, readClipboard, typerShortcut } from "@/lib/platform";
import { MAX_REPEAT, buildPlan, type TyperOptions } from "@/lib/typer/engine";
import { initTyperStatus, isBusy, useTyper } from "@/lib/typer/controller";
import { COUNTDOWN_PRESETS, MISTAKE_PRESETS, SPEED_PRESETS, WPM_MAX, WPM_MIN, clampWpm, previewOf, ringOffset, secondsLeft, shortClock, withOption, type Preset } from "@/lib/typer/quick";
import { TyperEditor, type TyperEditorHandle } from "@/components/TyperEditor";
import { cx } from "@/components/ui";

const accel = (s: string) => s.replace("CommandOrControl", "Ctrl");
const RING = 2 * Math.PI * 27;
/** From this height there is room for the text and the quick settings together. */
const ROOMY = 520;

/** Open the full Auto Typer screen in the main window. */
async function openFullTyper() {
  if (!native) return;
  const { emitTo } = await import("@tauri-apps/api/event");
  const { getAllWebviewWindows } = await import("@tauri-apps/api/webviewWindow");
  const main = (await getAllWebviewWindows()).find((w) => w.label === "main");
  await main?.show();
  await main?.unminimize();
  await main?.setFocus();
  await emitTo("main", "nexus://open-typer", null);
}

function Chips<T>({ label, presets, value, onPick, disabled, after }: { label: string; presets: Preset<T>[]; value: T; onPick: (v: T) => void; disabled: boolean; after?: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <span className="w-[62px] shrink-0 text-[9px] uppercase tracking-wider text-muted">{label}</span>
      <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar" role="group" aria-label={label || "Speed presets"}>
        {presets.map((p) => (
          <button key={p.label} type="button" className="ot-chip" aria-pressed={p.value === value} title={p.title} disabled={disabled} onClick={() => onPick(p.value)}>
            {p.label}
          </button>
        ))}
      </div>
      {after}
    </div>
  );
}

/**
 * The overlay's Auto Typer face. It is the same Auto Typer as the full screen: the same text
 * box (shared with it as you type), the same settings, the same native typing engine and the
 * same start/stop key. It only adds what suits a small window that floats over the app you are
 * typing into: a start ring, one-tap presets, the clipboard, and your recent texts.
 */
export default function OverlayTyper({ header, top, visible }: { header: ReactNode; /** The work clock and the switch back to tasks. */ top: ReactNode; visible: boolean }) {
  const now = useNow();
  const { options, shortcut, hour12, texasZone } = useNexus((s) => ({ options: s.settings.typer, shortcut: s.settings.shortcuts.toggleTyper, hour12: s.settings.hour12, texasZone: s.settings.texasZone }));
  const editor = useRef<TyperEditorHandle>(null);
  const { text, status, starting, recent, setText, start, stop, flush, forgetRecent } = useTyper();
  const busy = isBusy(status) || starting;
  const literal = options.format === "literal";
  // In a small overlay the quick settings wait behind a button, and take the place of the text while they are open.
  const [tall, setTall] = useState(() => window.innerHeight >= ROOMY);
  useEffect(() => {
    const fit = () => setTall(window.innerHeight >= ROOMY);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const showSettings = tall || settingsOpen;
  const [showRecent, setShowRecent] = useState(false);
  const [runSeconds, setRunSeconds] = useState(0);
  const set = <K extends keyof TyperOptions>(k: K, v: TyperOptions[K]) => void nexus().setSetting("typer", withOption(nexus().settings.typer, k, v));

  useEffect(() => initTyperStatus(), []);

  // The start/stop key works while this face is on screen, as it does on the Auto Typer screen.
  useEffect(() => {
    if (!visible) return;
    void typerShortcut(true);
    return () => void typerShortcut(false);
  }, [visible, shortcut]);

  // How long the text takes at these settings: a guide only, as every run differs.
  const [estimate, setEstimate] = useState<{ seconds: number; chars: number; code: boolean } | null>(null);
  useEffect(() => {
    if (!text.trim() || text.length > 30_000) return setEstimate(null);
    const t = setTimeout(() => {
      const plan = buildPlan(text, options);
      setEstimate({ seconds: plan.duration, chars: plan.chars, code: plan.codeSafe });
    }, 300);
    return () => clearTimeout(t);
  }, [text, options]);

  const begin = async (given?: string) => {
    const source = given ?? text;
    if (source.trim() && source.length <= 30_000) setRunSeconds(given == null && estimate ? estimate.seconds : buildPlan(source, options).duration);
    flush();
    await start(given);
  };

  const paste = async () => {
    try {
      const clip = await readClipboard();
      if (!clip.trim()) return nexus().toast({ kind: "info", title: "The clipboard has no text", ttl: 3000 });
      setText(clip);
    } catch {
      nexus().toast({ kind: "warning", title: "Could not read the clipboard", body: "Click into the text box and press Ctrl+V.", ttl: 4500 });
    }
  };
  const typeClipboard = async () => {
    try {
      const clip = await readClipboard();
      if (!clip.trim()) return nexus().toast({ kind: "info", title: "The clipboard has no text", body: "Copy something first, then press this again.", ttl: 3500 });
      await begin(clip);
    } catch {
      nexus().toast({ kind: "warning", title: "Could not read the clipboard", body: "Paste it into the text box and press Start.", ttl: 4500 });
    }
  };

  // ---- status line
  const keys = shortcut ? `${accel(shortcut)} or Esc` : "Esc";
  let headline: string;
  let detail: string;
  let tone = "text-fg";
  switch (status.state) {
    case "countdown":
      headline = `Starting in ${status.secondsLeft ?? 0}…`;
      detail = "Click into the text box to type in.";
      tone = "text-warning";
      break;
    case "waiting":
      headline = "Waiting for you";
      detail = "Click into the box to type in. NEXUS never types into itself.";
      tone = "text-warning";
      break;
    case "typing":
      headline = `Typing · ${Math.round(status.progress * 100)}%`;
      detail = `${runSeconds ? `About ${shortClock(secondsLeft(runSeconds, status.progress))} left. ` : ""}${keys} stops.`;
      tone = "text-accent";
      break;
    case "paused":
      headline = "Paused";
      detail = "Go back to the window you were typing in and it carries on.";
      tone = "text-warning";
      break;
    case "done":
      headline = "Done ✓";
      detail = "Everything was typed.";
      tone = "text-success";
      break;
    case "stopped":
      headline = "Stopped";
      detail = status.progress > 0 ? `Stopped at ${Math.round(status.progress * 100)}%.` : "Cancelled before typing began.";
      break;
    case "error":
      headline = "Couldn't start";
      detail = status.message ?? "";
      tone = "text-danger";
      break;
    default:
      headline = text.trim() ? "Ready to type" : "Add some text";
      detail = text.trim()
        ? `${estimate ? `${estimate.chars.toLocaleString()} characters · about ${shortClock(estimate.seconds)}${estimate.code ? " · code mode" : ""}. ` : ""}${shortcut ? `${accel(shortcut)} starts from any app.` : ""}`
        : native
          ? "Type, paste, or use the clipboard below."
          : "Typing runs in the NEXUS desktop app for Windows.";
  }

  const ringProgress = status.state === "done" ? 1 : status.state === "typing" || status.state === "paused" || status.state === "stopped" ? status.progress : 0;
  const ke = clockFor(KENYA_ZONE, now, hour12);
  const tx = clockFor(texasZone, now, hour12);
  const recentShown = useMemo(() => recent.filter((r) => r.text !== text), [recent, text]);

  return (
    <>
      {header}
      {/* a thin line across the top shows the run's progress from any distance */}
      <div className="h-[2px] mx-3 rounded-full bg-hover overflow-hidden shrink-0" aria-hidden>
        <div className={cx("h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-[width] duration-300", status.state === "countdown" && "ot-live")} style={{ width: `${Math.round((status.state === "countdown" || status.state === "waiting" ? 1 : ringProgress) * 100)}%`, opacity: busy || status.state === "done" ? 1 : 0 }} />
      </div>

      <div className="no-drag flex-1 min-h-0 flex flex-col gap-2 px-3 pt-2 pb-2.5 overflow-hidden">
        {top}
        {/* start ring and status */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void (busy ? stop() : begin())}
            disabled={!busy && !text.trim()}
            aria-label={busy ? "Stop typing" : "Start typing"}
            title={busy ? `Stop (${keys})` : "Start: then click into the text box to type in"}
            className={cx("ot-start relative h-[64px] w-[64px] shrink-0 rounded-full disabled:opacity-50 disabled:cursor-not-allowed", !tall && "[zoom:0.58]")}
          >
            <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden>
              <defs>
                <linearGradient id="ot-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#a78bfa" />
                </linearGradient>
              </defs>
              <circle cx="32" cy="32" r="27" fill="none" strokeWidth="4" className="ot-ring-track" />
              <circle cx="32" cy="32" r="27" fill="none" strokeWidth="4" strokeLinecap="round" className="ot-ring-arc" strokeDasharray={RING} strokeDashoffset={ringOffset(ringProgress, RING)} />
            </svg>
            <span className={cx("absolute inset-[9px] rounded-full flex items-center justify-center text-white shadow-lg", busy ? "bg-danger/90" : "bg-gradient-to-br from-cyan-500 to-violet-500")}>
              {status.state === "countdown" ? (
                <span className="font-mono tabular text-[20px] font-bold ot-live">{status.secondsLeft ?? 0}</span>
              ) : busy ? (
                <Square size={16} fill="currentColor" />
              ) : (
                <Play size={20} fill="currentColor" className="ml-0.5" />
              )}
            </span>
          </button>
          <div className="min-w-0 flex-1" role="status" aria-live="polite">
            <p className={cx("text-[14px] font-semibold flex items-center gap-1.5 leading-tight", tone)}>
              {status.locked && <Lock size={12} className="text-accent shrink-0" aria-label="Locked onto the text box" />}
              <span className="truncate">{headline}</span>
            </p>
            <p className="text-[10.5px] text-muted leading-snug line-clamp-2">{detail}</p>
          </div>
        </div>

        {/* the text: the same box as the Auto Typer screen */}
        <div className={cx("relative flex-1 min-h-0 flex flex-col gap-1", !tall && settingsOpen && "hidden")}>
          <TyperEditor compact handle={editor} value={text} onChange={setText} literal={literal} disabled={busy} onBlur={flush} />
          <div className="flex items-center gap-1">
            <button type="button" className="ot-chip inline-flex items-center gap-1" disabled={busy} onClick={() => void paste()} title="Put the clipboard's text in the box (replaces what is there)">
              <ClipboardPaste size={11} /> Paste
            </button>
            <button type="button" className="ot-chip inline-flex items-center gap-1" disabled={busy} onClick={() => void typeClipboard()} title="Type whatever is on the clipboard now, without changing the box">
              <ClipboardType size={11} /> Type clipboard
            </button>
            <button type="button" className="ot-chip inline-flex items-center gap-1" aria-pressed={showRecent} disabled={!recentShown.length} onClick={() => setShowRecent((v) => !v)} title="Texts you typed recently">
              <History size={11} /> Recent{recentShown.length ? ` ${recentShown.length}` : ""}
            </button>
            <button type="button" className="ot-chip ml-auto inline-flex items-center" disabled={busy || !text} onMouseDown={(e) => e.preventDefault()} onClick={() => editor.current?.bullets()} title="Put a bullet before each selected line; press again to remove them (Ctrl+Shift+8)" aria-label="Bullets">
              <List size={11} />
            </button>
            <button type="button" className="ot-chip inline-flex items-center" disabled={busy || !text} onClick={() => setText("")} title="Clear the box" aria-label="Clear the box">
              <Eraser size={11} />
            </button>
          </div>
          {showRecent && recentShown.length > 0 && (
            <div className="absolute left-0 right-0 bottom-[27px] z-10 rounded-lg border border-line-strong bg-[rgb(var(--overlay-bg))] shadow-xl p-1 flex flex-col gap-0.5 max-h-[150px] overflow-y-auto scroll-y" aria-label="Recent texts">
              <p className="px-1.5 pt-0.5 pb-1 text-[9px] uppercase tracking-wider text-muted">Recent · click to put in the box</p>
              {recentShown.map((r) => (
                <div key={r.at + r.text.length} className="group flex items-center gap-1.5 rounded-md px-1.5 py-[3px] text-[11px] hover:bg-[color-mix(in_oklab,var(--accent)_10%,transparent)]">
                  <button type="button" disabled={busy} className="flex-1 min-w-0 text-left truncate text-fg-2 hover:text-fg disabled:opacity-50" title="Put this text in the box" onClick={() => { setText(r.text); setShowRecent(false); }}>
                    {previewOf(r.text) || "(formatting only)"}
                  </button>
                  <button type="button" disabled={busy} className="shrink-0 text-[10px] text-accent opacity-0 group-hover:opacity-100 disabled:opacity-30" title="Type this text now" onClick={() => void begin(r.text)}>
                    type
                  </button>
                  <button type="button" className="shrink-0 text-muted hover:text-danger opacity-0 group-hover:opacity-100" aria-label="Remove from recent" onClick={() => forgetRecent(r.text)}>
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* quick settings: the same settings as the Auto Typer screen */}
        <div className={cx("flex flex-col gap-1.5 rounded-xl bg-hover/60 border border-line px-2 py-1.5", !showSettings && "hidden", !tall && "flex-1 min-h-0 overflow-y-auto scroll-y")}>
          <div className="flex items-center gap-1.5">
            <span className="w-[62px] shrink-0 text-[9px] uppercase tracking-wider text-muted">Speed</span>
            <input
              type="range"
              min={WPM_MIN}
              max={WPM_MAX}
              step={5}
              value={clampWpm(options.wpm)}
              disabled={busy}
              onChange={(e) => set("wpm", clampWpm(Number(e.target.value)))}
              aria-label="Typing speed in words a minute"
              className="flex-1 min-w-0 accent-sky-500 h-1"
            />
            <span className="w-[66px] shrink-0 text-right text-[10.5px] tabular text-fg-2" title="Words a minute">
              <b className="text-fg">{clampWpm(options.wpm)}</b> wpm
            </span>
          </div>
          <Chips label="" presets={SPEED_PRESETS} value={options.wpm} disabled={busy} onPick={(v) => set("wpm", v)} />
          <Chips label="Typos" presets={MISTAKE_PRESETS} value={options.mistakes} disabled={busy} onPick={(v) => set("mistakes", v)} />
          <Chips label="Countdown" presets={COUNTDOWN_PRESETS} value={options.countdown} disabled={busy} onPick={(v) => set("countdown", v)} />
          <Chips
            label="Format"
            presets={[
              { label: "Bold/italic", value: "apply", title: "Applies bold and italic with Ctrl+B / Ctrl+I (Word, Google Docs)" },
              { label: "Plain", value: "strip", title: "Drops formatting and types plain text (any text box)" },
              { label: "Exact", value: "literal", title: "Types exactly what is in the box, symbols included" },
            ] as Preset<TyperOptions["format"]>[]}
            value={options.format}
            disabled={busy}
            onPick={(v) => set("format", v)}
          />
          <Chips
            label="Code"
            presets={[
              { label: "Auto", value: "auto", title: "Code editor mode when the text looks like code: undoes the auto-indent and auto-closed brackets of sites like VS Code, LeetCode or CodePen, so the code comes out as written" },
              { label: "On", value: "on", title: "Always undo the editor's auto-indent and auto-closed brackets. Start in an empty editor or at the end of a line." },
              { label: "Off", value: "off", title: "Type every key as it is, for editors that indent nothing by themselves" },
            ] as Preset<TyperOptions["code"]>[]}
            value={options.code}
            disabled={busy}
            onPick={(v) => set("code", v)}
          />
          <div className="flex items-center gap-1 flex-wrap">
            <span className="w-[62px] shrink-0 text-[9px] uppercase tracking-wider text-muted">Options</span>
            <button type="button" className="ot-chip inline-flex items-center gap-1" aria-pressed={options.lock} disabled={busy} onClick={() => set("lock", !options.lock)} title="Lock onto the text box: clicks on other apps are ignored while typing, and it pauses if the window changes. Clicks on NEXUS still work.">
              <Lock size={10} /> Lock
            </button>
            <button type="button" className="ot-chip inline-flex items-center gap-1" aria-pressed={options.newline === "shift"} disabled={busy} onClick={() => set("newline", options.newline === "shift" ? "enter" : "shift")} title="Chat mode: line breaks are typed as Shift+Enter, so Claude, ChatGPT, WhatsApp, Teams or Slack start a new line instead of sending. Leave off for Word and Google Docs.">
              <MessageSquareText size={10} /> Chat lines
            </button>
            <button type="button" className="ot-chip inline-flex items-center gap-1" aria-pressed={options.enterAfter} disabled={busy} onClick={() => set("enterAfter", !options.enterAfter)} title="Press Enter once at the end (after each repeat): sends the message in a chat">
              <CornerDownLeft size={10} /> Send
            </button>
            <span className="inline-flex items-center rounded-full bg-[var(--surface-hover)] h-[22px]" title={`Type it this many times (1–${MAX_REPEAT})`}>
              <button type="button" className="h-full px-1.5 text-muted hover:text-fg disabled:opacity-30" aria-label="Fewer repeats" disabled={busy || options.repeat <= 1} onClick={() => set("repeat", Math.max(1, options.repeat - 1))}><Minus size={10} /></button>
              <span className="text-[10.5px] tabular text-fg-2 min-w-[22px] text-center">×{options.repeat}</span>
              <button type="button" className="h-full px-1.5 text-muted hover:text-fg disabled:opacity-30" aria-label="More repeats" disabled={busy || options.repeat >= MAX_REPEAT} onClick={() => set("repeat", Math.min(MAX_REPEAT, options.repeat + 1))}><Plus size={10} /></button>
            </span>
          </div>
        </div>

        {/* footer: the overlay is still the overlay */}
        <div className="flex items-center gap-2 text-[10px] text-muted min-w-0">
          <span className="tabular shrink-0"><b className="text-[#22d3ee] font-semibold">KE</b> {ke.time}{ke.meridiem ? ` ${ke.meridiem}` : ""}</span>
          <span className="tabular shrink-0"><b className="text-[#a78bfa] font-semibold">TX</b> {tx.time}{tx.meridiem ? ` ${tx.meridiem}` : ""}</span>
          {!tall && (
            <button type="button" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)} className="ot-chip inline-flex items-center gap-1" title="Speed, typos, countdown, format and more">
              <SlidersHorizontal size={10} /> {settingsOpen ? "Back to text" : "Settings"}
            </button>
          )}
          <button type="button" onClick={() => void openFullTyper()} className="ml-auto inline-flex items-center gap-1 text-accent hover:underline truncate" title="Open the full Auto Typer screen: dictation, reading from the screen, rhythm and more">
            <Maximize2 size={10} /> Full Auto Typer
          </button>
        </div>
      </div>
    </>
  );
}
