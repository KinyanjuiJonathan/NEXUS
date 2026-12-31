import { useMemo } from "react";
import { DateTime } from "luxon";
import { CalendarPlus, Flag } from "lucide-react";
import type { CalendarEvent, Occurrence, Task } from "@/data/types";
import { nexus } from "@/store";
import { useUI } from "@/store/ui";
import { boardDay } from "@/lib/cardBoard";
import { occStatus } from "@/lib/calendarSnap";
import { isHighPriority } from "@/lib/calendarTasks";
import { hoursMinutes } from "@/lib/countdown";
import { expandEvents } from "@/lib/schedule";
import { scoreTask } from "@/lib/assistant";
import { routineBlocks, type Routine } from "@/lib/routine";
import { formatTime } from "@/lib/time";
import { workWindows, type WorkHours } from "@/lib/workPlan";
import { TAKES_TIME, TodayPanel, nextDay } from "./CardBoard";
import { PRIORITY_META } from "./meta";

const MIN = 60_000;

/** Beside the hours of one day: now and next, how the day is filled, and the tasks that still need a time. 1.1.75. */
export function DaySide({ day, events, allTasks, now, zone, hour12, wh, routine, matchTask }: { day: number; events: CalendarEvent[]; allTasks: Task[]; now: number; zone: string; hour12: boolean; wh: WorkHours; routine: Routine; matchTask: (t: Task) => boolean }) {
  const minute = Math.floor(now / MIN);
  const end = nextDay(day, zone);
  const date = DateTime.fromMillis(day, { zone });
  const isToday = now >= day && now < end;
  const byTask = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);
  const d = useMemo(() => {
    const occ = expandEvents(events, day, end);
    const taken = routineBlocks(day, end, routine).filter(TAKES_TIME);
    const board = boardDay({ from: day, to: end, occ, work: workWindows(day, end, wh), taken, now });
    const len = (o: Occurrence) => Math.min(o.end, end) - Math.max(o.start, day);
    let done = 0;
    let ahead = 0;
    for (const o of occ) {
      if (o.event.sched?.record) done += o.event.sched.workedMs ?? 0;
      else if (occStatus(o, o.event.taskId ? byTask.get(o.event.taskId) : undefined, now) === "done") done += len(o);
      else ahead += len(o);
    }
    return { free: board.free, freeMs: board.freeMs, done, ahead };
  }, [events, day, end, routine, wh, byTask, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const waiting = useMemo(() => {
    const planned = new Set(events.filter((e) => !e.deletedAt && e.taskId && !e.sched?.record && (e.recurrence || e.endAt > now)).map((e) => e.taskId));
    const due = (t: Task) => Number(t.dueAt != null && t.dueAt >= day && t.dueAt < end);
    return allTasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== "done" && !planned.has(t.id) && matchTask(t)).sort((a, b) => due(b) - due(a) || scoreTask(b, now) - scoreTask(a, now));
  }, [allTasks, events, day, end, matchTask, minute]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = Math.max(1, d.done + d.ahead + d.freeMs);
  const parts = [
    { label: "Done", ms: d.done, color: "var(--success)" },
    { label: "Planned", ms: d.ahead, color: "var(--accent)" },
    { label: "Free", ms: d.freeMs, color: "color-mix(in oklab, var(--text) 22%, transparent)" },
  ];
  const length = (t: Task) => Math.max(15, t.estimateMin ?? 30) * MIN;
  const slotFor = (t: Task) => d.free.find((g) => g.end - g.start >= length(t)) ?? null;
  const plan = (t: Task) => {
    const g = slotFor(t);
    if (!g) return;
    void nexus().addEvent({ title: t.title, startAt: g.start, endAt: g.start + length(t), taskId: t.id, tz: zone, fixed: false, reminders: [], sched: { origin: "user", moves: 0 } });
  };

  return (
    <aside className="min-w-0 min-h-0 flex flex-col gap-3 overflow-y-auto scroll-y pr-1 pb-2" aria-label="About this day">
      <TodayPanel events={events} allTasks={allTasks} now={now} zone={zone} hour12={hour12} wh={wh} routine={routine} stacked />
      <section className="cb-panel shrink-0" aria-label="How the day is filled">
        <p className="cb-eyebrow">{isToday ? "Today" : date.toFormat("cccc d LLL")} at a glance</p>
        <div className="mt-2.5 h-2.5 rounded-full overflow-hidden flex gap-0.5 bg-black/20" aria-hidden>
          {parts.map((x) => x.ms > 0 && <span key={x.label} style={{ width: `${(x.ms / total) * 100}%`, background: x.color }} />)}
        </div>
        <dl className="mt-2.5 grid grid-cols-3 gap-2">
          {parts.map((x) => (
            <div key={x.label} className="min-w-0">
              <dt className="flex items-center gap-1.5 text-[11px] text-fg-2"><span className="h-2 w-2 rounded-full shrink-0" style={{ background: x.color }} />{x.label}</dt>
              <dd className="text-[14px] font-semibold tabular truncate">{x.ms >= MIN ? hoursMinutes(x.ms) : "–"}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="cb-panel shrink-0" aria-label="Tasks without a time">
        <p className="cb-eyebrow">Tasks without a time{waiting.length > 0 && ` · ${waiting.length}`}</p>
        {waiting.length === 0 && <p className="text-[13px] text-muted mt-1.5">Every open task has its time.</p>}
        <ul className="mt-1.5 flex flex-col">
          {waiting.slice(0, 12).map((t) => {
            const g = slotFor(t);
            return (
              <li key={t.id} className="flex items-center gap-2 py-1 min-w-0">
                {isHighPriority(t) && <Flag size={12} className="shrink-0" style={{ color: PRIORITY_META[t.priority].color }} fill="currentColor" aria-label={`${PRIORITY_META[t.priority].label} priority`} />}
                <button type="button" onClick={() => useUI.getState().openTask(t.id)} className="min-w-0 flex-1 text-left text-[13px] font-medium truncate hover:text-accent" title={t.title}>{t.title}</button>
                <span className="text-[11px] text-fg-2 tabular shrink-0">{hoursMinutes(length(t))}</span>
                <button type="button" disabled={!g} onClick={() => plan(t)} className="cb-btn shrink-0 disabled:opacity-40" title={g ? `Plan it at ${formatTime(g.start, zone, hour12)}, the first free time it fits in` : "No free time on this day is long enough"} aria-label={`Plan “${t.title}” on this day`}>
                  <CalendarPlus size={12} />{g ? formatTime(g.start, zone, hour12) : "No room"}
                </button>
              </li>
            );
          })}
        </ul>
        {waiting.length > 12 && <button type="button" onClick={() => useUI.getState().setView("tasks")} className="text-[11px] text-accent hover:underline mt-1">+{waiting.length - 12} more in Tasks</button>}
      </section>
    </aside>
  );
}
