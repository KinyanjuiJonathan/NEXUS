import { useEffect } from "react";
import { nexus, useNexus } from "@/store";
import { WARN_MS, sleepBlocker, sleepStep } from "./autoSleep";
import { idleSeconds, keptAwake, native, notifyQuietly, sleepNow } from "./platform";
import { remindersForEvent, remindersForTask } from "./reminders";
import { isBusy, useTyper } from "./typer/controller";
import { useLive } from "./typer/liveController";

const EVERY_MS = 5000;

/** Watches for a computer nobody is using and, when the user has turned it on, lets it sleep after a notice. Main window only. */
export function useAutoSleep() {
  const on = useNexus((s) => s.ready && s.settings.sleepWhenAway.enabled);
  useEffect(() => {
    if (!on || !native) return;
    let warnedAt: number | null = null;
    let toast: string | null = null;
    // counts from when it was turned on, and again from every time the PC wakes up
    let since = Date.now();
    let last = Date.now();
    let busy = false;
    const clear = () => {
      if (toast) nexus().dismissToast(toast);
      toast = null;
      warnedAt = null;
    };
    const look = async () => {
      if (busy) return;
      busy = true;
      try {
        let now = Date.now();
        if (now - last > 60_000) since = now; // the PC was asleep: whoever woke it gets the whole time again
        last = now;
        const s = nexus();
        const rule = s.settings.sleepWhenAway;
        const awaySince = Math.max(since, now - (await idleSeconds()) * 1000);
        const near = now - awaySince >= rule.minutes * 60_000 - WARN_MS;
        const typer = useTyper.getState();
        const why = near
          ? sleepBlocker({
              typing: isBusy(typer.status) || typer.starting || useLive.getState().running,
              timers: s.timers,
              events: s.events,
              reminders: [...s.tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== "done").flatMap((t) => remindersForTask(t, now, s.settings.hour12)), ...s.events.filter((e) => !e.deletedAt).flatMap((e) => remindersForEvent(e, now, s.settings.hour12, 1))],
              keptAwake: await keptAwake(),
              now,
            })
          : null;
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
          await sleepNow().catch((e) => s.toast({ kind: "warning", title: "The computer could not go to sleep", body: `${e instanceof Error ? e.message : String(e)} NEXUS tries again after the next ${rule.minutes} minutes without activity.`, ttl: 0, keep: true }));
          now = Date.now();
          since = now;
          last = now;
        }
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(() => void look().catch(() => {}), EVERY_MS);
    return () => {
      clearInterval(timer);
      clear();
    };
  }, [on]);
}
