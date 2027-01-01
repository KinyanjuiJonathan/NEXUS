import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import { hoursMinutes } from "@/lib/countdown";
import { motion } from "framer-motion";
import { ChevronDown, ListFilter, SlidersHorizontal, ZoomIn, ZoomOut } from "lucide-react";
import { CalendarClock, Check, ChevronLeft, ChevronRight, Flag, Globe2, Lock, Plus, Repeat, RotateCcw, Search, Star, TriangleAlert, Wand2 } from "lucide-react";
import type { CalendarEvent, Category, Occurrence, Task } from "@/data/types";
import { useNexus, nexus } from "@/store";
import { useUI } from "@/store/ui";
import { useNow } from "@/lib/ticker";
import { expandEvents, findConflicts, snap } from "@/lib/schedule";
import { formatTime, formatWithZone, KENYA_ZONE, zoneAbbr } from "@/lib/time";
import { Button, Input, Segmented, cx } from "@/components/ui";
import { DateTimePicker } from "@/components/DatePicker";
import { occStatus, snapEdge, snapMove, type OccStatus } from "@/lib/calendarSnap";
import { taskTimes } from "@/lib/taskViews";
import { workHours, workWindows, type WorkHours } from "@/lib/workPlan";
import { routineBlocks, type Routine } from "@/lib/routine";
import { routineStyle } from "@/components/Routine";
import { choose, confirm } from "@/components/Confirm";
import { PRIORITY_META } from "@/components/meta";
import { confirmComplete } from "@/components/complete";
import { AiScheduleButton } from "@/components/AiScheduler";
import { autoBadge, moveHistory } from "@/lib/smart/format";
import { Here, HereText, CardBoard, TAKES_TIME, TodayPanel, useCardColor, useCardDrop } from "@/components/CardBoard";
import { boardDay } from "@/lib/cardBoard";
import { DaySide } from "@/components/DaySide";
import { dueOnDay, isHighPriority, scheduledTasks, taskCalendarState, tasksForDay, tasksWithoutCard, unscheduledOpenTasks } from "@/lib/calendarTasks";

type Mode = "day" | "week" | "month" | "agenda";
/** Height of one hour when the day is not fitted to the window. */
const ROOMY_PX = 56;
const ZOOM_MIN = 24;
const ZOOM_MAX = 200;
const MIN = 60_000;

interface Placed {
  occ: Occurrence;
  top: number;
  height: number;
  col: number;
  cols: number;
}

/** Lay out overlapping blocks side by side within one day column. */
function layoutDay(occ: Occurrence[], dayStart: number, dayEnd: number, HOUR_PX: number): Placed[] {
  const items = occ
    .filter((o) => o.end > dayStart && o.start < dayEnd)
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const placed: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    const n = Math.max(1, ...cluster.map((p) => p.col + 1));
    cluster.forEach((p) => (p.cols = n));
    cluster = [];
  };
  for (const o of items) {
    const s = Math.max(o.start, dayStart);
    const e = Math.min(o.end, dayEnd);
    if (s >= clusterEnd) flush();
    const used = new Set(cluster.filter((p) => p.occ.end > o.start).map((p) => p.col));
    let col = 0;
    while (used.has(col)) col++;
    const p: Placed = { occ: o, top: ((s - dayStart) / 3600_000) * HOUR_PX, height: Math.max(16, ((e - s) / 3600_000) * HOUR_PX - 2), col, cols: 1 };
    cluster.push(p);
    placed.push(p);
    clusterEnd = Math.max(clusterEnd, o.end);
  }
  flush();
  return placed;
}

const DRAG_TYPE = "application/x-nexus";

/** Move a task's due date to another day (same time of day), as when it is dropped there. */
async function moveTaskToDay(taskId: string, day: number, zone: string, hour12: boolean) {
  const s = nexus();
  const t = s.tasks.find((x) => x.id === taskId);
  if (!t) return;
  const target = dueOnDay(t, day, zone);
  if (target == null || target === t.dueAt) return;
  await s.updateTask(t.id, { dueAt: target });
  s.toast({ kind: "success", title: "Task rescheduled", body: `${t.title} → ${formatWithZone(target, t.dueTz ?? zone, hour12)}`, ttl: 3000 });
}

/**
 * A To-Do task on the calendar. The tick completes or reopens it, a click opens
 * it for viewing and editing, and it can be dragged to another day.
 * Pending tasks carry their priority colour, overdue ones are red with a warning
 * mark, completed ones are greyed and struck through, and high priority gets a flag.
 */
function TaskChip({ task, now, zone, hour12 }: { task: Task; now: number; zone: string; hour12: boolean }) {
  const state = taskCalendarState(task, now);
  const high = isHighPriority(task);
  const color = state === "done" ? "var(--muted)" : state === "overdue" ? "var(--danger)" : PRIORITY_META[task.priority].color;
  const label = state === "done" ? "Completed" : state === "overdue" ? "Overdue" : "Pending";
  const toggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (state === "done") await nexus().setTaskDone(task.id, false);
    else await confirmComplete(task.id);
  };
  return (
    <div
      draggable={state !== "done"}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ kind: "task", id: task.id }));
        e.dataTransfer.effectAllowed = "move";
      }}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cx("group flex items-center gap-1 rounded pl-1 pr-1.5 py-0.5 text-[11px] leading-tight min-w-0 shrink-0", state !== "done" && "cursor-grab")}
      style={{ background: `color-mix(in oklab, ${color} ${state === "done" ? 8 : high || state === "overdue" ? 22 : 13}%, transparent)`, borderLeft: `2px solid ${color}` }}
      title={`${label}${high ? ` · ${PRIORITY_META[task.priority].label} priority` : ""} · due ${formatTime(task.dueAt!, zone, hour12)}\n${task.title}\nClick to open · tick to ${state === "done" ? "reopen" : "complete"} · drag to another day to reschedule`}
    >
      <button
        type="button"
        onClick={(e) => void toggle(e)}
        aria-label={state === "done" ? `Reopen “${task.title}”` : `Mark “${task.title}” complete`}
        className={cx("h-3.5 w-3.5 shrink-0 rounded-full border flex items-center justify-center transition-colors", state === "done" ? "bg-success border-success text-white" : "border-current hover:bg-success hover:border-success hover:text-white")}
        style={state === "done" ? undefined : { color }}
      >
        <Check size={9} strokeWidth={3.5} className={cx(state !== "done" && "opacity-0 group-hover:opacity-100")} />
      </button>
      <button type="button" onClick={() => useUI.getState().openTask(task.id)} className="flex items-center gap-1 min-w-0 flex-1 text-left hover:brightness-125" aria-label={`${task.title}, ${label.toLowerCase()}, due ${formatTime(task.dueAt!, zone, hour12)}. Open task`}>
        {state === "overdue" && <TriangleAlert size={10} className="shrink-0 text-danger" aria-hidden />}
        {high && state !== "done" && <Flag size={10} className="shrink-0" style={{ color: PRIORITY_META[task.priority].color }} fill="currentColor" aria-hidden />}
        <span className="tabular shrink-0 text-muted">{formatTime(task.dueAt!, zone, hour12)}</span>
        <span className={cx("truncate", state === "done" ? "line-through text-muted" : state === "overdue" ? "text-danger font-medium" : "text-fg", high && state !== "done" && "font-semibold")}>{task.title}</span>
      </button>
    </div>
  );
}

/** A toolbar button that opens a small panel under it. Closes on a click outside or Esc. */
function ToolMenu({ label, icon, title, active, width = 220, children }: { label: string; icon: React.ReactNode; title?: string; active?: boolean; width?: number; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} title={title} className={cx("h-8 pl-2.5 pr-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition", open || active ? "border-accent text-accent bg-[color-mix(in_oklab,var(--accent)_10%,transparent)]" : "border-line text-fg-2 hover:text-fg hover:bg-hover")}>
        {icon}
        <span className="hidden md:inline">{label}</span>
        <ChevronDown size={12} className={cx("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div role="menu" className="cal-menu absolute right-0 top-full mt-1.5 z-50 rounded-xl border border-line bg-[var(--bg-2)] p-2 flex flex-col gap-1 shadow-[0_18px_50px_rgba(0,0,0,0.55)]" style={{ width }}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function MenuItem({ children, onClick, checked, icon, hint }: { children: React.ReactNode; onClick: () => void; checked?: boolean; icon?: React.ReactNode; hint?: string }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} title={hint} className={cx("h-8 px-2 rounded-lg text-left text-[13px] flex items-center gap-2 transition", checked ? "text-accent bg-[color-mix(in_oklab,var(--accent)_10%,transparent)]" : "text-fg-2 hover:text-fg hover:bg-hover")}>
      {icon}
      <span className="flex-1 truncate">{children}</span>
      {checked && <Check size={13} />}
    </button>
  );
}

const MenuLabel = ({ children }: { children: React.ReactNode }) => <div className="text-[10px] uppercase tracking-[0.12em] font-semibold text-muted px-1 pt-1.5">{children}</div>;

function Legend() {
  const item = (swatch: React.ReactNode, text: string) => (
    <span className="inline-flex items-center gap-1.5">{swatch}{text}</span>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted" aria-label="Task colours">
      <span className="font-medium text-fg-2">Tasks:</span>
      {item(<span className="h-3 w-1 rounded-full" style={{ background: PRIORITY_META.medium.color }} />, "pending (priority colour)")}
      {item(<Flag size={11} style={{ color: PRIORITY_META.high.color }} fill="currentColor" />, "high priority")}
      {item(<TriangleAlert size={11} className="text-danger" />, "overdue")}
      {item(<span className="h-3 w-3 rounded-full bg-success text-white flex items-center justify-center"><Check size={8} strokeWidth={4} /></span>, "completed")}
      <span className="font-medium text-fg-2 ml-2">Blocks:</span>
      {item(<Lock size={11} className="text-fg-2" />, "fixed appointment")}
      {item(<span className="h-3 w-4 rounded-sm border border-dashed border-accent" />, "flexible")}
      {item(<RotateCcw size={11} className="text-warning" />, "auto-rescheduled")}
    </div>
  );
}

async function commitMove(occ: Occurrence, newStart: number, newEnd: number, zone: string, hour12: boolean) {
  const s = nexus();
  if (newStart === occ.start && newEnd === occ.end) return;
  if (occ.event.fixed && s.settings.smartProtectFixed) {
    const ok = await confirm({ title: "Move a fixed appointment?", body: `“${occ.event.title}” is fixed (Do Not Reschedule). Move it yourself to ${formatWithZone(newStart, zone, hour12)}?`, confirmLabel: "Move it" });
    if (!ok) return;
  } else if (occ.event.important) {
    const ok = await confirm({ title: "Move an important appointment?", body: `“${occ.event.title}” → ${formatWithZone(newStart, zone, hour12)}`, confirmLabel: "Move it" });
    if (!ok) return;
  }
  let scope: "single" | "series" = "series";
  if (occ.recurring) {
    const c = await choose({
      title: "Reschedule recurring appointment",
      body: `Move only this occurrence of “${occ.event.title}”, or every occurrence?`,
      choices: [
        { value: "single", label: "Only this one", variant: "soft" },
        { value: "series", label: "Whole series", variant: "primary" },
      ],
    });
    if (!c) return;
    scope = c as "single" | "series";
  }
  // Flexible tasks that start in the new time are pushed along automatically, so only what cannot move is a real clash.
  const flexible = !occ.event.fixed && !!occ.event.taskId && !occ.recurring;
  const conflicts = findConflicts(s.events, { start: newStart, end: newEnd }, occ.event.id).filter((c) => !flexible || c.event.fixed || !c.event.taskId || c.start < newStart);
  if (conflicts.length) {
    const ok = await confirm({
      title: "Double-booking warning",
      body: `The new time overlaps “${conflicts[0].event.title}”${conflicts.length > 1 ? ` and ${conflicts.length - 1} more` : ""}. Move anyway?`,
      confirmLabel: "Move anyway",
      danger: true,
    });
    if (!ok) return;
  }
  await s.moveOccurrence(occ, newStart, newEnd, scope);
  s.toast({ kind: "success", title: "Rescheduled", body: `${occ.event.title} → ${formatWithZone(newStart, zone, hour12)}`, ttl: 3000 });
}

type DragKind = "move" | "resize-end" | "resize-start";
interface DragState {
  occ: Occurrence;
  kind: DragKind;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  /** Scroll position when the drag began (the grid may scroll under the pointer). */
  scroll0: number;
  /** Days added by flipping to another week (or day) while dragging. */
  extra: number;
  /** Alt held: no snapping. */
  free: boolean;
  moved: boolean;
}

const STATUS_LABEL: Record<OccStatus, string> = { done: "Completed", overdue: "Overdue", worked: "Time clocked, not marked complete", now: "Under way", past: "Past", upcoming: "Upcoming" };

function TimeGrid({
  days, zone, occ, tasks, allTasks, now, hour12, texasZone, match, onStep, wh, routine, zoom, onZoom, onShiftDays, categories, toNow,
}: {
  /** Raised to bring the current time back into view ("Today"). */
  toNow: number;
  routine: Routine;
  /** Height of one hour in pixels, or null to size the hours so the whole waking day is visible without scrolling. */
  zoom: number | null;
  onZoom: (next: number | null) => void;
  /** Slide the visible days by this many (horizontal scrolling). */
  onShiftDays: (n: number) => void;
  categories: Category[];
  days: number[]; zone: string; occ: Occurrence[]; tasks: Task[]; allTasks: Task[]; now: number; hour12: boolean; texasZone: string;
  match: (o: Occurrence) => boolean; onStep: (dir: number) => void; wh: WorkHours;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const colsRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = drag;
  const [overDay, setOverDay] = useState<number | null>(null);
  const ui = useUI.getState();
  const byTask = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);
  const catColor = useMemo(() => new Map(categories.map((c) => [c.id, c.color])), [categories]);

  // The part of the day worth seeing: from getting up (or the first thing scheduled) to going to sleep (or the last thing).
  const span = useMemo(() => {
    let lo = 24;
    let hi = 0;
    const hourOf = (ms: number, d: number) => (ms - d) / 3600_000;
    for (const d of days) {
      const end = DateTime.fromMillis(d, { zone }).plus({ days: 1 }).toMillis();
      for (const o of occ) {
        if (o.end <= d || o.start >= end) continue;
        lo = Math.min(lo, hourOf(Math.max(o.start, d), d));
        hi = Math.max(hi, hourOf(Math.min(o.end, end), d));
      }
      for (const b of routineBlocks(d, end, routine)) {
        if (b.kind === "sleep") continue;
        lo = Math.min(lo, hourOf(Math.max(b.start, d), d));
        hi = Math.max(hi, hourOf(Math.min(b.end, end), d));
      }
    }
    if (lo >= hi) [lo, hi] = [7, 21];
    return { from: Math.max(0, Math.floor(lo - 0.25)), to: Math.min(24, Math.ceil(hi + 0.25)) };
  }, [days, zone, occ, routine]);
  const [viewH, setViewH] = useState(600);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setViewH(el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Fitted: the hours shrink (never below a readable size) until that span fills the window exactly.
  const fit = zoom == null;
  const wasFit = useRef(zoom == null);
  const fitPx = Math.min(72, Math.max(ZOOM_MIN, (viewH - 6) / Math.max(6, span.to - span.from)));
  const HOUR_PX = fit ? fitPx : zoom;

  useEffect(() => {
    if (dragRef.current) return; // do not jump while a block is being carried to another week
    // zooming in from the fitted view keeps the spot being looked at (handled below), it does not jump to the morning
    const leavingFit = wasFit.current && !fit;
    wasFit.current = fit;
    if (leavingFit) return;
    // Today on screen: open with the current time in the middle of the window.
    const t = DateTime.fromMillis(now, { zone });
    const today = days.includes(t.startOf("day").toMillis());
    const nowH = t.hour + t.minute / 60;
    const visible = (scrollRef.current?.clientHeight ?? viewH) / HOUR_PX;
    const h = today && !(fit && nowH >= span.from && nowH <= span.to) ? Math.max(0, nowH - visible / 2) : fit ? span.from : Math.max(0, Math.min(t.hour, 8) - 1);
    scrollRef.current?.scrollTo({ top: h * HOUR_PX });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0], zone, fit, fit ? HOUR_PX : 0, span.from, toNow]);

  // ---- zoom: Ctrl + wheel (or pinch) zooms around the pointer, so the time under it stays put
  const zoomAnchor = useRef<{ hours: number; offset: number } | null>(null);
  const px = useRef(HOUR_PX);
  px.current = HOUR_PX;
  const zoomTo = (next: number, pointerY?: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const offset = pointerY ?? el.clientHeight / 2;
    zoomAnchor.current = { hours: (el.scrollTop + offset) / px.current, offset };
    onZoom(Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next))));
  };
  const prevPx = useRef(HOUR_PX);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const was = prevPx.current;
    prevPx.current = HOUR_PX;
    if (!el || was === HOUR_PX || zoom == null) {
      zoomAnchor.current = null;
      return;
    }
    // without a pointer (slider, buttons, keys) the middle of the view stays where it is
    const a = zoomAnchor.current ?? { hours: (el.scrollTop + el.clientHeight / 2) / was, offset: el.clientHeight / 2 };
    zoomAnchor.current = null;
    el.scrollTop = Math.max(0, a.hours * HOUR_PX - a.offset);
  }, [HOUR_PX, zoom]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onNative = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault(); // the page itself must not zoom
      zoomTo(px.current * Math.exp(-e.deltaY * 0.0022), e.clientY - el.getBoundingClientRect().top);
    };
    el.addEventListener("wheel", onNative, { passive: false });
    return () => el.removeEventListener("wheel", onNative);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable || document.querySelector("[role=dialog]")) return;
      if (e.key === "+" || e.key === "=") zoomTo(px.current * 1.25);
      else if (e.key === "-" || e.key === "_") zoomTo(px.current / 1.25);
      else if (e.key === "0") onZoom(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- a hairline that follows the pointer and says what time it is pointing at (moved directly, without re-rendering the grid)
  const hairRef = useRef<HTMLDivElement>(null);
  const hairLabel = useRef<HTMLSpanElement>(null);
  const onHover = (e: React.PointerEvent) => {
    const el = colsRef.current;
    const hair = hairRef.current;
    if (!el || !hair) return;
    if (dragRef.current) {
      hair.style.opacity = "0";
      return;
    }
    const top = e.clientY - el.getBoundingClientRect().top;
    const minutes = Math.max(0, Math.min(24 * 60 - 1, Math.round(((top / px.current) * 60) / 5) * 5));
    hair.style.opacity = "1";
    hair.style.transform = `translateY(${(minutes / 60) * px.current}px)`;
    if (hairLabel.current) hairLabel.current.textContent = DateTime.fromObject({ hour: Math.floor(minutes / 60), minute: minutes % 60 }).toFormat(hour12 ? "h:mm a" : "HH:mm");
  };

  // Sideways scrolling (trackpad, tilt wheel, or Shift + wheel) slides the days one at a time.
  const wheelAcc = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) return; // zooming, handled above
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!dx || dragRef.current) return;
    wheelAcc.current += dx;
    if (Math.abs(wheelAcc.current) >= 60) {
      onShiftDays(wheelAcc.current > 0 ? 1 : -1);
      wheelAcc.current = 0;
    }
  };

  const colWidth = () => (colsRef.current ? colsRef.current.clientWidth / days.length : 1);

  /** Where the dragged block would land right now, and the boundary it snapped to. */
  const preview = (d: DragState): { start: number; end: number; guide: number | null } => {
    const dy = d.dy + ((scrollRef.current?.scrollTop ?? d.scroll0) - d.scroll0);
    const deltaMs = (dy / HOUR_PX) * 3600_000;
    const dur = d.occ.end - d.occ.start;
    const dayShift = d.kind === "move" ? Math.round(d.dx / colWidth()) + d.extra : 0;
    const base = DateTime.fromMillis(d.occ.start, { zone }).plus({ days: dayShift });
    const rawStart = d.kind === "resize-end" ? d.occ.start : base.toMillis() + deltaMs;
    const dayStart = DateTime.fromMillis(d.kind === "move" ? rawStart : d.occ.start, { zone }).startOf("day").toMillis();
    const others = occ.filter((o) => !(o.event.id === d.occ.event.id && o.start === d.occ.start));
    const opts = { boundaries: others.flatMap((o) => [o.start, o.end]), starts: others.map((o) => o.start), ends: others.map((o) => o.end), dayStart, free: d.free };
    if (d.kind === "move") return snapMove(rawStart, dur, opts);
    if (d.kind === "resize-end") {
      const e = snapEdge(d.occ.end + deltaMs, opts);
      return { start: d.occ.start, end: Math.max(d.occ.start + 15 * MIN, e.t), guide: e.guide };
    }
    const st = snapEdge(d.occ.start + deltaMs, opts);
    return { start: Math.min(d.occ.end - 15 * MIN, st.t), end: d.occ.end, guide: st.guide };
  };

  const onPointerDown = (e: React.PointerEvent, o: Occurrence, kind: DragKind) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setDrag({ occ: o, kind, dx: 0, dy: 0, x0: e.clientX, y0: e.clientY, scroll0: scrollRef.current?.scrollTop ?? 0, extra: 0, free: e.altKey, moved: false });
  };

  // While dragging, the pointer is followed on the window: the block's own element can disappear when the week flips.
  const active = !!drag;
  useEffect(() => {
    if (!active) return;
    let edgeTimer: ReturnType<typeof setTimeout> | null = null;
    let edgeDir = 0;
    let pointer = { x: 0, y: 0 };
    const clearEdge = () => {
      if (edgeTimer) clearTimeout(edgeTimer);
      edgeTimer = null;
      edgeDir = 0;
    };
    const armEdge = (dir: number) => {
      if (edgeDir === dir) return;
      clearEdge();
      edgeDir = dir;
      const fire = () => {
        const d = dragRef.current;
        if (!d || d.kind !== "move") return;
        onStep(dir);
        setDrag({ ...d, extra: d.extra + dir * days.length });
        edgeTimer = setTimeout(fire, 900); // keep flipping while the pointer stays at the edge
      };
      edgeTimer = setTimeout(fire, 650);
    };
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      pointer = { x: e.clientX, y: e.clientY };
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      setDrag({ ...d, dx, dy, free: e.altKey, moved: d.moved || Math.abs(dx) > 3 || Math.abs(dy) > 3 });
      const r = colsRef.current?.getBoundingClientRect();
      if (r && d.kind === "move" && (d.moved || Math.abs(dx) > 3)) {
        if (e.clientX > r.right - 28) armEdge(1);
        else if (e.clientX < r.left + 28) armEdge(-1);
        else clearEdge();
      }
    };
    const key = (e: KeyboardEvent) => {
      const d = dragRef.current;
      if (!d) return;
      if (e.key === "Escape") setDrag(null);
      else if (e.key === "Alt") {
        e.preventDefault();
        setDrag({ ...d, free: e.type === "keydown" });
      }
    };
    // Scroll the day up or down when the block is held near the top or bottom edge.
    const scroller = setInterval(() => {
      const el = scrollRef.current;
      const d = dragRef.current;
      if (!el || !d || !d.moved) return;
      const r = el.getBoundingClientRect();
      const step = pointer.y > r.bottom - 36 ? 14 : pointer.y < r.top + 36 && pointer.y > 0 ? -14 : 0;
      if (step) {
        el.scrollTop += step;
        setDrag({ ...d });
      }
    }, 40);
    const up = () => {
      const d = dragRef.current;
      clearEdge();
      if (!d) return;
      setDrag(null);
      if (!d.moved) {
        ui.openEvent(d.occ.event.id, undefined, d.occ.seriesStart);
        return;
      }
      const p = preview(d);
      void commitMove(d.occ, p.start, p.end, zone, hour12);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    return () => {
      clearEdge();
      clearInterval(scroller);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, days.length, zone, hour12, occ]);

  const createAt = (e: React.MouseEvent, dayStart: number) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const mins = snap(((e.clientY - rect.top) / HOUR_PX) * 60 * MIN, 30 * MIN);
    const start = DateTime.fromMillis(dayStart, { zone }).plus({ milliseconds: mins }).toMillis();
    ui.openEvent(null, { startAt: start, endAt: start + 60 * MIN });
  };

  const nowTop = ((now - DateTime.fromMillis(now, { zone }).startOf("day").toMillis()) / 3600_000) * HOUR_PX;
  const live = drag?.moved ? preview(drag) : null;
  const y = (ms: number, dayStart: number) => ((ms - dayStart) / 3600_000) * HOUR_PX;
  const range = (a: number, b: number) => `${formatTime(a, zone, hour12)} – ${formatTime(b, zone, hour12)}`;
  const personal = useMemo(() => routineBlocks(days[0], DateTime.fromMillis(days[days.length - 1], { zone }).plus({ days: 1 }).toMillis(), routine).filter((b) => b.kind !== "work" && b.kind !== "open"), [days, zone, routine]); // eslint-disable-line react-hooks/exhaustive-deps
  const working = useMemo(() => workWindows(days[0], DateTime.fromMillis(days[days.length - 1], { zone }).plus({ days: 1 }).toMillis(), wh), [days, zone, wh]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={cx("cal-stage glass rounded-2xl overflow-hidden flex flex-col min-h-0", drag?.moved && "select-none")} style={{ height: "100%", minHeight: 320 }} onWheel={onWheel}>
      {/* header */}
      <div className="flex border-b border-line">
        <div className="w-16 shrink-0 flex flex-col items-end justify-between pr-1.5 py-1.5 text-[9px] uppercase tracking-wider text-muted">
          <div className="flex gap-0.5">
            <button type="button" onClick={() => onShiftDays(-1)} aria-label="One day earlier" title="One day earlier (or scroll sideways)" className="h-5 w-5 rounded hover:bg-hover hover:text-accent flex items-center justify-center"><ChevronLeft size={12} /></button>
            <button type="button" onClick={() => onShiftDays(1)} aria-label="One day later" title="One day later (or scroll sideways)" className="h-5 w-5 rounded hover:bg-hover hover:text-accent flex items-center justify-center"><ChevronRight size={12} /></button>
          </div>
          {DateTime.fromMillis(days[0], { zone }).toFormat("ZZZZ")}
        </div>
        <div className="flex-1 grid" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((d) => {
            const dt = DateTime.fromMillis(d, { zone });
            const isToday = dt.hasSame(DateTime.fromMillis(now, { zone }), "day");
            const due = tasksForDay(tasks, d, dt.plus({ days: 1 }).toMillis());
            return (
              <div
                key={d}
                className={cx("px-2 py-2 border-l border-line min-w-0 transition-colors", isToday && "bg-[color-mix(in_oklab,var(--accent)_6%,transparent)]", overDay === d && "bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]")}
                onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setOverDay(d); } }}
                onDragLeave={() => setOverDay((o) => (o === d ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  setOverDay(null);
                  const raw = e.dataTransfer.getData(DRAG_TYPE);
                  const data = raw ? (JSON.parse(raw) as { kind: string; id: string }) : null;
                  if (data?.kind === "task") void moveTaskToDay(data.id, d, zone, hour12);
                }}
              >
                <div className="flex items-center gap-2">
                  <span className={cx("text-[11px] uppercase tracking-[0.14em]", isToday ? "text-accent font-semibold" : dt.weekday > 5 ? "text-muted" : "text-fg-2")}>{dt.toFormat("ccc")}</span>
                  <span className={cx("h-7 min-w-7 px-1.5 rounded-full flex items-center justify-center text-[15px] font-semibold font-display leading-none tabular", isToday ? "cal-today-chip text-white" : "text-fg")}>{dt.toFormat("d")}</span>
                </div>
                {/* Every task due this day; scrolls when there are many. */}
                {due.length > 0 && (
                  <div className={cx("flex flex-col gap-0.5 mt-1.5 overflow-y-auto scroll-y pr-0.5", days.length === 1 ? "max-h-[168px]" : "max-h-[64px]")} aria-label={`Tasks due ${dt.toFormat("cccc d LLLL")}`}>
                    {due.map((t) => <TaskChip key={t.id} task={t} now={now} zone={zone} hour12={hour12} />)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {/* body */}
      <div ref={scrollRef} className="flex-1 scroll-y relative">
        <div className="flex relative" style={{ height: 24 * HOUR_PX }}>
          <div className="w-16 shrink-0 relative">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h}>
                <div className="absolute right-2 text-[10px] text-muted tabular -translate-y-1/2" style={{ top: h * HOUR_PX }}>
                  {h === 0 ? "" : hour12 ? `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}` : `${String(h).padStart(2, "0")}:00`}
                </div>
                {/* zoomed in, the half and quarter hours are labelled too */}
                {HOUR_PX >= 64 && <div className="absolute right-2 text-[9px] text-muted/60 tabular -translate-y-1/2" style={{ top: (h + 0.5) * HOUR_PX }}>:30</div>}
                {HOUR_PX >= 120 && [0.25, 0.75].map((q) => <div key={q} className="absolute right-2 text-[9px] text-muted/40 tabular -translate-y-1/2" style={{ top: (h + q) * HOUR_PX }}>:{q === 0.25 ? "15" : "45"}</div>)}
              </div>
            ))}
            {!live && now >= days[0] && now < DateTime.fromMillis(days[days.length - 1], { zone }).plus({ days: 1 }).toMillis() && (
              <div className="absolute right-0.5 -translate-y-1/2 z-20 cb-now-label tabular !text-[9.5px] !px-1" style={{ top: nowTop }} title="You are here: the time now">{formatTime(now, zone, hour12)}</div>
            )}
            {live && (() => {
              // the time under the dragged block's top edge, on the hour rail
              const ds = DateTime.fromMillis(drag!.kind === "resize-end" ? live.end : live.start, { zone });
              const top = ((ds.toMillis() - ds.startOf("day").toMillis()) / 3600_000) * HOUR_PX;
              return <div className="absolute right-1 -translate-y-1/2 z-30 rounded-md bg-accent text-white text-[10px] font-semibold tabular px-1.5 py-0.5 shadow-lg" style={{ top }}>{formatTime(ds.toMillis(), zone, hour12)}</div>;
            })()}
          </div>
          <div ref={colsRef} className="flex-1 grid relative" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} onPointerMove={onHover} onPointerLeave={() => hairRef.current && (hairRef.current.style.opacity = "0")}>
            <div ref={hairRef} className="cal-hair absolute left-0 right-0 top-0 z-[5] pointer-events-none" style={{ opacity: 0 }} aria-hidden>
              <span ref={hairLabel} className="cal-hair-label" />
            </div>
            {days.map((d) => {
              const dayEnd = DateTime.fromMillis(d, { zone }).plus({ days: 1 }).toMillis();
              const placed = layoutDay(occ, d, dayEnd, HOUR_PX);
              const isToday = now >= d && now < dayEnd;
              const work = working.filter((w) => w.end > d && w.start < dayEnd);
              const ghost = live && live.end > d && live.start < dayEnd ? live : null;
              const guide = live?.guide != null && live.guide >= d && live.guide <= dayEnd && ghost ? live.guide : null;
              return (
                <div key={d} className={cx("relative border-l border-line", isToday && "cal-today")} onDoubleClick={(e) => e.target === e.currentTarget && createAt(e, d)} onClick={(e) => e.detail === 1 && e.target === e.currentTarget && createAt(e, d)}>
                  {/* working time is slightly lit, so the hours tasks are planned in stand out */}
                  {work.map((w) => (
                    <div key={w.start} className="absolute left-0 right-0 pointer-events-none bg-[color-mix(in_oklab,var(--accent)_5%,transparent)] border-y border-[color-mix(in_oklab,var(--accent)_16%,transparent)]" style={{ top: y(Math.max(w.start, d), d), height: y(Math.min(w.end, dayEnd), d) - y(Math.max(w.start, d), d) }} />
                  ))}
                  {/* the daily routine: sleep, morning, lunch, breaks and the gym, behind everything else */}
                  {personal.filter((b) => b.end > d && b.start < dayEnd).map((b) => {
                    const st = routineStyle(b);
                    const top = y(Math.max(b.start, d), d);
                    const h = y(Math.min(b.end, dayEnd), d) - top;
                    const soft = b.kind === "break";
                    return (
                      <div
                        key={(b.own?.id ?? b.kind) + b.start}
                        className="absolute left-0 right-0 pointer-events-none overflow-hidden"
                        style={{
                          top,
                          height: h,
                          background: soft
                            ? `color-mix(in oklab, ${st.color} 10%, transparent)`
                            : `repeating-linear-gradient(135deg, color-mix(in oklab, ${st.color} 13%, transparent) 0 6px, color-mix(in oklab, ${st.color} 5%, transparent) 6px 12px)`,
                          borderTop: `1px solid color-mix(in oklab, ${st.color} 30%, transparent)`,
                        }}
                        title={`${b.label} · ${range(b.start, b.end)}`}
                      >
                        {h >= 13 && (
                          <span className="absolute left-1.5 top-0 flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider whitespace-nowrap" style={{ color: `color-mix(in oklab, ${st.color} 80%, var(--text))`, lineHeight: `${Math.min(h, 16)}px` }}>
                            {st.icon}
                            {days.length === 1 || h >= 22 ? b.label : ""}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {/* the empty spots of the day: a click there plans something */}
                  {days.length === 1 && boardDay({ from: d, to: dayEnd, occ, work, taken: personal.filter(TAKES_TIME), now }).free.map((g) => {
                    const h = y(g.end, d) - y(g.start, d);
                    return (
                      <div key={`free${g.start}`} className="cb-slot absolute left-1.5 right-1.5 pointer-events-none !min-h-0 !items-start overflow-hidden" style={{ top: y(g.start, d) + 2, height: Math.max(4, h - 4) }}>
                        {h >= 20 && <span className="tabular" style={{ lineHeight: `${Math.min(h - 7, 22)}px` }}><b className="font-semibold">{hoursMinutes(g.end - g.start)} free</b> · {range(g.start, g.end)}</span>}
                      </div>
                    );
                  })}
                  {Array.from({ length: 24 }, (_, h) => (
                    <div key={h} className="pointer-events-none">
                      <div className="absolute left-0 right-0 border-t border-line" style={{ top: h * HOUR_PX, opacity: 0.6 }} />
                      <div className="absolute left-0 right-0 border-t border-dashed border-line" style={{ top: (h + 0.5) * HOUR_PX, opacity: 0.25 }} />
                      {HOUR_PX >= 88 && [0.25, 0.75].map((q) => <div key={q} className="absolute left-0 right-0 border-t border-dotted border-line" style={{ top: (h + q) * HOUR_PX, opacity: 0.14 }} />)}
                    </div>
                  ))}
                  {isToday && (
                    <div className="cal-now absolute left-0 right-0 h-[2px] z-20 pointer-events-none" style={{ top: nowTop }}>
                      <span className="cal-now-dot absolute -left-1 -top-[3px] h-2 w-2 rounded-full" />
                    </div>
                  )}
                  {placed.map((p) => {
                    const isDrag = !!drag?.moved && drag.occ.event.id === p.occ.event.id && drag.occ.start === p.occ.start;
                    const ev = p.occ.event;
                    const status = occStatus(p.occ, ev.taskId ? byTask.get(ev.taskId) : undefined, now);
                    const task = ev.taskId ? byTask.get(ev.taskId) : undefined;
                    // a task's block takes its category's colour; an appointment keeps its own
                    const base = (task && catColor.get(task.categoryId)) ?? ev.color ?? (ev.important ? "#f59e0b" : "var(--accent-2)");
                    const urgent = task && (task.priority === "critical" || task.priority === "high") && status !== "done";
                    const tight = p.height < 30;
                    const color = status === "done" ? "var(--muted)" : status === "overdue" ? "var(--danger)" : status === "now" ? "var(--success)" : base;
                    const fixed = ev.fixed;
                    const badge = autoBadge(ev);
                    const history = moveHistory(ev, hour12);
                    const dim = !match(p.occ);
                    return (
                      <div
                        key={ev.id + p.occ.start}
                        role="button"
                        tabIndex={0}
                        aria-label={`${ev.title}, ${range(p.occ.start, p.occ.end)}, ${STATUS_LABEL[status].toLowerCase()}`}
                        onKeyDown={(e) => e.key === "Enter" && ui.openEvent(ev.id, undefined, p.occ.seriesStart)}
                        onPointerDown={(e) => onPointerDown(e, p.occ, "move")}
                        className={cx(
                          "cal-block group/blk absolute rounded-lg border px-1.5 overflow-hidden cursor-grab select-none text-[11px] leading-tight touch-none z-10 hover:z-20",
                          tight ? "py-px" : "py-1",
                          fixed ? "cal-fixed" : "cal-flex",
                          status === "now" && "cal-live",
                          (status === "done" || status === "past") && "cal-flat",
                          isDrag && "!opacity-30",
                          dim && "!opacity-20 saturate-50",
                        )}
                        style={{
                          top: p.top,
                          height: p.height,
                          left: `calc(${(p.col / p.cols) * 100}% + 2px)`,
                          width: `calc(${100 / p.cols}% - 4px)`,
                          // the colour; the raised, lit surface itself is drawn by .cal-block
                          ["--c" as string]: color,
                        }}
                        title={`${ev.title}\n${STATUS_LABEL[status]} · ${fixed ? "Fixed appointment — never moved automatically" : "Flexible — NEXUS may re-plan it"}\n${formatWithZone(p.occ.start, KENYA_ZONE, hour12)}\n${formatWithZone(p.occ.start, texasZone, hour12)}\nOriginal zone: ${ev.tz}${badge ? `\n${badge.text}${history.length ? `:\n${history.join("\n")}` : ""}` : ""}\nDrag to move (hold Alt for exact minutes) · drag an edge to change its length`}
                      >
                        <div onPointerDown={(e) => onPointerDown(e, p.occ, "resize-start")} className="absolute left-0 right-0 top-0 h-1.5 cursor-ns-resize" aria-hidden />
                        <div className={cx("font-semibold truncate flex items-center gap-1", status === "done" ? "text-muted line-through" : status === "overdue" ? "text-danger" : "text-fg")}>
                          {status === "done" && <Check size={10} className="shrink-0 text-success" strokeWidth={3.5} aria-label="Completed" />}
                          {status === "overdue" && <TriangleAlert size={10} className="shrink-0 text-danger" aria-label="Overdue" />}
                          {fixed && <Lock size={10} className="shrink-0 text-fg-2" aria-label="Fixed appointment" />}
                          {badge && status !== "done" && (badge.attention ? <TriangleAlert size={10} className="shrink-0 text-danger" aria-label={badge.text} /> : <RotateCcw size={10} className="shrink-0 text-warning" aria-label={badge.text} />)}
                          {ev.important && <Star size={10} className="text-warning shrink-0" fill="currentColor" />}
                          {p.occ.recurring && <Repeat size={10} className="text-muted shrink-0" />}
                          {urgent && <Flag size={10} className="shrink-0" style={{ color: PRIORITY_META[task!.priority].color }} fill="currentColor" aria-label={`${PRIORITY_META[task!.priority].label} priority`} />}
                          <span className="truncate">{ev.title}</span>
                          {/* a short block still says when: the time sits beside the title */}
                          {tight && <span className="ml-auto pl-1 shrink-0 font-normal text-fg-2 tabular">{formatTime(p.occ.start, zone, hour12)}</span>}
                        </div>
                        {!tight && <div className="text-fg-2 tabular truncate">{range(p.occ.start, p.occ.end)}</div>}
                        {p.height > 58 && (
                          <div className="text-muted tabular truncate">
                            KE {formatTime(p.occ.start, KENYA_ZONE, hour12)} · TX {formatTime(p.occ.start, texasZone, hour12)}
                          </div>
                        )}
                        {/* zoomed in, a block has room to say more: how long, the checklist, the notes */}
                        {p.height > 78 && (
                          <div className="mt-0.5 flex items-center gap-1.5 text-muted truncate">
                            <span className="tabular">{hoursMinutes(p.occ.end - p.occ.start)}</span>
                            {task && task.subtasks.length > 0 && (
                              <span className="flex items-center gap-1 min-w-0">
                                <span className="h-1 w-10 rounded-full bg-line overflow-hidden shrink-0"><span className="block h-full bg-success" style={{ width: `${(task.subtasks.filter((x) => x.done).length / task.subtasks.length) * 100}%` }} /></span>
                                <span className="tabular">{task.subtasks.filter((x) => x.done).length}/{task.subtasks.length}</span>
                              </span>
                            )}
                          </div>
                        )}
                        {p.height > 104 && (task?.notes || ev.notes) && <div className="mt-0.5 text-muted/90 line-clamp-2 whitespace-pre-line">{(task?.notes || ev.notes).replace(/^Requested: /, "")}</div>}
                        <div onPointerDown={(e) => onPointerDown(e, p.occ, "resize-end")} className="absolute left-0 right-0 bottom-0 h-2 cursor-ns-resize flex items-end justify-center" aria-hidden>
                          <span className="h-[3px] w-6 rounded-full bg-current opacity-0 group-hover/blk:opacity-40 mb-px" />
                        </div>
                      </div>
                    );
                  })}
                  {/* the block being dragged, where it would land */}
                  {ghost && drag && (
                    <div
                      className="cal-ghost absolute left-0.5 right-0.5 z-30 rounded-lg border-2 border-accent px-1.5 py-1 text-[11px] leading-tight pointer-events-none overflow-hidden transition-[top,height] duration-75 ease-out"
                      style={{ top: y(Math.max(ghost.start, d), d), height: Math.max(18, y(Math.min(ghost.end, dayEnd), d) - y(Math.max(ghost.start, d), d) - 2) }}
                    >
                      <div className="font-semibold text-fg truncate">{drag.occ.event.title}</div>
                      <div className="text-accent font-semibold tabular truncate">{range(ghost.start, ghost.end)}{drag.free ? " · exact" : ""}</div>
                    </div>
                  )}
                  {guide != null && (
                    <div className="absolute -left-1 -right-1 z-40 pointer-events-none flex items-center" style={{ top: y(guide, d) - 1 }}>
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-2)]" />
                      <span className="flex-1 border-t-2 border-dashed border-[var(--accent-2)]" />
                      <span className="rounded bg-[var(--accent-2)] text-white text-[9px] font-semibold px-1 tabular">{formatTime(guide, zone, hour12)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** "You are here" between the entries of today. */
function NowRow({ now, zone, hour12 }: { now: number; zone: string; hour12: boolean }) {
  return (
    <div className="cb-now" aria-label={`You are here: ${formatTime(now, zone, hour12)}`}>
      <span className="cal-now-dot h-2 w-2 rounded-full shrink-0" /><span className="cb-now-label tabular">{formatTime(now, zone, hour12)}</span><span className="cb-now-line" />
    </div>
  );
}

interface AgendaProps {
  from: number; zone: string; events: CalendarEvent[]; tasks: Task[]; allTasks: Task[]; categories: Category[]; now: number; hour12: boolean;
  wh: WorkHours; routine: Routine; filtering: boolean; match: (o: Occurrence) => boolean; matchTask: (t: Task) => boolean;
}

/** What is overdue, then day after day as raised cards with the empty spots between them: drop a card in one, or click it to plan something there. */
function AgendaList({ from, zone, events, tasks, allTasks, categories, now, hour12, wh, routine, filtering, match, matchTask }: AgendaProps) {
  const ui = useUI.getState();
  const start = DateTime.fromMillis(from, { zone }).startOf("day");
  const end = start.plus({ days: 30 });
  const byTask = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);
  const colorOf = useCardColor(byTask, categories);
  const minute = Math.floor(now / 60_000);
  const { groups, overdue, occ } = useMemo(() => {
    const occ = expandEvents(events, start.toMillis(), end.toMillis());
    const work = workWindows(start.toMillis(), end.toMillis(), wh);
    const taken = routineBlocks(start.toMillis(), end.toMillis(), routine).filter(TAKES_TIME);
    const shown = occ.filter(match);
    const listed = tasksWithoutCard(tasks.filter(matchTask), shown, zone, now);
    const carded = new Set(shown.map((o) => o.event.taskId));
    const groups = [];
    for (let d = start; d < end; d = d.plus({ days: 1 })) {
      const s0 = d.toMillis();
      const e0 = d.plus({ days: 1 }).toMillis();
      const board = boardDay({ from: s0, to: e0, occ, work, taken, now });
      // an entry that runs past midnight is listed on the day it starts; a search shows only what it found
      const items = board.items.filter((x) => (x.kind === "card" ? x.start >= s0 && match(x.occ) : !filtering));
      const due = tasksForDay(listed, s0, e0);
      if (items.some((x) => x.kind !== "now") || due.length || (!filtering && d.hasSame(DateTime.fromMillis(now, { zone }), "day"))) groups.push({ day: d, items, due, freeMs: board.freeMs, free: board.free, count: items.filter((x) => x.kind === "card").length });
    }
    const times = taskTimes(allTasks, events, now);
    const overdue = allTasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== "done" && times.get(t.id)?.overdue && !carded.has(t.id) && matchTask(t));
    return { groups, overdue, occ };
  }, [events, tasks, allTasks, minute, from, zone, wh, routine, filtering, match, matchTask]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = DateTime.fromMillis(now, { zone });
  const time = (ms: number) => formatTime(ms, zone, hour12);
  const { over, target } = useCardDrop({
    zone, now, occ, dragType: DRAG_TYPE,
    freeOf: (day) => groups.find((g) => g.day.toMillis() === day)?.free ?? [],
    onMove: (o, a, b) => commitMove(o, a, b, zone, hour12),
    onTaskToDay: (id, day) => moveTaskToDay(id, day, zone, hour12),
  });

  const pill = (status: OccStatus) => {
    const c = status === "done" ? "var(--success)" : status === "overdue" ? "var(--danger)" : status === "now" ? "var(--success)" : status === "worked" ? "var(--warning)" : "var(--text-2)";
    return <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0" style={{ color: c, background: `color-mix(in oklab, ${c} 14%, transparent)` }}>{status === "worked" ? "Awaiting completion" : STATUS_LABEL[status]}</span>;
  };

  return (
    <div className="flex-1 min-h-0 scroll-y pr-1 pb-2 flex flex-col gap-3">
      {overdue.length > 0 && (
        <section className="cb-day p-3">
          <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold text-danger mb-2 flex items-center gap-1.5"><TriangleAlert size={12} /> Overdue · {overdue.length}</h3>
          <div className="flex flex-col gap-2">
            {overdue.map((t) => (
              <div key={t.id} className="cb-card !cursor-default flex items-center gap-2.5" style={{ ["--c" as string]: "var(--danger)" }}>
                <button type="button" onClick={() => void confirmComplete(t.id)} aria-label={`Mark “${t.title}” complete`} className="h-4 w-4 shrink-0 rounded-full border border-danger hover:bg-success hover:border-success transition-colors" />
                <button type="button" className="min-w-0 flex-1 text-left text-sm font-medium truncate hover:text-accent" onClick={() => ui.openTask(t.id)}>{t.title}</button>
                <Button size="sm" variant="soft" onClick={() => ui.openReschedule({ kind: "task", id: t.id, title: t.title, at: t.dueAt ?? now, durationMs: (t.estimateMin ?? 30) * MIN, important: t.priority === "critical", taskId: t.id })}>Reschedule</Button>
              </div>
            ))}
          </div>
        </section>
      )}
      {groups.length === 0 && overdue.length === 0 && <p className="text-sm text-muted px-2 py-6 text-center">{filtering ? "Nothing found" : "Nothing scheduled"} in the 30 days from {start.toFormat("d LLL")}.</p>}
      {groups.map((g) => {
        const isToday = g.day.hasSame(today, "day");
        const s0 = g.day.toMillis();
        const past = !isToday && g.day < today;
        const key = `day-${s0}`;
        return (
          <section key={s0} aria-label={g.day.toFormat("cccc d LLLL")} {...target(key, s0, null)} className={cx("cb-day shrink-0 grid grid-cols-[104px_minmax(0,1fr)] gap-3 p-3", isToday && "cb-today", past && "cb-past", over === key && "cb-over")}>
            <div className="pt-0.5">
              <div className={cx("text-[11px] uppercase tracking-[0.12em] font-semibold", isToday ? "text-accent" : "text-fg-2")}>{isToday ? "Today" : g.day.hasSame(today.plus({ days: 1 }), "day") ? "Tomorrow" : g.day.toFormat("cccc")}</div>
              <div className="text-lg font-semibold font-display leading-tight">{g.day.toFormat("d LLL")}</div>
              {!past && <div className={cx("text-[11px] mt-1 font-medium tabular", g.freeMs ? "text-success" : "text-muted")} title="Free working time still ahead on this day, without your routine and what is planned">{g.freeMs ? `${hoursMinutes(g.freeMs)} free` : isToday ? "No free time left" : "No free time"}</div>}
              {g.count > 0 && <div className="text-[11px] text-muted tabular">{g.count} planned</div>}
            </div>
            <div className="flex flex-col gap-2 min-w-0">
              {[...g.items, ...g.due.map((t) => ({ kind: "due" as const, start: t.dueAt!, task: t }))].sort((x, y) => x.start - y.start).map((it) => {
                if (it.kind === "due") return <TaskChip key={it.task.id} task={it.task} now={now} zone={zone} hour12={hour12} />;
                // what is under way carries the marker itself
                if (it.kind === "now") return g.items.some((x) => x.kind === "card" && occStatus(x.occ, x.occ.event.taskId ? byTask.get(x.occ.event.taskId) : undefined, now) === "now") ? null : <NowRow key="now" now={now} zone={zone} hour12={hour12} />;
                if (it.kind === "free") {
                  const k = `slot-${it.start}`;
                  return (
                    <button key={k} type="button" {...target(k, s0, it)} onClick={() => ui.openEvent(null, { startAt: it.start, endAt: Math.min(it.end, it.start + 60 * MIN) })} className={cx("cb-slot shrink-0 text-left", over === k && "cb-over")} title="Drop a card here, or click to plan something in this time">
                      <Plus size={12} className="shrink-0" /><span className="tabular shrink-0 w-[132px]">{time(it.start)} – {time(it.end)}</span><span className="truncate font-semibold">{hoursMinutes(it.end - it.start)} free</span>
                    </button>
                  );
                }
                const o = it.occ;
                const task = o.event.taskId ? byTask.get(o.event.taskId) : undefined;
                const status = occStatus(o, task, now);
                return (
                  <div
                    key={o.event.id + o.start}
                    draggable={status !== "done"}
                    onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ kind: "event", id: o.event.id, start: o.start })); e.dataTransfer.effectAllowed = "move"; }}
                    className={cx("cb-card group shrink-0 flex items-center gap-2.5", (status === "done" || status === "past") && "cb-flat", status === "now" && "cb-live cb-with-here !min-h-[64px]", status === "overdue" && "cb-late")}
                    style={{ ["--c" as string]: colorOf(o) }}
                  >
                    {status === "now" && <Here now={now} start={o.start} end={o.end} label={time(now)} />}
                    <span className="w-[132px] shrink-0 text-[11px] tabular text-fg-2">{time(o.start)} – {time(o.end)}</span>
                    {o.event.fixed ? <Lock size={12} className="shrink-0 text-fg-2" aria-label="Fixed appointment" /> : <CalendarClock size={12} className="shrink-0 text-fg-2" aria-label="Flexible task" />}
                    <button type="button" className={cx("min-w-0 flex-1 text-left text-sm font-semibold truncate hover:text-accent", status === "done" && "line-through text-muted")} onClick={() => ui.openEvent(o.event.id, undefined, o.seriesStart)}>{o.event.title}</button>
                    <span className="text-[11px] tabular text-fg-2 shrink-0">{hoursMinutes(o.event.sched?.record ? (o.event.sched.workedMs ?? 0) : o.end - o.start)}</span>
                    {o.event.sched?.record && status !== "done" ? <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 text-success bg-[color-mix(in_oklab,var(--success)_14%,transparent)]" title="The rest of this task is planned later">Worked</span> : status === "now" ? <HereText now={now} end={o.end} /> : pill(status)}
                    {task && task.status !== "done" && (
                      <button type="button" onClick={() => void confirmComplete(task.id)} title="Mark the task complete" aria-label={`Mark “${task.title}” complete`} className="h-6 w-6 -my-1 shrink-0 rounded-lg flex items-center justify-center text-fg-2 hover:text-success hover:bg-hover opacity-0 group-hover:opacity-100 focus:opacity-100 transition"><Check size={14} /></button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function MonthGrid({ month, zone, events, allEvents, tasks, allTasks, categories, now, hour12, wh, routine, onOpenDay }: { month: number; zone: string; events: CalendarEvent[]; allEvents: CalendarEvent[]; tasks: Task[]; allTasks: Task[]; categories: Category[]; now: number; hour12: boolean; wh: WorkHours; routine: Routine; onOpenDay: (day: number) => void }) {
  const first = DateTime.fromMillis(month, { zone }).startOf("month");
  const gridStart = first.startOf("week");
  const cells = Array.from({ length: 42 }, (_, i) => gridStart.plus({ days: i }));
  const occ = useMemo(() => expandEvents(events, cells[0].toMillis(), cells[41].plus({ days: 1 }).toMillis()), [events, month, zone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [over, setOver] = useState<string | null>(null);
  const byTask = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);
  const colorOf = useCardColor(byTask, categories);
  const minute = Math.floor(now / 60_000);
  /** Free working time of each day, whatever is being searched for. */
  const free = useMemo(() => {
    const [a, b] = [cells[0].toMillis(), cells[41].plus({ days: 1 }).toMillis()];
    const all = expandEvents(allEvents, a, b);
    const work = workWindows(a, b, wh);
    const taken = routineBlocks(a, b, routine).filter(TAKES_TIME);
    return new Map(cells.map((d) => [d.toMillis(), boardDay({ from: d.toMillis(), to: d.plus({ days: 1 }).toMillis(), occ: all, work, taken, now }).freeMs]));
  }, [allEvents, month, zone, wh, routine, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  // as many cards as fit in a day, so none is cut in half
  const gridRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(3);
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const fit = () => setRoom(Math.max(1, Math.floor((el.clientHeight / 6 - 42) / 25)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const ui = useUI.getState();

  const onDrop = async (e: React.DragEvent, day: DateTime) => {
    e.preventDefault();
    setOver(null);
    const raw = e.dataTransfer.getData(DRAG_TYPE);
    if (!raw) return;
    const data = JSON.parse(raw) as { kind: "event" | "task"; id: string; start?: number };
    if (data.kind === "event") {
      const o = occ.find((x) => x.event.id === data.id && x.start === data.start);
      if (!o) return;
      const orig = DateTime.fromMillis(o.start, { zone });
      const start = day.set({ hour: orig.hour, minute: orig.minute }).toMillis();
      await commitMove(o, start, start + (o.end - o.start), zone, hour12);
    } else {
      await moveTaskToDay(data.id, day.toMillis(), zone, hour12);
    }
  };

  return (
    <div className="h-full flex flex-col" style={{ minHeight: 360 }}>
      <div className="grid grid-cols-7 gap-2 shrink-0">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="px-2 pb-1.5 text-[11px] uppercase tracking-[0.12em] font-semibold text-fg-2">{d}</div>
        ))}
      </div>
      <div ref={gridRef} className="grid grid-cols-7 gap-2 flex-1 min-h-0" style={{ gridTemplateRows: "repeat(6, minmax(0, 1fr))" }}>
        {cells.map((day) => {
          const s0 = day.toMillis();
          const e0 = day.plus({ days: 1 }).toMillis();
          const dayOcc = occ.filter((o) => o.start < e0 && o.end > s0);
          const due = tasksForDay(tasks, s0, e0);
          const inMonth = day.month === first.month;
          const isToday = day.hasSame(DateTime.fromMillis(now, { zone }), "day");
          const key = day.toISODate()!;
          const items: ({ k: string; at: number } & ({ task: Task } | { task?: undefined; label: string; fixed: boolean; moved: boolean; color: string; drag: { kind: string; id: string; start: number }; open: () => void }))[] = [
            ...dayOcc.map((o) => ({ k: `e${o.event.id}${o.start}`, at: o.start, label: o.event.title, fixed: o.event.fixed, moved: !!autoBadge(o.event), color: colorOf(o), drag: { kind: "event", id: o.event.id, start: o.start }, open: () => ui.openEvent(o.event.id, undefined, o.seriesStart) })),
            ...due.map((t) => ({ k: `t${t.id}`, at: t.dueAt!, task: t })),
          ].sort((a, b) => a.at - b.at);
          return (
            <div
              key={key}
              onDragOver={(e) => { e.preventDefault(); setOver(key); }}
              onDragLeave={() => setOver((o) => (o === key ? null : o))}
              onDrop={(e) => void onDrop(e, day)}
              onDoubleClick={() => { const st = day.set({ hour: 9 }).toMillis(); ui.openEvent(null, { startAt: st, endAt: st + 3600_000 }); }}
              className={cx("cb-tile p-1.5 flex flex-col gap-1 min-h-0 min-w-0 overflow-hidden", !inMonth && "opacity-45", isToday ? "cb-tile-today" : s0 < now && "cb-tile-past", over === key && "cb-over")}
            >
              <button type="button" onClick={() => onOpenDay(s0)} title={`Open ${day.toFormat("cccc d LLLL")}`} className="flex items-center gap-1 shrink-0 text-left min-w-0">
                <span className={cx("text-xs font-semibold h-5 min-w-5 px-1 flex items-center justify-center rounded-full shrink-0 tabular", isToday ? "cal-today-chip text-white" : "text-fg-2")}>{day.day}</span>
                {free.get(s0)! > 0 && <span className="ml-auto text-[10px] font-medium text-success tabular truncate">{hoursMinutes(free.get(s0)!)} free</span>}
              </button>
              {items.slice(0, items.length > room ? Math.max(0, room - 1) : room).map((it) => it.task ? (
                <TaskChip key={it.k} task={it.task} now={now} zone={zone} hour12={hour12} />
              ) : (
                <button
                  key={it.k}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(it.drag))}
                  onClick={it.open}
                  className="cb-card cb-mini text-left text-[11px] truncate shrink-0"
                  style={{ ["--c" as string]: it.color }}
                  title={`${formatTime(it.at, zone, hour12)} ${it.label} — ${it.fixed ? "fixed appointment" : "flexible"}${it.moved ? ", auto-rescheduled" : ""}`}
                >
                  {it.fixed && <Lock size={9} className="inline mr-1 -mt-0.5 text-fg-2" aria-label="Fixed" />}
                  {it.moved && <RotateCcw size={9} className="inline mr-1 -mt-0.5 text-warning" aria-label="Auto-rescheduled" />}
                  <span className="text-fg-2 tabular mr-1">{formatTime(it.at, zone, hour12)}</span>
                  {it.label}
                </button>
              ))}
              {items.length > room && (
                <button type="button" onClick={() => onOpenDay(s0)} className="text-left text-[10px] text-accent px-1 hover:underline" title="Open this day to see everything">
                  +{items.length - Math.max(0, room - 1)} more
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Kind = "all" | "tasks" | "fixed" | "overdue" | "done";
const KINDS: { id: Kind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "tasks", label: "Tasks" },
  { id: "fixed", label: "Appointments" },
  { id: "overdue", label: "Overdue" },
  { id: "done", label: "Completed" },
];

/** Cards or the hour grid, kept on this PC. */
function useLook(key: string) {
  const [look, setLook] = useState<"cards" | "hours">(() => {
    try {
      return localStorage.getItem(key) === "hours" ? "hours" : "cards";
    } catch {
      return "cards";
    }
  });
  const change = (v: "cards" | "hours") => {
    setLook(v);
    try {
      localStorage.setItem(key, v);
    } catch {
      /* not essential */
    }
  };
  return [look, change] as const;
}

export default function Calendar() {
  const now = useNow();
  const { events, tasks, settings } = useNexus((s) => ({ events: s.events, tasks: s.tasks, settings: s.settings }));
  const [mode, setMode] = useState<Mode>("week");
  const [anchor, setAnchor] = useState(() => Date.now());
  /** The week is shown around the anchor day: three days before it and three after, so today opens in the middle column. */
  const [centred, setCentred] = useState(true);
  const [toNow, setToNow] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  /** Week view normally shows Monday to Sunday; after sliding sideways it shows seven days from the anchor. */
  const [rolling, setRolling] = useState(false);
  // Zoom: null fits the waking day to the window; a number is the height of one hour.
  const [zoom, setZoomState] = useState<number | null>(() => {
    try {
      const v = Number(localStorage.getItem("nexus.cal.zoom"));
      return Number.isFinite(v) && v >= ZOOM_MIN ? Math.min(ZOOM_MAX, v) : null;
    } catch {
      return null;
    }
  });
  const setZoom = (v: number | null) => {
    setZoomState(v);
    try {
      if (v == null) localStorage.removeItem("nexus.cal.zoom");
      else localStorage.setItem("nexus.cal.zoom", String(v));
    } catch {
      /* not essential */
    }
  };
  /** The day and the week as cards, or on the hour grid. */
  const [weekAs, setWeekAs] = useLook("nexus.cal.week");
  const [dayAs, setDayAs] = useLook("nexus.cal.day");
  const cards = (mode === "week" && weekAs === "cards") || (mode === "day" && dayAs === "cards");
  /** Which way the last step went, so the new days slide in from that side. */
  const [dir, setDir] = useState(0);
  const categories = useNexus((s) => s.categories);
  const zone = settings.calendarDisplayZone === "kenya" ? KENYA_ZONE : settings.calendarDisplayZone === "texas" ? settings.texasZone : settings.homeZone;
  const a = DateTime.fromMillis(anchor, { zone });
  const days =
    mode === "day" ? [a.startOf("day").toMillis()] : Array.from({ length: 7 }, (_, i) => (centred ? a.startOf("day").minus({ days: 3 }) : rolling ? a.startOf("day") : a.startOf("week")).plus({ days: i }).toMillis());
  const shiftDays = (n: number) => {
    setDir(n > 0 ? 1 : -1);
    if (mode === "week" && centred) {
      // carry on sliding from the days on screen
      setCentred(false);
      setRolling(true);
      setAnchor(a.startOf("day").minus({ days: 3 }).plus({ days: n }).toMillis());
    } else if (mode === "week" && !rolling) {
      // start sliding from the Monday on screen, so the first step moves by exactly one day
      setRolling(true);
      setAnchor(a.startOf("week").plus({ days: n }).toMillis());
    } else setAnchor((cur) => DateTime.fromMillis(cur, { zone }).plus({ days: n }).toMillis());
  };
  const rangeStart = mode === "month" ? a.startOf("month").startOf("week").toMillis() : days[0];
  const rangeEnd = mode === "month" ? a.endOf("month").endOf("week").toMillis() : DateTime.fromMillis(days[days.length - 1], { zone }).plus({ days: 1 }).toMillis();
  const occ = useMemo(() => expandEvents(events, rangeStart, rangeEnd), [events, rangeStart, rangeEnd]);
  const openTasks = useMemo(() => scheduledTasks(tasks), [tasks]);
  const unscheduled = useMemo(() => unscheduledOpenTasks(tasks).length, [tasks]);
  const wh = useMemo(() => workHours(settings), [settings]);
  const step = (dir: number) => {
    setDir(dir);
    stepAnchor(dir);
  };
  const stepAnchor = (dir: number) => setAnchor((cur) => DateTime.fromMillis(cur, { zone }).plus(mode === "day" ? { days: dir } : mode === "week" ? { weeks: dir } : mode === "month" ? { months: dir } : { days: 14 * dir }).toMillis());
  const label =
    mode === "day" ? a.toFormat("cccc, d LLLL yyyy") : mode === "week" ? `${DateTime.fromMillis(days[0], { zone }).toFormat("d LLL")} – ${DateTime.fromMillis(days[6], { zone }).toFormat("d LLL yyyy")}` : mode === "month" ? a.toFormat("LLLL yyyy") : `From ${a.toFormat("d LLL yyyy")}`;

  // Search and the filter chips: blocks that do not match are dimmed in the grids and left out of the agenda.
  const needle = q.trim().toLowerCase();
  const minute = Math.floor(now / 60_000);
  const byTask = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const match = useMemo(
    () => (o: Occurrence) => {
      const task = o.event.taskId ? byTask.get(o.event.taskId) : undefined;
      if (needle && !`${o.event.title} ${o.event.notes} ${task?.notes ?? ""}`.toLowerCase().includes(needle)) return false;
      if (kind === "all") return true;
      const st = occStatus(o, task, now);
      return kind === "tasks" ? !!o.event.taskId : kind === "fixed" ? o.event.fixed : kind === "overdue" ? st === "overdue" : st === "done";
    },
    [needle, kind, byTask, minute], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const matchTask = useMemo(
    () => (t: Task) => {
      if (needle && !`${t.title} ${t.notes}`.toLowerCase().includes(needle)) return false;
      if (kind === "all" || kind === "tasks") return true;
      const st = taskCalendarState(t, now);
      return kind === "overdue" ? st === "overdue" : kind === "done" ? st === "done" : false;
    },
    [needle, kind, minute], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const foundTasks = useMemo(() => openTasks.filter(matchTask), [openTasks, matchTask]);
  // a task with a card is not listed a second time
  const shownTasks = useMemo(() => tasksWithoutCard(foundTasks, occ.filter(match), zone, now), [foundTasks, occ, match, zone, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtering = !!needle || kind !== "all";
  const hits = useMemo(() => (filtering ? occ.filter(match).length + shownTasks.filter((t) => t.dueAt! >= rangeStart && t.dueAt! < rangeEnd).length : 0), [filtering, occ, match, shownTasks, rangeStart, rangeEnd]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || document.querySelector("[role=dialog]")) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
      if (e.key.toLowerCase() === "t") {
        setRolling(false);
        setCentred(true);
        setAnchor(Date.now());
        setToNow((n) => n + 1);
      }
      if (e.key.toLowerCase() === "d") setMode("day");
      if (e.key.toLowerCase() === "w") setMode("week");
      if (e.key.toLowerCase() === "m") setMode("month");
      if (e.key.toLowerCase() === "a") setMode("agenda");
      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("cal-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const kindLabel = KINDS.find((k) => k.id === kind)!.label;
  const zoneLabel = settings.calendarDisplayZone === "kenya" ? "Kenya EAT" : settings.calendarDisplayZone === "texas" ? `Texas ${zoneAbbr(settings.texasZone, now)}` : settings.homeZone.split("/").pop()!.replace(/_/g, " ");
  const todayPanel = <TodayPanel events={events} allTasks={tasks} now={now} zone={zone} hour12={settings.hour12} wh={wh} routine={settings.routine} />;
  const board = cards && (
    <CardBoard
      solo={mode === "day"}
      days={days} zone={zone} occ={occ} events={events} tasks={mode === "day" ? shownTasks.filter((t) => t.status === "done") : shownTasks} allTasks={tasks} categories={categories} now={now} hour12={settings.hour12} wh={wh} routine={settings.routine} match={match} toNow={toNow}
      dragType={DRAG_TYPE}
      onMove={(o, start, end) => commitMove(o, start, end, zone, settings.hour12)}
      onTaskToDay={(id, day) => moveTaskToDay(id, day, zone, settings.hour12)}
      renderTask={(t) => <TaskChip task={t} now={now} zone={zone} hour12={settings.hour12} />}
    />
  );

  return (
    <div className="h-full flex flex-col gap-2 min-h-0">
      {/* One line: where you are, how you look at it, and three menus for everything else. */}
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-0.5 shrink-0">
          <Button size="sm" variant="ghost" onClick={() => step(-1)} aria-label="Previous" className="!px-1.5"><ChevronLeft size={16} /></Button>
          <Button size="sm" variant="soft" onClick={() => { setRolling(false); setCentred(true); setAnchor(Date.now()); setToNow((n) => n + 1); }} title="Back to today and the current time (T)">Today</Button>
          <Button size="sm" variant="ghost" onClick={() => step(1)} aria-label="Next" className="!px-1.5"><ChevronRight size={16} /></Button>
        </div>
        <DateTimePicker value={anchor} zone={zone} hour12={settings.hour12} withTime={false} onChange={(ms) => ms != null && setAnchor(ms)} ariaLabel="Go to a date" className="!h-8 !border-transparent !bg-transparent hover:!bg-hover font-display font-semibold !text-base min-w-0" format={() => label} />
        <Segmented size="sm" value={mode} onChange={(m) => { setDir(0); setMode(m); }} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "agenda", label: "Agenda" }]} />
        {filtering && <span className="text-[11px] text-muted tabular truncate">{hits} match{hits === 1 ? "" : "es"}</span>}
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <div className={cx("relative transition-[width] duration-200", q || searchOpen ? "w-52" : "w-8")}>
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <Input id="cal-search" placeholder={q || searchOpen ? "Search  ( / )" : ""} value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setSearchOpen(true)} onBlur={() => setSearchOpen(false)} className={cx("!h-8 pl-8", !(q || searchOpen) && "cursor-pointer !pr-0 !border-transparent !bg-transparent hover:!bg-hover")} aria-label="Search the calendar" title="Search the calendar ( / )" />
          </div>
          <ToolMenu label={kind === "all" ? "Filter" : kindLabel} icon={<ListFilter size={14} />} active={kind !== "all"} title="Show only some kinds of entries">
            {(close) => KINDS.map((k) => (
              <MenuItem key={k.id} checked={kind === k.id} onClick={() => { setKind(k.id); close(); }}>{k.label}</MenuItem>
            ))}
          </ToolMenu>
          <ToolMenu label="View" icon={<SlidersHorizontal size={14} />} title={`Time zone (${zoneLabel}), zoom, working hours, routine and the legend`} width={300}>
            {(close) => (
              <>
                <MenuLabel>Times shown in</MenuLabel>
                <Segmented
                  size="sm"
                  value={settings.calendarDisplayZone}
                  onChange={(v) => void nexus().setSetting("calendarDisplayZone", v)}
                  options={[
                    { value: "local", label: settings.homeZone.split("/").pop()!.replace(/_/g, " "), title: `Your scheduling zone: ${settings.homeZone}` },
                    { value: "kenya", label: "Kenya EAT", title: KENYA_ZONE },
                    { value: "texas", label: `Texas ${zoneAbbr(settings.texasZone, now)}`, title: settings.texasZone },
                  ]}
                />
                {(mode === "day" || mode === "week") && (
                  <>
                    <MenuLabel>{mode === "day" ? "Day as" : "Week as"}</MenuLabel>
                    <Segmented size="sm" value={mode === "day" ? dayAs : weekAs} onChange={mode === "day" ? setDayAs : setWeekAs} options={[{ value: "cards", label: "Cards" }, { value: "hours", label: "Hour grid" }]} />
                  </>
                )}
                {(mode === "day" || mode === "week") && !cards && (
                  <>
                    <MenuLabel>Zoom</MenuLabel>
            <div className="flex items-center h-8 rounded-lg border border-line overflow-hidden" role="group" aria-label="Zoom">
              <button type="button" onClick={() => setZoom(Math.max(ZOOM_MIN, Math.round((zoom ?? ROOMY_PX) / 1.25)))} aria-label="Zoom out" title="Zoom out ( − )" className="h-full w-8 flex items-center justify-center text-fg-2 hover:text-accent hover:bg-hover"><ZoomOut size={14} /></button>
              <input type="range" min={ZOOM_MIN} max={ZOOM_MAX} step={2} value={zoom ?? ROOMY_PX} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom level" title="Zoom: drag, Ctrl + wheel over the calendar, or + / −" className="cal-zoom w-24 mx-1" />
              <button type="button" onClick={() => setZoom(Math.min(ZOOM_MAX, Math.round((zoom ?? ROOMY_PX) * 1.25)))} aria-label="Zoom in" title="Zoom in ( + )" className="h-full w-8 flex items-center justify-center text-fg-2 hover:text-accent hover:bg-hover"><ZoomIn size={14} /></button>
              <button type="button" onClick={() => setZoom(null)} aria-pressed={zoom == null} title="Fit the whole waking day in the window ( 0 )" className={cx("h-full px-2.5 text-xs font-medium border-l border-line", zoom == null ? "text-accent bg-[color-mix(in_oklab,var(--accent)_10%,transparent)]" : "text-fg-2 hover:text-fg hover:bg-hover")}>{zoom == null ? "Fit day" : `${Math.round((zoom / ROOMY_PX) * 100)}%`}</button>
            </div>
                  </>
                )}
                <MenuLabel>Set up</MenuLabel>
                <MenuItem icon={<Globe2 size={14} />} onClick={() => { close(); useUI.getState().openTimeHours(true); }}>Time zone & working hours</MenuItem>
                <MenuItem icon={<CalendarClock size={14} />} onClick={() => { close(); useUI.getState().openRoutine(true); }}>Daily routine</MenuItem>
                <MenuLabel>Legend</MenuLabel>
                <Legend />
                <p className="text-[11px] text-muted leading-snug mt-1">{cards ? <>Times in <b>{zone}</b>. Drag a card into a free slot, or onto another day: it keeps its time of day, or takes the first free slot. Click a card to open it.</> : <>Times in <b>{zone}</b>; lit bands are your working hours. Drag a block to move it; drag its top or bottom edge to change its length (hold <b>Alt</b> for exact minutes, Esc cancels). Ctrl + wheel zooms.</>} Keys: T today, D/W/M views, ←/→ step, / search.</p>
                {unscheduled > 0 && (
                  <button type="button" onClick={() => useUI.getState().setView("tasks")} className="text-[11px] text-accent hover:underline text-left mt-1">
                    {unscheduled} task{unscheduled === 1 ? "" : "s"} without a date {unscheduled === 1 ? "is" : "are"} in the To-Do list →
                  </button>
                )}
              </>
            )}
          </ToolMenu>
          <ToolMenu label="Plan" icon={<Wand2 size={14} />} title="Auto-plan, reschedule everything, or describe a schedule to the AI">
            {(close) => (
              <>
                <MenuItem icon={<Wand2 size={14} />} onClick={() => { close(); useUI.getState().openAutoPlan(true); }} hint="Fit open tasks into free working time">Auto-plan</MenuItem>
                <MenuItem icon={<CalendarClock size={14} />} onClick={() => { close(); useUI.getState().openRescheduleAll(true); }} hint="Move every open task to a later date or time">Reschedule all</MenuItem>
                <div className="pt-1" onClick={close}><AiScheduleButton size="sm" /></div>
              </>
            )}
          </ToolMenu>
          <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => useUI.getState().openEvent(null)}>New</Button>
        </div>
      </div>
      {/* Changing view tips the new one into place; stepping through time slides it in from the side it came from. */}
      <motion.div
        key={`${mode}-${rangeStart}`}
        initial={dir ? { opacity: 0, x: dir * 46, rotateY: dir * -5, scale: 0.985 } : { opacity: 0, y: 14, rotateX: 7, scale: 0.985 }}
        animate={{ opacity: 1, x: 0, y: 0, rotateX: 0, rotateY: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 30, mass: 0.7 }}
        style={{ transformPerspective: 1400, transformOrigin: "50% 0%" }}
        className="flex-1 min-h-0"
      >
      {mode === "month" ? (
        <MonthGrid month={anchor} zone={zone} events={filtering ? events.filter((e) => expandEvents([e], rangeStart, rangeEnd).some(match)) : events} allEvents={events} tasks={shownTasks} allTasks={tasks} categories={categories} now={now} hour12={settings.hour12} wh={wh} routine={settings.routine} onOpenDay={(d) => { setAnchor(d); setMode("day"); }} />
      ) : mode === "agenda" ? (
        <div className="h-full min-h-0 flex flex-col gap-3">
          {todayPanel}
          <AgendaList from={anchor} zone={zone} events={events} tasks={foundTasks} allTasks={tasks} categories={categories} now={now} hour12={settings.hour12} wh={wh} routine={settings.routine} filtering={filtering} match={match} matchTask={matchTask} />
        </div>
      ) : cards && mode === "week" ? board : (
        <div className={cx("h-full min-h-0 grid gap-4", mode === "day" && "grid-cols-[minmax(0,1fr)_minmax(270px,340px)] xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]")}>
          <div className="min-w-0 min-h-0">
            {/* beside the day, tasks without a time are in the side column */}
            {cards ? board : (
              <TimeGrid days={days} zone={zone} occ={occ} tasks={mode === "day" ? shownTasks.filter((t) => t.status === "done") : shownTasks} allTasks={tasks} now={now} hour12={settings.hour12} texasZone={settings.texasZone} match={match} onStep={step} wh={wh} routine={settings.routine} zoom={zoom} onZoom={setZoom} onShiftDays={shiftDays} categories={categories} toNow={toNow} />
            )}
          </div>
          {mode === "day" && <DaySide day={days[0]} events={events} allTasks={tasks} now={now} zone={zone} hour12={settings.hour12} wh={wh} routine={settings.routine} matchTask={matchTask} />}
        </div>
      )}
      </motion.div>
    </div>
  );
}
