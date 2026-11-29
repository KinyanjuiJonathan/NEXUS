import { DoorOpen, Flag, Music, Play, RotateCcw, Save, Volume2, VolumeX } from "lucide-react";
import { useGame } from "../store";
import { Btn, Panel } from "./kit";

/**
 * Shown while a round is paused: by Esc, by the pause button, or because the
 * window lost the focus. Nothing is typed into the round while it is up.
 */

interface Props {
  title: string;
  /** Why it is paused, when it was not the player's doing. */
  reason?: string;
  onResume(): void;
  onRestart?(): void;
  /** Keep the round to carry on later, and leave. */
  onLeave?(): void;
  /** Leave without keeping anything. */
  onQuit?(): void;
  /** End the round here and see the result. */
  onEnd?(): void;
  endLabel?: string;
  endText?: string;
}

export function PauseMenu({ title, reason, onResume, onRestart, onLeave, onQuit, onEnd, endLabel = "End round", endText }: Props) {
  const settings = useGame((s) => s.state.settings);
  const setSettings = useGame((s) => s.setSettings);
  return (
    <div className="tq-overlay" role="dialog" aria-label="Paused">
      <Panel className="w-[min(420px,92vw)] p-6 tq-rise">
        <p className="tq-label">Paused</p>
        <h2 className="tq-display text-[22px] font-semibold mt-1 truncate">{title}</h2>
        <p className="text-sm tq-dim mt-1">{reason ?? "The clock is stopped. Nothing is counted while you are away."}</p>

        <div className="flex flex-col gap-2 mt-5">
          <Btn variant="primary" size="lg" icon={<Play size={18} />} onClick={onResume}>
            Resume
            <span className="tq-kbd ml-2" style={{ color: "#04121a", borderColor: "rgba(4,18,26,0.35)", background: "rgba(255,255,255,0.25)" }}>Space</span>
          </Btn>
          {onRestart && (
            <Btn icon={<RotateCcw size={16} />} onClick={onRestart}>
              Start again
            </Btn>
          )}
          {onLeave && (
            <Btn icon={<Save size={16} />} onClick={onLeave} title="The round is kept exactly as it is. Carry on from the dashboard whenever you like.">
              Save and leave
            </Btn>
          )}
          {onEnd && (
            <Btn icon={<Flag size={16} />} onClick={onEnd} title={endText}>
              {endLabel}
            </Btn>
          )}
          {onQuit && (
            <Btn variant="ghost" icon={<DoorOpen size={16} />} onClick={onQuit} title="Leave without recording this round.">
              Leave round
            </Btn>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 mt-5 pt-4" style={{ borderTop: "1px solid var(--tq-line)" }}>
          <button type="button" className={`tq-icon-btn ${settings.sfxOn ? "on" : ""}`} title={settings.sfxOn ? "Sound effects are on" : "Sound effects are off"} aria-pressed={settings.sfxOn} onClick={() => void setSettings({ sfxOn: !settings.sfxOn })}>
            {settings.sfxOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button type="button" className={`tq-icon-btn ${settings.musicOn ? "on" : ""}`} title={settings.musicOn ? "Music is on" : "Music is off"} aria-pressed={settings.musicOn} onClick={() => void setSettings({ musicOn: !settings.musicOn })}>
            <Music size={16} />
          </button>
          <span className="text-xs tq-dim ml-2">
            <span className="tq-kbd">Esc</span> pauses and resumes
          </span>
        </div>
      </Panel>
    </div>
  );
}
