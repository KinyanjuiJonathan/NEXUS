import { useEffect } from "react";
import { create } from "zustand";
import { nexus, useNexus } from "@/store";
import { AHEAD_MS, WARN_MS, deadlineTasks, holdsAwake, sleepBlocker, sleepStep, type SleepNote } from "./autoSleep";
import { listenTo, native, notifyQuietly, sleepNow, type IdleNews } from "./platform";
import { remindersForEvent, remindersForTask } from "./reminders";
import { expandEvents } from "./schedule";
import { isBusy, useTyper } from "./typer/controller";
import { useLive } from "./typer/liveController";

const NOTE_KEY = "nexus.sleep.last";
function stored(): SleepNote | null {
  try {
    return JSON.parse(localStorage.getItem(NOTE_KEY) ?? "null") as SleepNote | null;
  } catch {
    return null;
  }
}
/** Why the PC slept, or did not, the last time nobody was there. */
export const useSleepNote = create<{ note: SleepNote | null }>(() => ({ note: stored() }));
function setNote(note: SleepNote) {
  useSleepNote.setState({ note });
  try {
    localStorage.setItem(NOTE_KEY, JSON.stringify(note));
  } catch {
    /* only a hint */
  }
}

/**
 * Watches for a computer nobody is using and, when the user has turned it on, lets it sleep after a notice. Main window only.
 * It is driven by the background monitor, not by a timer here: in the tray this window's own timers nearly stand still.
 */
export function useAutoSleep() {
  const on = useNexus((s) => s.ready && s.settings.sleepWhenAway.enabled);
  useEffect(() => {
    if (!on || !native) return;
    let warnedAt: number | null = null;
    let toast: string | null = null;
    // counts from when it was turned on, and again after every sleep
    let since = Date.now();
    let busy = false;
    let blockedBy: string | null = null;
    const clear = () => {
      if (toast) nexus().dismissToast(toast);
      toast = null;
      warnedAt = null;
    };
    const look = async (news: IdleNews) => {
      if (busy || news.asleep) return;
      busy = true;
      try {
        const now = Date.now();
        const s = nexus();
        const rule = s.settings.sleepWhenAway;
        const awaySince = Math.max(since, news.wokeAt, now - news.idleMs);
        const near = now - awaySince >= rule.minutes * 60_000 - WARN_MS;
        const typer = useTyper.getState();
        const appointments = s.events.filter(holdsAwake);
        const why = near
          ? sleepBlocker({
              typing: isBusy(typer.status) || typer.starting || useLive.getState().running,
              timers: s.timers,
              appointments: expandEvents(appointments, now, now + AHEAD_MS),
              reminders: [...deadlineTasks(s.tasks, s.events, now).flatMap((t) => remindersForTask(t, now, s.settings.hour12)), ...appointments.flatMap((e) => remindersForEvent(e, now, s.settings.hour12, 1))],
              keptAwake: news.keptAwake && !rule.always,
              now,
            })
          : null;
        if (why && why !== blockedBy) setNote({ at: now, what: "awake", why });
        blockedBy = why;
        const step = sleepStep({ rule, awaySince, warnedAt, blocked: !!why, now });
        if (step === "cancel") clear();
        if (step === "warn") {
          warnedAt = now;
          const body = "Move the mouse or press a key to stay awake.";
          toast = s.toast({ kind: "info", title: "The computer goes to sleep in 1 minute", body, action: { label: "Stay awake", run: () => { since = Date.now(); clear(); } }, keep: true, ttl: 0 });
          void notifyQuietly("The computer goes to sleep in 1 minute", body);
        }
        if (step === "sleep") {
          clear();
          const before = useSleepNote.getState().note;
          setNote({ at: now, what: "slept" }); // written first: the call returns only after waking up
          try {
            if (!(await sleepNow(WARN_MS)) && before) setNote(before);
          } catch (e) {
            const why = e instanceof Error ? e.message : String(e);
            setNote({ at: now, what: "failed", why });
            s.toast({ kind: "warning", title: "The computer could not go to sleep", body: `${why} NEXUS tries again after the next ${rule.minutes} minutes without activity.`, ttl: 0, keep: true });
          }
          since = Date.now();
        }
      } finally {
        busy = false;
      }
    };
    let alive = true;
    let off = () => {};
    void listenTo<IdleNews>("nexus://idle", (news) => void look(news).catch(() => {})).then((un) => (alive ? (off = un) : un()));
    return () => {
      alive = false;
      off();
      clear();
    };
  }, [on]);
}
