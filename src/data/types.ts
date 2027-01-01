import type { SleepRule } from "@/lib/autoSleep";
import type { TyperOptions } from "@/lib/typer/engine";
import type { WorkPlans, WorkWeek } from "@/lib/workPlan";
import type { Routine } from "@/lib/routine";
import type { ReleaseLimit } from "@/lib/releaseControl";
import type { ArchiveRules, TaskDelays } from "@/lib/staleTasks";
import type { AmbientSettings } from "@/lib/ambient";
import type { ScreenLayout, ScreenTabs } from "@/lib/screens";

/** fifo: in the order tasks were added. priority: critical first. shortest: quickest first. deadline: nearest deadline first. */
export type SchedOrder = "fifo" | "priority" | "shortest" | "deadline";
/**
 * NEXUS domain model.
 *
 * All instants are stored as UTC epoch milliseconds. Anything that has a
 * "wall clock" meaning (deadlines, appointments) also stores the IANA zone the
 * user entered it in, so the original intent is preserved (e.g. "3 PM Texas
 * time" stays 3 PM Texas time even across DST changes of a recurring rule).
 * These shapes mirror the Rust structs in src-tauri/core/src/models.rs.
 */

export type Priority = "critical" | "high" | "medium" | "low";
export const PRIORITIES: Priority[] = ["critical", "high", "medium", "low"];

export type TaskStatus = "todo" | "in_progress" | "done";

export type Frequency = "daily" | "weekdays" | "weekly" | "monthly" | "yearly";

export interface RecurrenceRule {
  freq: Frequency;
  /** Repeat every N units (default 1). */
  interval: number;
  /** For weekly: ISO weekdays 1 (Mon) … 7 (Sun). Empty = same weekday as start. */
  byWeekday?: number[];
  /** Stop after this instant (inclusive), epoch ms. */
  until?: number | null;
  /** Stop after this many occurrences. */
  count?: number | null;
  /** Occurrence starts (epoch ms) that were removed/detached from the series. */
  exdates?: number[];
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  priority: Priority;
  categoryId: string;
  status: TaskStatus;
  /** Deadline (UTC ms) or null. */
  dueAt: number | null;
  /** IANA zone the deadline was entered in. */
  dueTz: string | null;
  /** Estimated duration in minutes. */
  estimateMin: number | null;
  /** Total tracked time in ms (from focus timers). */
  spentMs: number;
  sortOrder: number;
  recurrence: RecurrenceRule | null;
  /** Reminder offsets in minutes before dueAt (0 = at time). */
  reminders: number[];
  subtasks: Subtask[];
  completedAt: number | null;
  archivedAt: number | null;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  builtin: boolean;
  sortOrder: number;
}

export interface CalendarEvent {
  id: string;
  title: string;
  notes: string;
  startAt: number;
  endAt: number;
  /** The zone the appointment was created in (preserved). */
  tz: string;
  taskId: string | null;
  recurrence: RecurrenceRule | null;
  /** Important appointments are never moved without explicit confirmation. */
  important: boolean;
  reminders: number[];
  color: string | null;
  /**
   * Fixed appointment (a meeting, a call, an interview): it stays where it is.
   * The automatic scheduler never moves, shortens or overwrites it, and its time
   * is unavailable to everything else. False = a flexible block of time for a
   * task, which may be re-planned automatically.
   */
  fixed: boolean;
  /** How this time was chosen and every automatic change made to it since. */
  sched: SchedMeta | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export type DayPeriod = "morning" | "afternoon" | "evening" | "night";

/** One automatic move of a time block. */
export interface SchedMove {
  at: number;
  from: [number, number];
  to: [number, number];
  /**
   * "unfinished": its time passed without the task being completed. "conflict": a fixed appointment took its place.
   * "saved": a task was finished early and what followed was brought forward.
   * "pushed": an unfinished task took its place. "bulk": the user moved every task at once.
   * "queue": the user moved it up or down the queue.
   */
  reason: "unfinished" | "conflict" | "pushed" | "bulk" | "queue" | "saved";
}

export interface SchedMeta {
  /** "user": the user picked the time. "smart": NEXUS picked it from a request. "auto": NEXUS has moved it since. */
  origin?: "user" | "smart" | "auto";
  /** Preferred part of the day and zone from the original request, reused when it is moved. */
  period?: DayPeriod | null;
  zone?: string;
  /** The request as typed. */
  request?: string;
  /** Number of automatic moves so far. */
  moves?: number;
  /** Most recent automatic moves, oldest first. */
  history?: SchedMove[];
  /** Set when NEXUS could not move it by itself and the user has to decide. */
  attention?: string | null;
  /**
   * Why this block was taken off the calendar together with its task: the task
   * went to the trash, or was completed before the block began. It comes back
   * with the task (restore / reopen) if its time has not passed.
   */
  removed?: "task-deleted" | "task-done" | "task-archived" | "merged" | null;
  /**
   * When the user marked this appointment done (appointments without a task; one with a task is
   * done when its task is). An important appointment stays at the top of the dashboard after its
   * time until it is marked done. Added in 1.1.54.
   */
  doneAt?: number | null;
  /** Total time the task was given (kept when what is left is moved to a shorter block). */
  targetMs?: number;
  /** Started alongside another task: the two are worked on at the same time. 1.1.72. */
  parallel?: boolean;
  /** A record of time worked: the rest of the task was moved to another time. It stays where it is. 1.1.74. */
  record?: boolean;
  /** Time already clocked on it in earlier blocks, plus time counted by hand. */
  workedMs?: number;
  /** Time before this instant with no clock-in has already been counted by hand. */
  creditedTo?: number | null;
}

/** A concrete occurrence of an event (recurring series are expanded). */
export interface Occurrence {
  event: CalendarEvent;
  start: number;
  end: number;
  /** Original series start for this occurrence (used for exdates). */
  seriesStart: number;
  recurring: boolean;
}

export type TimerKind = "countdown" | "stopwatch" | "pomodoro";
export type TimerState = "idle" | "running" | "paused" | "finished";
export type PomodoroPhase = "focus" | "short_break" | "long_break";

export interface Timer {
  id: string;
  kind: TimerKind;
  label: string;
  taskId: string | null;
  /** Total duration for countdown/pomodoro phase, ms (0 for stopwatch). */
  durationMs: number;
  /** When the current run segment started (UTC ms) — null if not running. */
  startedAt: number | null;
  /** Elapsed time accumulated in previous segments, ms. */
  accumulatedMs: number;
  state: TimerState;
  phase: PomodoroPhase | null;
  /** Completed focus cycles (pomodoro). */
  cycle: number;
  createdAt: number;
  updatedAt: number;
}

export interface FocusSession {
  id: string;
  taskId: string | null;
  kind: TimerKind;
  startedAt: number;
  endedAt: number;
  durationMs: number;
}

export interface ReminderItem {
  id: string;
  ownerKind: "task" | "event" | "timer" | "custom";
  ownerId: string;
  title: string;
  body: string;
  fireAt: number;
  firedAt: number | null;
  snoozedUntil: number | null;
  dismissedAt: number | null;
}

export interface WorkPause {
  start: number;
  /** null while the pause is ongoing. */
  end: number | null;
  reason: "idle" | "manual";
  /** Timers that were paused together with the clock (resumed with it). */
  timerIds?: string[];
  /** Set on the pause made while the TypeQuest window is in front: it ends by itself when the game is put away. */
  by?: "typequest";
}

/** A clock-in period. */
export interface WorkSession {
  id: string;
  startedAt: number;
  endedAt: number | null;
  pauses: WorkPause[];
  note: string;
  createdAt: number;
  updatedAt: number;
}

export type ActivityKind =
  | "task_created"
  | "task_completed"
  | "task_reopened"
  | "task_deleted"
  | "task_archived"
  | "task_restored"
  | "task_rescheduled"
  | "event_created"
  | "event_moved"
  | "event_deleted"
  | "focus"
  | "clock_in"
  | "clock_out"
  | "auto_paused"
  | "paused"
  | "resumed"
  | "auto_planned"
  | "smart_scheduled"
  | "auto_rescheduled"
  | "time_counted"
  | "typing_session"
  | "typing_milestone";

/** One entry of the history of what has been done. */
export interface ActivityEntry {
  id: string;
  at: number;
  kind: ActivityKind;
  title: string;
  detail: string;
  refId: string | null;
}

/** What the native activity monitor reports (timestamps are epoch milliseconds). */
export type ActivityEvent =
  | { kind: "away"; since: number; reason: "idle" | "locked" | "sleep" }
  | { kind: "longIdle"; since: number }
  /** `asleep`: when the absence began, if the computer slept during it (1.1.75). */
  | { kind: "back"; at: number; asleep?: number };

export type OverlayMode = "mini" | "standard" | "expanded";
/** What the overlay shows: tasks, clocks and stats, or the Auto Typer. Added in 1.1.46. */
export type OverlayFace = "tasks" | "typer";
/** Each mode and the Auto Typer face remember their own size. */
export type OverlaySizeKey = OverlayMode | "typer";
/** A system metric that can be charted over time. */
export type PerfMetric = "cpu" | "ram" | "gpu" | "vram" | "fps" | "temp";
/** America/Denver = Mountain time used by El Paso (tzdb has no America/El_Paso). */
export type TexasZone = "America/Chicago" | "America/Denver";
export type ThemeMode = "dark" | "light" | "system";

/** A clock in the header: an IANA zone and a short label (two to four letters). */
export interface HeaderClock {
  zone: string;
  label: string;
}

export interface Settings {
  theme: ThemeMode;
  hour12: boolean;
  texasZone: TexasZone;
  /** The clocks shown in the header, in order. The one labelled "TX" follows the Texas zone setting. */
  headerClocks: HeaderClock[];
  /** The two clocks on the dashboard, left and right. Null: Kenya and the Texas zone. 1.1.66. */
  dashClocks: [string, string] | null;
  /** Zone used when a time is entered without an explicit zone. */
  homeZone: string;
  /** When the user intends to work, per day (ISO date in the home zone). Days without one follow the latest. */
  workPlans: WorkPlans;
  /** Usual hours per weekday (ISO 1 = Monday): [start, end] in minutes after midnight in the home zone, or "off". */
  workWeek: WorkWeek;
  /** Look for a newer version once a day and say when there is one. */
  updateAuto: boolean;
  /** Also offer test builds (pre-releases) of NEXUS, to try before everyone gets them. Added in 1.1.49. */
  updateTestBuilds: boolean;
  /** Release control: approving a version sends it to everyone straight away (true) or holds it until Release is pressed. 1.1.63. */
  releaseOnApprove: boolean;
  /** Release control: how often updates may go to everyone. 1.1.71. */
  releaseLimit: ReleaseLimit;
  /** The version the manager was last told is ready to go out. */
  releaseReminded: string | null;
  /** The last day (UTC) this PC was counted. */
  usageDay: string | null;
  /** When tasks that wait too long are archived. 1.1.63. */
  archiveRules: ArchiveRules;
  /** How often each task was put off. */
  taskDelays: TaskDelays;
  /** The first clean-up asked before archiving anything. */
  archiveAsked: boolean;
  /** Postponements are counted only when the task's turn had come. 1.1.75. */
  turnsCounted: boolean;
  /** Recent absences during which the computer slept: nobody worked then, so NEXUS does not ask. Start and end. 1.1.75. */
  asleepSpells: [number, number][];
  /** Windows to open together, each in its place on a screen. 1.1.75. */
  screenLayouts: ScreenLayout[];
  /** The tabs of computers that share a place. 1.1.76. */
  screenTabs: ScreenTabs;
  /** Ambient mode: drift between overview pages when the app is left alone. */
  ambient: AmbientSettings;
  /** The version that ran last time, to notice an update. */
  lastVersion: string | null;
  /** The version in use before the current one. */
  previousVersion: string | null;
  /** The daily routine (sleep, morning, work sessions, breaks, lunch, gym). */
  routine: Routine;
  /** The user was told that the routine is theirs to shape. 1.1.74. */
  routineShown: boolean;
  /** How tasks are ordered when NEXUS schedules or reorganises them. FIFO = first in, first out. */
  schedOrder: SchedOrder;
  /** Ask "when do you intend to work today?" on the first use of each day. */
  workPlanAsk: boolean;
  /** Hours of work in a usual day (the default length offered when asking). */
  workDayHours: number;
  workStartHour: number;
  workEndHour: number;
  /** ISO weekdays considered working days. */
  workDays: number[];
  defaultReminders: number[];
  notificationSound: boolean;
  snoozeMinutes: number;
  pomodoroFocusMin: number;
  pomodoroShortBreakMin: number;
  pomodoroLongBreakMin: number;
  pomodoroLongEvery: number;
  deadlineWarningMin: number;
  calendarDisplayZone: "local" | "kenya" | "texas";
  activeTaskId: string | null;
  /** A second task worked on at the same time. 1.1.72. */
  secondTaskId: string | null;
  /** Let the PC sleep after a while with nobody there. 1.1.72. */
  sleepWhenAway: SleepRule;
  overlayMode: OverlayMode;
  overlayOpacity: number;
  overlayPinned: boolean;
  overlayClickThrough: boolean;
  overlaySizes: Partial<Record<OverlaySizeKey, { w: number; h: number }>>;
  /** Which face the overlay shows (flipped with its keyboard button). */
  overlayFace: OverlayFace;
  overlayOnStartup: boolean;
  /** Show CPU / GPU / VRAM / RAM in the overlay. */
  overlayPerf: boolean;
  /** Also measure FPS of the foreground app (needs ETW permission on Windows). */
  overlayFps: boolean;
  /** When false, click-through can't be turned on at all (button, shortcut and tray). */
  overlayAllowClickThrough: boolean;
  /** Show CPU/GPU temperature in the overlay. */
  overlayTemp: boolean;
  tempUnit: "C" | "F";
  /** Show the live performance graph in the overlay. */
  overlayGraph: boolean;
  /** Which metric the performance graph follows. */
  perfGraphMetric: PerfMetric;
  /** Show the system monitor card on the dashboard. */
  dashboardPerf: boolean;
  /** Auto Typer options (the text itself is kept separately). */
  typer: TyperOptions;
  /** Smart scheduling: understand typed requests and pick a free time automatically. */
  smartEnabled: boolean;
  /** Move flexible task blocks that ended without the task being completed to the next suitable time. */
  smartAutoReschedule: boolean;
  /** Zone a request is read in when it names none: "home" or an IANA zone. */
  smartZone: string;
  /** Never let the automatic scheduler change a fixed appointment, and ask before moving one by hand. */
  smartProtectFixed: boolean;
  /** Tell me whenever NEXUS moves something. */
  smartNotify: boolean;
  /** Hours [from, to) that "morning", "afternoon" and "evening" mean. */
  smartPeriods: { morning: [number, number]; afternoon: [number, number]; evening: [number, number] };
  /** Usage (percent) from which a metric is shown as elevated (yellow) and high (red). */
  perfThresholds: { cpu: { elevated: number; high: number } };
  /** Start, pause and resume the work clock by itself from keyboard/mouse activity. */
  workAuto: boolean;
  /** ISO date on which the user clocked out by hand: automatic tracking stays off for that day. */
  workAutoHoldDay: string | null;
  /** Leave the Auto Typer screen for the dashboard after a spell without any input. */
  typerIdleReturn: boolean;
  /** Minutes without input before that happens. */
  typerIdleReturnMin: number;
  /** Minutes without keyboard/mouse input before the work clock auto-pauses. */
  idleMinutes: number;
  /** Resume automatically when activity returns after an auto-pause. */
  idleAutoResume: boolean;
  /** Also pause running focus timers when idle. */
  idlePauseTimers: boolean;
  /** Automatically reserve a time block for new tasks that have an estimate. */
  autoPlaceNewTasks: boolean;
  /** Gap kept around planned blocks (minutes). */
  planBufferMin: number;
  /** Longest single block the planner creates (minutes); longer tasks are split. */
  planChunkMaxMin: number;
  closeToTray: boolean;
  startMinimized: boolean;
  shortcuts: Shortcuts;
  voiceEngine: "auto" | "native" | "web" | "keyboard";
  voiceLanguage: string;
  aiEnabled: boolean;
  /** Linked chats through the OpenAI API on the Auto Typer screen. Off unless switched on in Settings. */
  linkChatEnabled: boolean;
  aiConsent: boolean;
  aiModel: string;
  reducedMotion: boolean;
  /** NEXUS covers its whole screen, that screen's taskbar included (F11). Kept for the next start. */
  fullScreen: boolean;
  onboarded: boolean;
}

export interface Shortcuts {
  toggleOverlay: string;
  toggleClickThrough: string;
  quickAdd: string;
  voice: string;
  showMain: string;
  toggleTyper: string;
  toggleTypeQuest: string;
}

export const DEFAULT_SHORTCUTS: Shortcuts = {
  toggleOverlay: "CommandOrControl+Shift+Space",
  toggleClickThrough: "CommandOrControl+Shift+X",
  quickAdd: "CommandOrControl+Shift+N",
  voice: "CommandOrControl+Shift+V",
  showMain: "CommandOrControl+Shift+H",
  toggleTyper: "F6",
  toggleTypeQuest: "CommandOrControl+Shift+Q",
};

export interface Snapshot {
  tasks: Task[];
  categories: Category[];
  events: CalendarEvent[];
  timers: Timer[];
  focusSessions: FocusSession[];
  settings: Partial<Settings>;
  workSessions?: WorkSession[];
  activity?: ActivityEntry[];
}

export const BUILTIN_CATEGORIES: Category[] = [
  { id: "work", name: "Work", color: "#38bdf8", icon: "briefcase", builtin: true, sortOrder: 0 },
  { id: "personal", name: "Personal", color: "#a78bfa", icon: "user", builtin: true, sortOrder: 1 },
  { id: "projects", name: "Projects", color: "#22d3ee", icon: "folder", builtin: true, sortOrder: 2 },
  { id: "meetings", name: "Meetings", color: "#f472b6", icon: "users", builtin: true, sortOrder: 3 },
];
