import { useCallback, useEffect, useRef, useState } from "react";
import { music } from "../audio/music";
import { sfx } from "../audio/sfx";
import { setPlaying, watchAutoTyper } from "../bridge";

/**
 * What every round has in common: reading the keyboard, the pause, stopping
 * when the window loses the focus, and telling NEXUS that a round is on.
 *
 * Keys are read from this window's own key events, and only while a round is
 * on screen. Nothing is listened to system-wide, so nothing typed in another
 * application can ever reach the game, and nothing typed here goes anywhere
 * else.
 */

export type Phase = "ready" | "playing" | "paused" | "done";

export interface RoundHooks {
  /** A key for the game: one character, or "Backspace", "Enter", "Tab". `now` is a steady clock in ms. */
  onKey(key: string, now: number): void;
  /** The first key was pressed: the clock starts. */
  onStart?(now: number): void;
  onPause?(now: number): void;
  onResume?(now: number): void;
  /** Keys that pause the round are still wanted by some modes while paused (none by default). */
  disabled?: boolean;
}

export interface RoundControl {
  phase: Phase;
  pause(): void;
  resume(): void;
  /** Mark the round as over: no more keys are taken. */
  end(): void;
  /** A steady clock, in ms. */
  now(): number;
  /** Wall-clock time of the first key (0 before it). */
  startedAt(): number;
  /** The Auto Typer was sending keys during the round, or keys arrived faster than hands can type. */
  tainted(): string | null;
  /** Caps Lock was on at the last key. */
  capsLock: boolean;
}

/** Gaps between keys shorter than this, many times in a row, are not typing. */
const INHUMAN_GAP_MS = 14;
const INHUMAN_RUN = 14;
const HEARTBEAT_MS = 10_000;

/** The round on screen, so the window can pause it before it is put away or closed. */
let activePause: (() => void) | null = null;

/** Pause the round that is being played, if there is one (it saves itself when it pauses). */
export function pauseActiveRound(): void {
  activePause?.();
}

export function useRound(hooks: RoundHooks): RoundControl {
  const [phase, setPhase] = useState<Phase>("ready");
  const [capsLock, setCapsLock] = useState(false);
  const phaseRef = useRef<Phase>("ready");
  const h = useRef(hooks);
  h.current = hooks;
  const started = useRef(0);
  const lastKey = useRef(0);
  const run = useRef(0);
  const taint = useRef<string | null>(null);
  const typerBusy = useRef(false);

  const set = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  const now = useCallback(() => performance.now(), []);

  const pause = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    h.current.onPause?.(performance.now());
    set("paused");
    setPlaying(false);
    music.duck(true);
  }, [set]);

  const resume = useCallback(() => {
    if (phaseRef.current !== "paused") return;
    h.current.onResume?.(performance.now());
    set("playing");
    setPlaying(true);
    music.duck(false);
  }, [set]);

  const end = useCallback(() => {
    if (phaseRef.current === "done") return;
    const was = phaseRef.current;
    set("done");
    if (was === "playing") setPlaying(false);
    music.duck(false);
  }, [set]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const p = phaseRef.current;
      if (p === "done" || h.current.disabled) return;
      // only keys pressed by a person in this window: nothing scripted, nothing mid-composition
      if (!e.isTrusted || e.isComposing || e.key === "Dead" || e.key === "Process" || e.key === "Unidentified") return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (p === "playing") pause();
        else if (p === "paused") resume();
        return;
      }
      // shortcuts belong to the system and the window, never to the text (this is also what keeps pasting out)
      if (e.ctrlKey || e.metaKey || (e.altKey && !e.getModifierState("AltGraph"))) return;
      const key = e.key;
      const typed = key.length === 1 || key === "Backspace" || key === "Enter" || key === "Tab";
      if (!typed) return;
      // the browser must not scroll, move the focus or go back a page
      e.preventDefault();
      if (p === "paused") {
        if (key === " " || key === "Enter") resume();
        return;
      }
      // a key held down types once
      if (e.repeat && key !== "Backspace") return;
      sfx.wake();
      const t = performance.now();
      if (key.length === 1) {
        setCapsLock((was) => {
          const on = e.getModifierState("CapsLock");
          return on === was ? was : on;
        });
        // faster than any hands: a macro or pasted keystrokes
        if (t - lastKey.current < INHUMAN_GAP_MS) {
          if (++run.current >= INHUMAN_RUN) taint.current = "Keys arrived faster than anyone can type, so this round is not counted.";
        } else run.current = 0;
        lastKey.current = t;
        if (typerBusy.current) taint.current = "The NEXUS Auto Typer was typing, so this round is not counted.";
      }
      if (p === "ready") {
        if (key === "Backspace") return;
        started.current = Date.now();
        set("playing");
        setPlaying(true);
        h.current.onStart?.(t);
      }
      h.current.onKey(key, t);
    };
    // text must never arrive by pasting or dropping
    const block = (e: Event) => e.preventDefault();
    const onBlur = () => pause();
    const onHide = () => {
      if (document.hidden) pause();
    };
    activePause = pause;
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("paste", block, true);
    window.addEventListener("drop", block, true);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      if (activePause === pause) activePause = null;
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("paste", block, true);
      window.removeEventListener("drop", block, true);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [pause, resume, set]);

  // NEXUS is told every few seconds that the round is still on; if the game ever stopped answering, NEXUS would notice
  useEffect(() => {
    if (phase !== "playing") return;
    const iv = setInterval(() => setPlaying(true), HEARTBEAT_MS);
    return () => clearInterval(iv);
  }, [phase]);

  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    void watchAutoTyper((busy) => {
      typerBusy.current = busy;
      if (busy && phaseRef.current === "playing") taint.current = "The NEXUS Auto Typer was typing, so this round is not counted.";
    }).then((u) => (gone ? u() : (off = u)));
    return () => {
      gone = true;
      off?.();
      // leaving the round, however it happens, is the end of play
      if (phaseRef.current === "playing") setPlaying(false);
      music.duck(false);
    };
  }, []);

  return { phase, pause, resume, end, now, startedAt: () => started.current, tainted: () => taint.current, capsLock };
}
