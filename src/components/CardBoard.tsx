import { useEffect, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import { Check, CheckCircle2, Clock3, Flag, Lock, Plus, Repeat, RotateCcw, Star, TriangleAlert } from "lucide-react";
import type { CalendarEvent, Category, Occurrence, Task } from "@/data/types";
import { nexus } from "@/store";
import { useUI } from "@/store/ui";
import { hoursMinutes } from "@/lib/countdown";
import { boardDay, dropTime } from "@/lib/cardBoard";
import { occStatus } from "@/lib/calendarSnap";
import { isHighPriority, tasksForDay } from "@/lib/calendarTasks";
import { expandEvents, type Interval } from "@/lib/schedule";
import { routineBlocks, type Routine, type RoutineBlock } from "@/lib/routine";
import { autoBadge } from "@/lib/smart/format";
import { formatTime } from "@/lib/time";
import { workWindows, type WorkHours } from "@/lib/workPlan";
import { routineStyle } from "./Routine";
import { confirmComplete } from "./complete";
import { PRIORITY_META } from "./meta";
import { cx } from "./ui";

interface Props {
  days: number[];
  zone: string;
  occ: Occurrence[];
  events: CalendarEvent[];
  tasks: Task[];
  allTasks: Task[];
  categories: Category[];
  now: number;
  hour12: boolean;
  wh: WorkHours;
  routine: Routine;
  match: (o: Occurrence) => boolean;
  /** Raised to bring the current time back into view ("Today"). */
  toNow: number;
  dragType: string;
  onMove: (o: Occurrence, start: number, end: number) => Promise<void>;
  onTaskToDay: (taskId: string, day: number) => Promise<void>;
  renderTask: (t: Task) => React.ReactNode;
}

/** Parts of the routine shown between the cards. Breaks are a guide only, and the night has no cards. */
const SHOWN: ReadonlySet<RoutineBlock["kind"]> = new Set(["exercise", "breakfast", "admin", "lunch", "gym", "own"]);
export const TAKES_TIME = (b: RoutineBlock) => b.kind !== "work" && b.kind !== "open" && b.kind !== "break";
export const nextDay = (d: number, zone: string) => DateTime.fromMillis(d, { zone }).plus({ days: 1 }).toMillis();

interface DropOptions {
  zone: string;
  now: number;
  occ: Occurrence[];
  freeOf: (day: number) => Interval[];
  dragType: string;
  onMove: (o: Occurrence, start: number, end: number) => Promise<void>;
  onTaskToDay: (taskId: string, day: number) => Promise<void>;
}

/** Dropping a card into a free slot, or anywhere on a day. `over` is the key of what the card hangs over. */
export function useCardDrop(x: DropOptions) {
  const [over, setOver] = useState<string | null>(null);
  const drop = async (e: React.DragEvent, day: number, slot: Interval | null) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    const raw = e.dataTransfer.getData(x.dragType);
    if (!raw) return;
    const data = JSON.parse(raw) as { kind: "event" | "task"; id: string; start?: number };
    if (data.kind === "task") return void (await x.onTaskToDay(data.id, day));
    const o = x.occ.find((y) => y.event.id === data.id && y.start === data.start);
    if (!o) return;
    const dur = o.end - o.start;
    const orig = DateTime.fromMillis(o.start, { zone: x.zone });
    const sameTime = DateTime.fromMillis(day, { zone: x.zone }).set({ hour: orig.hour, minute: orig.minute }).toMillis();
    // dropped back on its own day: it stays, unless it was dropped into a slot
    if (!slot && sameTime === o.start) return;
    const others = x.occ.filter((y) => y !== o && y.start < nextDay(day, x.zone) && y.end > day);
    const start = slot ? slot.start : dropTime({ sameTime, durationMs: dur, others, free: x.freeOf(day), now: x.now });
    await x.onMove(o, start, start + dur);
  };
  const target = (key: string, day: number, slot: Interval | null) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(x.dragType)) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(key);
    },
    onDragLeave: () => setOver((k) => (k === key ? null : k)),
    onDrop: (e: React.DragEvent) => void drop(e, day, slot),
  });
  return { over, target };
}

/** A card's colour: its task's category, its own, or that of its kind. */
export function useCardColor(byTask: Map<string, Task>, categories: Category[]) {
  const catColor = useMemo(() => new Map(categories.map((c) => [c.id, c.color])), [categories]);
  return (o: Occurrence) => {
    const t = o.event.taskId ? byTask.get(o.event.taskId) : undefined;
    return (t && catColor.get(t.categoryId)) ?? o.event.color ?? (o.event.important ? "#f59e0b" : "var(--accent-2)");
  };
}

type PanelProps = Pick<Props, "events" | "allTasks" | "now" | "zone" | "hour12" | "wh" | "routine">;

/** Now, next and the free time left today, whichever days are on screen. */
export function TodayPanel(p: PanelProps & { /** Beside the day: Now and Next, without the free time, which the day at a glance has. */ stacked?: boolean }) {
  const { zone, now, hour12 } = p;
  const ui = useUI.getState();
  const minute = Math.floor(now / 60_000);
  const byTask = useMemo(() => new Map(p.allTasks.map((t) => [t.id, t])), [p.allTasks]);
  const today = DateTime.fromMillis(now, { zone }).startOf("day").toMillis();
  const time = (ms: number) => formatTime(ms, zone, hour12);
  const open = (o: Occurrence) => ui.openEvent(o.event.id, undefined, o.seriesStart);
  const head = useMemo(() => {
    const end = nextDay(today, zone);
    const near = expandEvents(p.events, today, nextDay(end, zone)).filter((o) => occStatus(o, o.event.taskId ? byTask.get(o.event.taskId) : undefined, now) !== "done");
    const free = boardDay({ from: today, to: end, occ: near, work: workWindows(today, end, p.wh), taken: routineBlocks(today, end, p.routine).filter(TAKES_TIME), now });
    return {
      running: near.filter((o) => o.start <= now && o.end > now).slice(0, 2),
      next: near.filter((o) => o.start > now).sort((a, b) => a.start - b.start)[0] ?? null,
      freeMs: free.freeMs,
      gaps: free.free,
      routine: routineBlocks(today, end, p.routine).find((b) => TAKES_TIME(b) && b.start <= now && b.end > now) ?? null,
    };
  }, [p.events, p.wh, p.routine, byTask, today, zone, minute]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextTask = head.next?.event.taskId ? byTask.get(head.next.event.taskId) : undefined;
  return (
      <div className={cx("grid gap-3 shrink-0", p.stacked ? "grid-cols-2" : "grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)]")}>
        <section className={cx("cb-panel", p.stacked && head.running.length > 1 && "col-span-2")} aria-label="Now">
          <p className="cb-eyebrow text-accent"><span className="cal-now-dot h-1.5 w-1.5 rounded-full" />Now · {time(now)}</p>
          {head.running.length === 0 && <p className="text-[15px] font-semibold mt-1 truncate">{head.routine ? `${head.routine.label} until ${time(head.routine.end)}` : head.next ? `Free until ${time(head.next.start)}` : "Nothing planned"}</p>}
          <div className={cx("grid gap-4", head.running.length > 1 && "grid-cols-2")}>
            {head.running.map((o) => {
              const task = o.event.taskId ? byTask.get(o.event.taskId) : undefined;
              return (
                <div key={o.event.id} className="min-w-0 mt-1">
                  <button type="button" onClick={() => open(o)} className="block w-full text-left text-[15px] font-semibold truncate hover:text-accent" title={o.event.title}>{o.event.title}</button>
                  <div className="flex items-center gap-2 mt-1.5">
                    <div className="h-1.5 flex-1 min-w-6 rounded-full bg-line overflow-hidden"><div className="h-full rounded-full bg-accent" style={{ width: `${((now - o.start) / (o.end - o.start)) * 100}%` }} /></div>
                    <span className="text-[11px] text-fg-2 tabular whitespace-nowrap">{hoursMinutes(o.end - now)} left</span>
                    {task && <button type="button" className="cb-btn" onClick={() => void confirmComplete(task.id)} title="Mark complete" aria-label={`Mark “${task.title}” complete`}><CheckCircle2 size={12} />{head.running.length < 2 && "Done"}</button>}
                    {task && <button type="button" className="cb-btn" onClick={() => ui.openPostpone(task.id)} title="Postpone" aria-label={`Postpone “${task.title}”`}><Clock3 size={12} />{head.running.length < 2 && "Postpone"}</button>}
                    {!task && o.event.important && <button type="button" className="cb-btn" onClick={() => void nexus().setAppointmentDone(o.event.id, true)}><CheckCircle2 size={12} />Done</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <section className={cx("cb-panel", p.stacked && head.running.length > 1 && "col-span-2")} aria-label="Next">
          <p className="cb-eyebrow">Next</p>
          {head.next ? (
            <button type="button" onClick={() => open(head.next!)} className="block w-full text-left min-w-0 group" title={head.next.event.title}>
              <span className="flex items-center gap-1.5 mt-1 min-w-0"><span className="text-[15px] font-semibold truncate group-hover:text-accent">{head.next.event.title}</span>{head.next.event.fixed && <Lock size={12} className="shrink-0 text-fg-2" aria-label="Fixed appointment" />}</span>
              <span className="block text-[11px] text-fg-2 tabular mt-1 truncate">{head.next.start >= nextDay(today, zone) ? "Tomorrow, " : ""}{time(head.next.start)} · in {hoursMinutes(Math.max(60_000, head.next.start - now))}{nextTask ? "" : " · appointment"}</span>
            </button>
          ) : <p className="text-[13px] text-muted mt-1.5">Nothing until the day after tomorrow</p>}
        </section>
        {!p.stacked && <section className="cb-panel" aria-label="Free time left today">
          <p className="cb-eyebrow">Free time left today</p>
          <p className="text-[19px] leading-tight font-semibold font-display tabular text-success mt-1">{head.freeMs ? hoursMinutes(head.freeMs) : "None"}</p>
          <p className="text-[11px] text-fg-2 truncate tabular">{head.gaps[0] ? `From ${time(head.gaps[0].start)}, in your working hours` : "In your working hours"}</p>
        </section>}
      </div>
  );
}

/** The week as a board of raised cards: today lifted out in the middle, the present moment marked on it. 1.1.72. */
export function CardBoard(p: Props) {
  const { days, zone, now, hour12 } = p;
  const ui = useUI.getState();
  const minute = Math.floor(now / 60_000);
  const byTask = useMemo(() => new Map(p.allTasks.map((t) => [t.id, t])), [p.allTasks]);
  const colorOf = useCardColor(byTask, p.categories);
  const today = DateTime.fromMillis(now, { zone }).startOf("day").toMillis();

  const from = days[0];
  const to = nextDay(days[days.length - 1], zone);
  const personal = useMemo(() => routineBlocks(from, to, p.routine).filter(TAKES_TIME), [from, to, p.routine]);
  const work = useMemo(() => workWindows(from, to, p.wh), [from, to, p.wh]);
  const board = useMemo(
    () => days.map((d) => ({ day: d, ...boardDay({ from: d, to: nextDay(d, zone), occ: p.occ, work, taken: personal, now }) })),
    [days.join(), zone, p.occ, work, personal, minute], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const time = (ms: number) => formatTime(ms, zone, hour12);
  const { over, target } = useCardDrop({ zone, now, occ: p.occ, freeOf: (day) => board.find((b) => b.day === day)?.free ?? [], dragType: p.dragType, onMove: p.onMove, onTaskToDay: p.onTaskToDay });
  const open = (o: Occurrence) => ui.openEvent(o.event.id, undefined, o.seriesStart);

  // ---- the marker stays in view
  const nowRef = useRef<HTMLDivElement>(null);
  const todayRef = useRef<HTMLDivElement>(null);
  const onScreen = days.includes(today);
  useEffect(() => {
    const col = todayRef.current;
    const mark = nowRef.current;
    if (!col || !mark) return;
    col.scrollTop = Math.max(0, mark.offsetTop - col.clientHeight * 0.4);
    col.parentElement?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [onScreen, from, p.toNow]);

  const card = (o: Occurrence, isToday: boolean) => {
    const ev = o.event;
    const task = ev.taskId ? byTask.get(ev.taskId) : undefined;
    const status = occStatus(o, task, now);
    const badge = autoBadge(ev);
    const live = status === "now";
    const flat = status === "done" || status === "past";
    const label = { done: "completed", overdue: "overdue", worked: ev.sched?.record ? "worked; the rest is planned later" : "time clocked, not marked complete", now: "under way", past: "past", upcoming: "upcoming" }[status];
    const range = `${time(o.start)} – ${time(o.end)}`;
    return (
      <div
        key={ev.id + o.start}
        role="button"
        tabIndex={0}
        draggable={status !== "done"}
        aria-label={`${ev.title}, ${range}, ${label}`}
        title={`${ev.title}\n${range} · ${hoursMinutes(o.end - o.start)} · ${label}\n${ev.fixed ? "Fixed: it is moved only by you" : "Flexible: NEXUS may re-plan it"}\nClick to open · drag it to another slot or day`}
        onClick={() => open(o)}
        onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && open(o)}
        onDragStart={(e) => {
          e.dataTransfer.setData(p.dragType, JSON.stringify({ kind: "event", id: ev.id, start: o.start }));
          e.dataTransfer.effectAllowed = "move";
        }}
        className={cx("cb-card group/card shrink-0", flat && "cb-flat", live && "cb-live", status === "overdue" && "cb-late", !p.match(o) && "!opacity-20")}
        style={{ ["--c" as string]: colorOf(o) }}
      >
        <div className="flex items-start gap-1.5 min-w-0">
          <span className={cx("min-w-0 flex-1 font-semibold leading-snug line-clamp-2 break-words", isToday ? "text-[13.5px]" : "text-[12px]", status === "done" && "line-through text-muted")}>{ev.title}</span>
          <span className="flex items-center gap-1 shrink-0 pt-0.5">
            {status === "done" && <Check size={12} className="text-success" strokeWidth={3.5} aria-label="Completed" />}
            {status === "overdue" && <TriangleAlert size={12} className="text-danger" aria-label="Overdue" />}
            {badge && !flat && <RotateCcw size={11} className={badge.attention ? "text-danger" : "text-warning"} aria-label={badge.text} />}
            {ev.important && <Star size={11} className="text-warning" fill="currentColor" aria-label="Important" />}
            {o.recurring && <Repeat size={11} className="text-fg-2" aria-label="Repeats" />}
            {task && isHighPriority(task) && status !== "done" && <Flag size={11} style={{ color: PRIORITY_META[task.priority].color }} fill="currentColor" aria-label={`${PRIORITY_META[task.priority].label} priority`} />}
            {ev.fixed && <Lock size={11} className="text-fg-2" aria-label="Fixed appointment" />}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-fg-2 tabular mt-0.5">
          <span className="truncate">{isToday ? range : time(o.start)}</span>
          <span className="ml-auto shrink-0">{ev.sched?.record ? `${hoursMinutes(ev.sched.workedMs ?? 0)} worked` : hoursMinutes(o.end - o.start)}</span>
          {task && task.status !== "done" && isToday && (
            <button type="button" onClick={(e) => { e.stopPropagation(); void confirmComplete(task.id); }} aria-label={`Mark “${task.title}” complete`} title="Mark complete" className="shrink-0 h-5 w-5 -my-1 rounded-full border border-current flex items-center justify-center hover:bg-success hover:border-success hover:text-white transition-colors"><Check size={11} strokeWidth={3} /></button>
          )}
        </div>
        {live && <div className="mt-2 h-1.5 rounded-full bg-black/25 overflow-hidden"><div className="h-full rounded-full bg-accent" style={{ width: `${((now - o.start) / (o.end - o.start)) * 100}%` }} /></div>}
      </div>
    );
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3">
      <TodayPanel events={p.events} allTasks={p.allTasks} now={now} zone={zone} hour12={hour12} wh={p.wh} routine={p.routine} />

      {/* the days */}
      <div className="flex-1 min-h-0 overflow-x-auto scroll-x pb-1">
        <div className="h-full grid gap-2.5" style={{ gridTemplateColumns: days.map((d) => (d === today ? "minmax(270px, 2.1fr)" : "minmax(132px, 1fr)")).join(" ") }}>
          {board.map((b) => {
            const dt = DateTime.fromMillis(b.day, { zone });
            const end = nextDay(b.day, zone);
            const isToday = b.day === today;
            const past = b.day < today;
            const due = tasksForDay(p.tasks, b.day, end);
            const routine = personal.filter((r) => SHOWN.has(r.kind) && r.start >= b.day && r.start < end && (isToday || r.kind === "gym" || r.kind === "lunch" || r.own?.place === "time"));
            // the routine's rows go between the cards, in order of time
            const rows: { at: number; el: React.ReactNode }[] = routine.map((r) => ({
              at: r.start,
              el: <div key={(r.own?.id ?? r.kind) + r.start} className={cx("cb-routine shrink-0", (past || r.end <= now) && "opacity-50")} title={`${r.label} · ${time(r.start)} – ${time(r.end)}`} style={{ ["--c" as string]: routineStyle(r).color }}>{isToday && <span className="shrink-0">{routineStyle(r).icon}</span>}<span className="truncate">{r.label}</span><span className="ml-auto tabular shrink-0">{time(r.start)}</span></div>,
            }));
            // a due task without a card of its own, at its time
            for (const t of due) rows.push({ at: t.dueAt!, el: <div key={t.id} className="flex flex-col min-w-0 shrink-0">{p.renderTask(t)}</div> });
            for (const i of b.items) {
              const key = `${b.day}-${i.start}`;
              if (i.kind === "card") rows.push({ at: i.start, el: card(i.occ, isToday) });
              else if (i.kind === "now") rows.push({ at: i.start, el: <div key="now" ref={nowRef} role="status" aria-label={`You are here: ${time(now)}`} className="cb-now shrink-0"><span className="cal-now-dot h-2 w-2 rounded-full shrink-0" /><span className="cb-now-label tabular">{time(now)}</span><span className="text-[10px] font-semibold text-danger whitespace-nowrap">You are here</span><span className="cb-now-line" /></div> });
              else if (isToday)
                rows.push({
                  at: i.start,
                  el: (
                    <button key={key} type="button" {...target(key, b.day, i)} onClick={() => ui.openEvent(null, { startAt: i.start, endAt: Math.min(i.end, i.start + 60 * 60_000) })} className={cx("cb-slot shrink-0", over === key && "cb-over")} title={`${time(i.start)} – ${time(i.end)}\nDrop a card here, or click to add something`}>
                      <Plus size={12} /><span className="truncate">{hoursMinutes(i.end - i.start)} free. Drop a card here</span><span className="ml-auto tabular shrink-0 opacity-80">{time(i.start)}</span>
                    </button>
                  ),
                });
            }
            const dayKey = `day-${b.day}`;
            return (
              <section key={b.day} aria-label={dt.toFormat("cccc d LLLL")} {...target(dayKey, b.day, null)} className={cx("cb-day min-h-0 flex flex-col", isToday && "cb-today", past && "cb-past", over === dayKey && "cb-over")}>
                <header className="flex items-center gap-2 px-2.5 pt-2.5 pb-2 shrink-0">
                  <span className={cx("text-[11px] uppercase tracking-[0.12em] font-semibold", isToday ? "text-accent" : "text-fg-2")}>{isToday ? "Today" : dt.toFormat("ccc")}</span>
                  <span className={cx("h-6 min-w-6 px-1.5 rounded-full flex items-center justify-center text-[14px] font-semibold font-display leading-none tabular", isToday && "cal-today-chip text-white")}>{dt.toFormat("d")}</span>
                  {isToday && <span className="ml-auto text-[11px] text-fg-2 truncate">{dt.toFormat("cccc")}</span>}
                </header>
                <div ref={isToday ? todayRef : undefined} className="relative flex-1 min-h-0 overflow-y-auto scroll-y px-2 pb-2.5 flex flex-col gap-2">
                  {rows.sort((x, y) => x.at - y.at).map((r) => r.el)}
                </div>
                {!isToday && !past && (
                  <button type="button" onClick={() => { const g = b.free[0]; const start = g?.start ?? dt.set({ hour: 9 }).toMillis(); ui.openEvent(null, { startAt: start, endAt: start + 60 * 60_000 }); }} className="cb-slot !px-1.5 m-2 mt-0 shrink-0 justify-center" title="Drop a card here: it keeps its time of day, or takes the first free slot. Click to add something.">
                    <span className="truncate">{b.freeMs ? `${hoursMinutes(b.freeMs)} free` : "No free time"}</span>
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
