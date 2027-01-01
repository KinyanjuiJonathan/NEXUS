import { lazy, Suspense, useEffect } from "react";
import { useUpdates } from "@/components/Updates";
import { checkManagerPc, useManagerPc } from "@/lib/managerPc";
import { shareTabs } from "@/lib/screens";
import { useAutoSleep } from "@/lib/useAutoSleep";
import { useReleaseReminder } from "@/components/ReleaseControl";
import { useArchiveStale, useUsage } from "@/components/Usage";
import { AmbientLayer, pageMotion, useAmbient } from "@/components/Ambient";
import { formatTime } from "@/lib/time";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useNexus, nexus, getBackend, getStore } from "@/store";
import { followTypeQuest, offerPractice, useTypeQuest } from "@/typequest/nexus";
import { useUI, type View } from "@/store/ui";
import { Sidebar, TitleBar, NAV } from "@/components/Shell";
import { PreviewBar } from "@/components/ReleaseTesting";
import { Toasts } from "@/components/Toasts";
import { ConfirmHost } from "@/components/Confirm";
import { TaskEditor } from "@/components/TaskEditor";
import { EventEditor } from "@/components/EventEditor";
import { CommandPalette } from "@/components/CommandBar";
import { SmartReschedule } from "@/components/SmartReschedule";
import { AutoPlanDialog } from "@/components/AutoPlanDialog";
import { RescheduleAllDialog } from "@/components/RescheduleAll";
import { TaskImportDialog } from "@/components/TaskImport";
import { PostponeDialog } from "@/components/Postpone";
import { WorkPlanDialog } from "@/components/WorkPlan";
import { TimeHoursDialog } from "@/components/TimeHours";
import { RoutineDialog } from "@/components/Routine";
import { SleepCheckDialog } from "@/components/SleepCheck";
import { RecoveryScreen } from "@/components/Recovery";
import { routineNow } from "@/lib/routine";
import { activeSession, openPause } from "@/lib/work";
import { dayKey, isoWeekday } from "@/lib/workPlan";
import { AiSchedulerPanel } from "@/components/AiScheduler";
import { useTheme } from "@/lib/useTheme";
import { usePerfKeepAlive } from "@/lib/perf";
import { isFullScreen, native, setFullScreen } from "@/lib/platform";
import { onTick } from "@/lib/ticker";
import { activityConfigure, activityState, idleSeconds, listenTo, notifyQuietly, playChime, signalReady, typerAloneAsked } from "@/lib/platform";
import { initTyper } from "@/lib/typer/controller";
import type { ActivityEvent, ReminderItem } from "@/data/types";
import Dashboard from "@/views/Dashboard";

const Tasks = lazy(() => import("@/views/Tasks"));
const Calendar = lazy(() => import("@/views/Calendar"));
const Focus = lazy(() => import("@/views/Focus"));
const Clocks = lazy(() => import("@/views/Clocks"));
const SettingsView = lazy(() => import("@/views/Settings"));
const Insights = lazy(() => import("@/views/Insights"));
const Typer = lazy(() => import("@/views/Typer"));
const Accounts = lazy(() => import("@/views/Accounts"));
const Screens = lazy(() => import("@/views/Screens"));

const VIEWS: Record<View, React.ComponentType> = {
  dashboard: Dashboard,
  tasks: Tasks,
  calendar: Calendar,
  focus: Focus,
  clocks: Clocks,
  insights: Insights,
  typer: Typer,
  screens: Screens,
  accounts: Accounts,
  settings: SettingsView,
};

function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

function anyModalOpen() {
  const u = useUI.getState();
  return u.taskEditor.open || u.eventEditor.open || u.command.open || !!u.reschedule || u.autoPlan || !!document.querySelector("[role=dialog]");
}

/** When NEXUS last switched full screen on or off itself. */
let fullScreenChangedAt = 0;

export default function App() {
  useUpdates();
  useUsage();
  useArchiveStale();
  useReleaseReminder();
  const routineReady = useNexus((st) => st.ready && !st.settings.routineShown);
  useEffect(() => {
    if (routineReady) void nexus().introduceRoutine(() => {
      useUI.getState().openWorkPlan(false);
      useUI.getState().openRoutine(true);
    }).catch(() => {});
  }, [routineReady]);
  useAutoSleep();
  useEffect(() => void checkManagerPc(), []);
  const screenTabs = useNexus((s) => s.settings.screenTabs);
  const loaded = useNexus((s) => s.ready);
  useEffect(() => { if (loaded) shareTabs(screenTabs); }, [loaded, screenTabs]);
  const { theme, reducedMotion, error, idleMinutes, ready } = useNexus((s) => ({ theme: s.settings.theme, reducedMotion: s.settings.reducedMotion, error: s.error, idleMinutes: s.settings.idleMinutes, ready: s.ready }));
  const view = useUI((s) => s.view);
  const ambient = useAmbient();
  // The system monitor keeps recording on every page, so its graph is continuous.
  usePerfKeepAlive(useNexus((s) => s.settings.dashboardPerf) && ready && (native || import.meta.env.DEV));
  useTheme(theme, reducedMotion);

  // Reveal the native window once the first frame is ready.
  useEffect(() => {
    requestAnimationFrame(() => void signalReady());
  }, []);

  // Data changes from the overlay window, reminders, global-shortcut events.
  useEffect(() => {
    const be = getBackend();
    const offs: (() => void)[] = [];
    offs.push(
      be.onDataChanged((entity) => {
        // The typing game saves after every round. Only its dashboard card needs that, unless it also wrote into the history.
        if (entity.startsWith("typequest")) {
          void useTypeQuest.getState().refresh();
          if (entity !== "typequest-activity") return;
        }
        void nexus().reload();
      }),
    );
    offs.push(
      be.onReminder((r: ReminderItem) => {
        if (nexus().settings.notificationSound) playChime();
        nexus().toast({ kind: "reminder", title: r.title, body: r.body, reminder: r, ttl: 0 });
      }),
    );
    // Status updates and the global start/stop shortcut work from every screen.
    initTyper();
    let un1: (() => void) | undefined;
    let un2: (() => void) | undefined;
    listenTo("nexus://quick-add", () => useUI.getState().openTask(null)).then((u) => (un1 = u));
    listenTo("nexus://voice", () => useUI.getState().openCommand(true)).then((u) => (un2 = u));
    // "NEXUS Auto Typer" in the Start menu, or the tray: only the Auto Typer on screen.
    let un3: (() => void) | undefined;
    listenTo("nexus://typer-alone", () => useUI.getState().setTyperOnly(true)).then((u) => (un3 = u));
    // The overlay's Auto Typer: "Full Auto Typer" opens the whole screen here.
    let un4: (() => void) | undefined;
    listenTo("nexus://open-typer", () => useUI.getState().setView("typer")).then((u) => (un4 = u));
    void typerAloneAsked().then((on) => on && useUI.getState().setTyperOnly(true));
    return () => {
      offs.forEach((o) => o());
      un1?.();
      un2?.();
      un3?.();
      un4?.();
    };
  }, []);

  // TypeQuest, the typing game in its own window. Time spent in it is a break for the work clock, and at
  // moments that are free anyway (back from being away, a break, a task done early) NEXUS may offer a round.
  // An offer is a note with a Play button: the game never opens by itself and never takes the keyboard.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    const offer = (reason: "back" | "break" | "task", awayMs = 0) => {
      const st = nexus();
      if (!st.ready) return;
      const now = Date.now();
      const soon = st.events.reduce((m, e) => (e.startAt > now && e.startAt - now < 3 * 3600_000 ? Math.min(m, e.startAt) : m), Infinity);
      offerPractice(reason, {
        zone: st.settings.homeZone,
        awayMs,
        freeMin: Number.isFinite(soon) ? (soon - now) / 60_000 : null,
        focusRunning: st.timers.some((t) => t.state === "running" && (t.phase == null || t.phase === "focus")),
        show: (o) => nexus().toast({ kind: "info", title: o.title, body: o.body, action: { label: "Play", run: o.play }, secondary: { label: "Not today", run: o.notToday }, ttl: 25_000 }),
        notify: (title, body) => void notifyQuietly(title, body),
      });
    };
    const stopFollowing = followTypeQuest((inFront) => void nexus().setGameInFront(inFront));
    const unsub = getStore().subscribe((s, prev) => {
      const e = s.activity[0];
      if (e && e !== prev.activity[0] && Date.now() - e.at < 5000) {
        if (e.kind === "task_completed") later(1500, () => offer("task"));
        else if (e.kind === "paused") later(1500, () => offer("break"));
      }
      if (s.timers !== prev.timers && s.timers.some((t) => t.state === "running" && !!t.phase && t.phase !== "focus" && prev.timers.find((x) => x.id === t.id)?.phase === "focus")) later(1500, () => offer("break"));
    });
    let awaySince: number | null = null;
    let unActivity: (() => void) | undefined;
    let gone = false;
    void listenTo<ActivityEvent>("nexus://activity", (ev) => {
      if (ev.kind !== "back") awaySince = awaySince ?? ev.since;
      else {
        const away = awaySince != null ? ev.at - awaySince : 0;
        awaySince = null;
        // after the welcome-back note, and once the user has had a moment
        if (away > 0) later(5000, () => offer("back", away));
      }
    }).then((u) => (gone ? u() : (unActivity = u)));
    return () => {
      gone = true;
      timers.forEach(clearTimeout);
      stopFollowing();
      unsub();
      unActivity?.();
    };
  }, []);

  // Timer expiry processing + periodic reminder horizon refresh (main window only).
  useEffect(() => {
    let last = 0;
    let lastSweep = 0;
    let lastSleepNudge = 0;
    const off = onTick(() => {
      void nexus().processTimers();
      const now = Date.now();
      // A reminder that something is about to start has done its job once it has started.
      const cur = nexus();
      for (const t of cur.toasts) {
        const r = t.reminder;
        if (!r || now < r.fireAt + 60_000) continue;
        const started =
          r.ownerKind === "event"
            ? cur.events.some((e) => e.id === r.ownerId && !e.recurrence && e.startAt <= now && e.startAt >= r.fireAt - 60_000)
            : r.ownerKind === "task" && (cur.settings.activeTaskId === r.ownerId || cur.settings.secondTaskId === r.ownerId || cur.events.some((e) => e.taskId === r.ownerId && !e.deletedAt && !e.recurrence && e.startAt <= now && e.endAt > now));
        if (started) {
          void cur.dismissReminder(r).catch(() => {});
          cur.dismissToast(t.id);
        }
      }
      // Unfinished flexible blocks are re-planned once a minute (and straight away at start-up).
      if (now - lastSweep > 60_000) {
        lastSweep = now;
        void nexus().autoReschedule().catch(() => {});
        // First use of the day: ask when the user intends to work (not on top of another dialog).
        const st = nexus();
        const u = useUI.getState();
        const busy = u.workPlan || u.timeHours || u.routine || u.taskEditor.open || u.eventEditor.open || u.command.open || u.autoPlan || u.rescheduleAll || !!u.postpone || u.taskImport != null || !!u.reschedule;
        // Sleep time with the computer still in use: one reminder a night.
        const sleep = st.ready ? routineNow(now, st.settings.routine, "sleep") : null;
        const w = activeSession(st.workSessions);
        // Flexible routine: sleep that is due moves later while the user is still working.
        if (st.ready && st.settings.routine?.flexible) void st.adaptRoutine().catch(() => {});
        else if (sleep && w && !openPause(w) && lastSleepNudge !== sleep.start) {
          lastSleepNudge = sleep.start;
          st.toast({ kind: "warning", title: "It is your sleep time", body: `Your routine keeps ${formatTime(sleep.start, st.settings.homeZone, st.settings.hour12)} – ${formatTime(sleep.end, st.settings.homeZone, st.settings.hour12)} for at least 6 hours of unbroken sleep. Nothing is scheduled now; put the computer to sleep.`, ttl: 0 });
        }
        // The routine already says when work happens, so the daily question is only asked without it.
        if (st.ready && st.settings.workPlanAsk && !st.settings.routine?.enabled && !busy && now > u.workPlanSnooze && !(dayKey(now, st.settings.homeZone) in (st.settings.workPlans ?? {})) && !st.settings.workWeek?.[isoWeekday(now, st.settings.homeZone)]) {
          u.snoozeWorkPlan(now + 3600_000);
          u.openWorkPlan(true);
        }
      }
      if (now - last > 3600_000) {
        last = now;
        void nexus().resyncAllReminders();
      }
    });
    return off;
  }, []);

  // Work clock / focus timers follow real activity (main window only, so it runs once).
  // The desktop app's native monitor reports going away and coming back with exact
  // timestamps, so this stays accurate while the window is minimised or hidden and
  // across lock and sleep. A plain browser can only poll idle time inside the page.
  useEffect(() => {
    let alive = true;
    let off: (() => void) | undefined;
    let iv: ReturnType<typeof setInterval> | undefined;
    void (async () => {
      const state = await activityState();
      if (!alive) return;
      if (state?.supported) {
        const un = await listenTo<ActivityEvent>("nexus://activity", (ev) => {
          void nexus()
            .handleActivity(ev)
            // back from sleep, lock or a long absence: catch up on blocks that ended meanwhile
            .then(() => (ev.kind === "back" ? nexus().autoReschedule() : undefined))
            .catch(() => {});
        });
        if (!alive) return un();
        off = un;
        // Catch up with whatever happened before this window was listening.
        if (state.away && state.since != null) void nexus().handleActivity({ kind: "away", since: state.since, reason: state.locked ? "locked" : "idle" });
        else void nexus().handleActivity({ kind: "back", at: Date.now() - (state.idleSeconds ?? 0) * 1000 });
        return;
      }
      const check = async () => {
        try {
          await nexus().handleIdle(await idleSeconds());
        } catch {
          /* ignore */
        }
      };
      void check();
      iv = setInterval(() => void check(), 15_000);
    })();
    return () => {
      alive = false;
      off?.();
      if (iv) clearInterval(iv);
    };
  }, []);

  // The monitor uses the same idle limit as the work-clock setting.
  useEffect(() => {
    void activityConfigure(Math.max(1, idleMinutes) * 60);
  }, [idleMinutes]);

  // Full screen follows the setting: on at start if it was on when NEXUS was last used.
  const fullScreen = useNexus((s) => s.settings.fullScreen);
  useEffect(() => {
    if (!ready) return;
    fullScreenChangedAt = Date.now();
    void setFullScreen(fullScreen).catch(() => {});
  }, [fullScreen, ready]);
  // Windows can also take the window out of full screen (Win+Up, dragging it to another screen); the setting follows.
  useEffect(() => {
    if (!native) return;
    let off: (() => void) | undefined;
    void import("@tauri-apps/api/window").then(({ getCurrentWindow }) =>
      getCurrentWindow()
        .onResized(() => {
          // the resizes NEXUS itself causes while switching are not the user's doing
          if (Date.now() - fullScreenChangedAt < 2000) return;
          void isFullScreen().then((on) => {
            if (on !== nexus().settings.fullScreen) void nexus().setSetting("fullScreen", on);
          });
        })
        .then((u) => (off = u)),
    );
    return () => off?.();
  }, []);

  // In-app keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ui = useUI.getState();
      // F11 works everywhere, even while typing in a field
      if (e.key === "F11" && native) {
        e.preventDefault();
        void nexus().setSetting("fullScreen", !nexus().settings.fullScreen);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ui.openCommand(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        ui.openTask(null);
        return;
      }
      // With only the Auto Typer on screen, single keys do not jump to other pages.
      if (isTyping(e) || anyModalOpen() || e.ctrlKey || e.metaKey || e.altKey || ui.typerOnly) return;
      const nav = NAV.find((n) => n.key === e.key && (n.view !== "accounts" || useManagerPc.getState().is));
      if (nav) return ui.setView(nav.view);
      // Screens is opened from the Dashboard; its key stays
      if (e.key === "8") return ui.setView("screens");
      if (e.key === ",") return ui.setView("settings");
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        return ui.openTask(null);
      }
      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        return ui.openEvent(null);
      }
      if (e.key.toLowerCase() === "v") return ui.openCommand(true);
      if (e.key === "/") {
        e.preventDefault();
        ui.setView("tasks");
        setTimeout(() => document.querySelector<HTMLInputElement>("#task-search")?.focus(), 50);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const typerOnly = useUI((s) => s.typerOnly);
  const Current = VIEWS[view];
  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      <div className={`app-bg h-full flex flex-col text-fg${ambient.active ? " ambient-on" : ""}`}>
        <AmbientLayer state={ambient} />
        <div className="pointer-events-none fixed inset-0 grid-bg opacity-60" />
        <TitleBar />
        <PreviewBar />
        {error ? (
          // Saved data could not be loaded: never an empty dashboard, always the way back to the data.
          <RecoveryScreen error={error} />
        ) : !ready ? (
          <div className="relative flex-1 flex items-center justify-center" role="status">
            <div className="flex flex-col items-center gap-3 text-sm text-fg-2">
              <div className="h-8 w-8 rounded-full border-2 border-line border-t-accent animate-spin" />
              Opening your data…
            </div>
          </div>
        ) : (
        <div className="relative flex-1 flex min-h-0">
          {!typerOnly && <Sidebar />}
          <main className="flex-1 min-w-0 scroll-y" id="main" style={ambient.active ? { perspective: 1400 } : undefined}>
            <AnimatePresence mode="wait">
              <motion.div key={view} {...pageMotion(ambient)} className={view === "calendar" ? "p-3 lg:p-4 h-full" : "p-5 lg:p-7 max-w-[1500px] mx-auto"}>
                <Suspense fallback={<div className="h-40 rounded-2xl shimmer" />}>
                  <Current />
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
        )}
        <TaskEditor />
        <EventEditor />
        <CommandPalette />
        <SmartReschedule />
        <AutoPlanDialog />
        <RescheduleAllDialog />
        <PostponeDialog />
        <TaskImportDialog />
        <WorkPlanDialog />
        <TimeHoursDialog />
        <RoutineDialog />
        <SleepCheckDialog />
        <AiSchedulerPanel />
        <ConfirmHost />
        <Toasts />
      </div>
    </MotionConfig>
  );
}
