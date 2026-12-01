import { useEffect, useState, type ReactNode } from "react";
import { Database, Download, RotateCcw, Upload } from "lucide-react";
import { sfx } from "../audio/sfx";
import { game, useGame } from "../store";
import type { TqSettings } from "../types";
import { Btn, Choice, Panel, SectionTitle, Switch } from "../ui/kit";

/** How the game behaves, sounds and looks, how it fits around work in NEXUS, and the saved progress itself. */

function Row({ label, text, children }: { label: string; text?: ReactNode; children: ReactNode }) {
  return (
    <div className="py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-sm">{label}</span>
        {children}
      </div>
      {text && <p className="text-xs tq-dim mt-1.5">{text}</p>}
    </div>
  );
}

function Slider({ value, min, max, step, onChange, format }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <span className="inline-flex items-center gap-3">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-40" />
      <span className="tq-num text-[12.5px] w-10 text-right">{format ? format(value) : value}</span>
    </span>
  );
}

const ERROR_TEXT: Record<TqSettings["errorMode"], string> = {
  stop: "A wrong key does not move on: press the right one. Best for learning accuracy.",
  fix: "A wrong character goes in and must be corrected with Backspace before the round can end.",
  flow: "A wrong character stays and you carry on. Nothing can be corrected. Closest to a typing exam.",
};
const GUIDE_TEXT: Record<TqSettings["guide"], string> = {
  adaptive: "The keyboard fades as you learn: all fingers shown at first, then only the next key, then only after a mistake, then gone.",
  always: "The keyboard with finger colours is always there.",
  errors: "The keyboard appears for a moment after a mistake.",
  off: "No keyboard on screen.",
};

export function Settings() {
  const s = useGame((x) => x.state.settings);
  const native = useGame((x) => x.native);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const g = game();
  const set = (patch: Partial<TqSettings>) => void g.setSettings(patch);
  const suggest = (patch: Partial<TqSettings["suggest"]>) => set({ suggest: { ...s.suggest, ...patch } });

  useEffect(() => {
    if (!confirmReset) return;
    const t = setTimeout(() => setConfirmReset(false), 6000);
    return () => clearTimeout(t);
  }, [confirmReset]);

  const run = async (what: "export" | "import" | "reset") => {
    const backend = g.backend();
    if (!backend || busy) return;
    setBusy(true);
    try {
      await g.settle();
      if (what === "export") {
        const where = await backend.exportProgress();
        if (where) g.notify({ kind: "good", title: "Progress exported", text: where });
      } else {
        const kept = what === "import" ? await backend.importProgress() : await backend.reset();
        if (what === "reset" || kept != null) {
          await g.reload();
          g.notify({ kind: "good", title: what === "import" ? "Progress restored" : "Progress reset", text: kept ? `A copy of what was there before is kept: ${kept}` : undefined });
        }
      }
    } catch (e) {
      g.notify({ kind: "bad", title: what === "export" ? "The export failed" : what === "import" ? "That file could not be restored" : "The reset failed", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
      setConfirmReset(false);
    }
  };

  return (
    <div className="tq-page tq-enter">
      <div className="grid grid-cols-12 gap-4 items-start">
        <div className="col-span-12 lg:col-span-6 space-y-4">
          <Panel className="p-5">
            <SectionTitle icon="Type" title="Typing" />
            <Row label="When a wrong key is pressed" text={ERROR_TEXT[s.errorMode]}>
              <Choice size="sm" value={s.errorMode} onChange={(v) => set({ errorMode: v })} options={[{ value: "stop", label: "Stop" }, { value: "fix", label: "Correct" }, { value: "flow", label: "Keep going" }]} />
            </Row>
            {s.errorMode === "fix" && (
              <Row label="Backspace may go back" text="Mistakes that were corrected still count in the accuracy: it measures every key pressed.">
                <Choice size="sm" value={s.backspace} onChange={(v) => set({ backspace: v })} options={[{ value: "word", label: "Within the word" }, { value: "any", label: "Anywhere" }, { value: "off", label: "Not at all" }]} />
              </Row>
            )}
            <Row label="Indentation in code" text={s.indent === "auto" ? "Filled in for you, as an editor would." : "Typed with one Tab for each level."}>
              <Choice size="sm" value={s.indent} onChange={(v) => set({ indent: v })} options={[{ value: "auto", label: "Automatic" }, { value: "tab", label: "Tab key" }]} />
            </Row>
            <p className="text-xs tq-dim mt-2">Some missions set their own rule (the first lessons always stop at a mistake). Pasting into a round is never possible, and the game reads the keyboard only while its own window is in front.</p>
          </Panel>

          <Panel className="p-5">
            <SectionTitle icon="Keyboard" title="On-screen keyboard" />
            <Row label="Show it" text={GUIDE_TEXT[s.guide]}>
              <Choice size="sm" value={s.guide} onChange={(v) => set({ guide: v })} options={[{ value: "adaptive", label: "Fading" }, { value: "always", label: "Always" }, { value: "errors", label: "After mistakes" }, { value: "off", label: "Never" }]} />
            </Row>
            <Switch checked={s.fingerHints} onChange={(v) => set({ fingerHints: v })} label="Show the hands" text="Lights the finger that types the next key, and names it." />
          </Panel>

          <Panel className="p-5">
            <SectionTitle icon="Activity" title="Sound" />
            <Switch checked={s.sfxOn} onChange={(v) => set({ sfxOn: v })} label="Sound effects" />
            <Row label="Effects volume">
              <Slider value={s.sfx} min={0} max={1} step={0.05} onChange={(v) => { set({ sfx: v }); }} format={(v) => `${Math.round(v * 100)}%`} />
            </Row>
            <Row label="Key sound">
              <Choice size="sm" value={s.keySound} onChange={(v) => { set({ keySound: v }); setTimeout(() => sfx.key(), 60); }} options={[{ value: "soft", label: "Soft" }, { value: "click", label: "Click" }, { value: "off", label: "Silent" }]} />
            </Row>
            <Switch checked={s.musicOn} onChange={(v) => set({ musicOn: v })} label="Music" text="Quiet music made on this PC, different for every kind of game." />
            <Row label="Music volume">
              <Slider value={s.music} min={0} max={1} step={0.05} onChange={(v) => set({ music: v })} format={(v) => `${Math.round(v * 100)}%`} />
            </Row>
          </Panel>

          <Panel className="p-5">
            <SectionTitle icon="Sparkles" title="Look" />
            <Row label="Animations" text="Reduced keeps the feedback and drops the decoration. Off draws nothing that moves by itself.">
              <Choice size="sm" value={s.animations} onChange={(v) => set({ animations: v })} options={[{ value: "full", label: "Full" }, { value: "reduced", label: "Reduced" }, { value: "off", label: "Off" }]} />
            </Row>
            <Row label="Visual intensity" text="Glow, particles and screen shake.">
              <Slider value={s.intensity} min={0} max={1} step={0.05} onChange={(v) => set({ intensity: v })} format={(v) => `${Math.round(v * 100)}%`} />
            </Row>
            <Row label="Frame rate of the games" text="30 uses less of the processor and the battery.">
              <Choice size="sm" value={s.fps} onChange={(v) => set({ fps: v })} options={[{ value: 60, label: "60" }, { value: 30, label: "30" }]} />
            </Row>
            <Row label="Text size">
              <Slider value={s.textScale} min={0.8} max={1.4} step={0.05} onChange={(v) => set({ textScale: v })} format={(v) => `${Math.round(v * 100)}%`} />
            </Row>
            <Row label="Cursor">
              <Choice size="sm" value={s.caret} onChange={(v) => set({ caret: v })} options={[{ value: "line", label: "Line" }, { value: "block", label: "Block" }, { value: "underline", label: "Underline" }]} />
            </Row>
            <Btn size="sm" variant="ghost" onClick={() => g.go({ name: "rewards", tab: "shop" })}>Colour themes are in Rewards</Btn>
          </Panel>
        </div>

        <div className="col-span-12 lg:col-span-6 space-y-4">
          <Panel className="p-5">
            <SectionTitle icon="Gamepad2" title="Window" />
            <Row label="Size" text="Compact is a small window with just the game. Floating is the same, kept above other windows.">
              <Choice size="sm" value={s.windowMode === "fullscreen" ? "window" : s.windowMode} onChange={(v) => void g.setWindowMode(v)} options={[{ value: "window", label: "Full" }, { value: "compact", label: "Compact" }, { value: "floating", label: "Floating" }]} />
            </Row>
            <Switch checked={s.pinned} onChange={(v) => void g.setWindowMode(s.windowMode, v)} label="Always on top" />
            <Row label="The shortcut, while the game is in front" text="The shortcut itself (Ctrl+Shift+Q unless you changed it) is set in NEXUS under Settings, Shortcuts. It opens the game, and puts it away again.">
              <Choice size="sm" value={s.shortcutAction} onChange={(v) => set({ shortcutAction: v })} options={[{ value: "minimize", label: "Minimizes it" }, { value: "close", label: "Closes it" }]} />
            </Row>
          </Panel>

          <Panel className="p-5">
            <SectionTitle icon="CalendarDays" title="Working with NEXUS" sub="The game never opens itself and never takes the keyboard from your work" />
            <Switch checked={s.pauseWorkClock} onChange={(v) => set({ pauseWorkClock: v })} label="Time in TypeQuest counts as a break" text="While this window is in front, the NEXUS work clock is paused, so practice is never counted as work. It carries on the moment you go back to something else." />
            <Switch checked={s.history} onChange={(v) => set({ history: v })} label="Record rounds in the NEXUS activity log" text="Finished rounds and milestones are kept with the rest of your day\u2019s record." />
            <Switch checked={s.suggest.enabled} onChange={(v) => suggest({ enabled: v })} label="Suggest practice when there is free time" text="A quiet note inside NEXUS with a Play button. Nothing opens until you press it." />
            {s.suggest.enabled && (
              <div className="pl-3 ml-1" style={{ borderLeft: "2px solid var(--tq-line)" }}>
                <Row label="After being away for">
                  <Choice size="sm" value={s.suggest.idleMinutes} onChange={(v) => suggest({ idleMinutes: v })} options={[5, 10, 15, 30, 60].map((n) => ({ value: n, label: `${n} min` }))} />
                </Row>
                <Switch checked={s.suggest.onBreak} onChange={(v) => suggest({ onBreak: v })} label="When I start a break" />
                <Switch checked={s.suggest.afterTask} onChange={(v) => suggest({ afterTask: v })} label="When I finish a task early" />
                <Row label="At most">
                  <Choice size="sm" value={s.suggest.maxPerDay} onChange={(v) => suggest({ maxPerDay: v })} options={[1, 2, 3, 4, 6].map((n) => ({ value: n, label: `${n} a day` }))} />
                </Row>
                <Row label="No sooner than">
                  <Choice size="sm" value={s.suggest.cooldownMin} onChange={(v) => suggest({ cooldownMin: v })} options={[30, 60, 120, 240].map((n) => ({ value: n, label: n < 60 ? `${n} min` : `${n / 60} h` }))} />
                </Row>
                <Switch checked={s.suggest.notify} onChange={(v) => suggest({ notify: v })} label="Also as a Windows notification" text="For when NEXUS is not on screen. A notification never takes the focus." />
              </div>
            )}
          </Panel>

          <Panel className="p-5">
            <SectionTitle icon="Trophy" title="Your progress" sub={native ? "Kept in the NEXUS database on this PC" : "Kept in this browser (preview)"} />
            <p className="text-[13px] tq-dim flex items-start gap-2">
              <Database size={15} className="mt-0.5 shrink-0" />
              <span>Every round is saved the moment it ends. TypeQuest lives in the same database as the rest of NEXUS, so the automatic NEXUS backups include it, and a full NEXUS export carries it too.</span>
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              <Btn icon={<Download size={15} />} disabled={busy} onClick={() => void run("export")}>Export progress</Btn>
              <Btn icon={<Upload size={15} />} disabled={busy} onClick={() => void run("import")}>Restore from a file</Btn>
              <Btn variant="danger" icon={<RotateCcw size={15} />} disabled={busy} onClick={() => (confirmReset ? void run("reset") : setConfirmReset(true))}>
                {confirmReset ? "Press again to reset everything" : "Reset progress"}
              </Btn>
            </div>
            <p className="text-xs tq-dim mt-3">Restoring or resetting only touches the game. Your tasks, timers, notes and settings in NEXUS are never changed by it, and a safety copy of the database is written first.</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
