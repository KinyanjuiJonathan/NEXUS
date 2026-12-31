import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import { CalendarArrowUp, CalendarDays, CalendarPlus, Lock, Repeat, Sun, Sunrise } from "lucide-react";
import { useNexus, nexus } from "@/store";
import { useUI } from "@/store/ui";
import { heldBlock, type PostponeTo } from "@/lib/smart/postpone";
import { hadItsTurn, willArchive } from "@/lib/staleTasks";
import { nextOccurrence } from "@/lib/recurrence";
import { hoursMinutes } from "@/lib/countdown";
import { formatTime, formatWithZone } from "@/lib/time";
import { Button, Modal, Select, cx } from "./ui";
import { DateTimePicker } from "./DatePicker";

/** Put a task off: each choice shows the time it would really get. */
export function PostponeDialog() {
  const id = useUI((s) => s.postpone);
  const close = () => useUI.getState().openPostpone(null);
  const { task, events, settings } = useNexus((s) => ({ task: s.tasks.find((t) => t.id === id), events: s.events, settings: s.settings }));
  const [at, setAt] = useState<number | null>(null);
  const [keep, setKeep] = useState(false);
  /** Minutes still needed, when the user changed them. */
  const [need, setNeed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const zone = settings.homeZone;

  useEffect(() => {
    if (!id) return;
    setAt(null);
    setKeep(false);
    setNeed(null);
    setBusy(false);
  }, [id]);

  if (!id || !task) return null;
  const now = Date.now();
  const when = (ms: number) => formatWithZone(ms, zone, settings.hour12);
  const held = heldBlock(id, events, now);
  const needMs = need == null ? undefined : need * 60_000;
  // work already done on it stays on the calendar: this is "go on another day", not putting off
  const sample = task.recurrence || held ? null : nexus().postponePlan(id, { mode: "tomorrow" });
  const worked = sample?.worked ?? null;
  const left = sample ? Math.round((sample.to.end - sample.to.start) / 60_000) : 30;
  const go = async (target: PostponeTo) => {
    setBusy(true);
    try {
      if (await nexus().postponeTask(id, target, keep, needMs)) close();
    } finally {
      setBusy(false);
    }
  };

  const isSunday = DateTime.fromMillis(now, { zone }).weekday === 7;
  const choices: { target: PostponeTo; label: string; icon: React.ReactNode; none: string }[] = [
    { target: { mode: "later" }, label: "Later today", icon: <Sun size={16} />, none: "No free time left today" },
    { target: { mode: "tomorrow" }, label: "Tomorrow", icon: <Sunrise size={16} />, none: "No free time" },
    // on a Sunday, next week starts tomorrow
    ...(isSunday ? [] : [{ target: { mode: "week" } as PostponeTo, label: "Next week", icon: <CalendarDays size={16} />, none: "No free time" }]),
  ];
  const custom = at != null && at > now ? nexus().postponePlan(id, { mode: "at", at }, needMs) : null;
  // a later day counts as one more postponement
  const from = nexus().postponePlan(id, { mode: "tomorrow" })?.from;
  const archives = !worked && !held && !task.recurrence && from != null && hadItsTurn(id, from, { chosen: true, tasks: nexus().tasks, events: nexus().events, now }) && willArchive(settings.taskDelays[id], settings.archiveRules, now, zone);
  const nextDue = task.recurrence && task.dueAt != null ? nextOccurrence(task.dueAt, task.dueTz ?? zone, task.recurrence, Math.max(task.dueAt, now)) : null;

  return (
    <Modal open onClose={close} title={worked ? "Continue later" : "Postpone"} icon={<CalendarArrowUp size={18} />} width={460} footer={<Button variant="ghost" onClick={close}>Cancel</Button>}>
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium break-words">{task.title}</p>
        {task.recurrence ? (
          <>
            <p className="text-sm text-muted">This task repeats. Skip it this time, and it comes back on its next date. This one goes to the Trash.</p>
            <Button variant="primary" icon={<Repeat size={15} />} disabled={busy || nextDue == null} onClick={() => void nexus().deleteTask(id, "occurrence").then(close)}>
              {nextDue != null ? `Skip to ${when(nextDue)}` : "It has no next date"}
            </Button>
          </>
        ) : held ? (
          <>
            <p className="text-sm text-muted flex gap-2"><Lock size={15} className="shrink-0 mt-0.5" /> This has a fixed or important appointment on {when(held.startAt)}, which NEXUS never moves. Change its time on the calendar instead.</p>
            <Button variant="primary" onClick={() => { close(); useUI.getState().openEvent(held.id); }}>Open the appointment</Button>
          </>
        ) : (
          <>
            {worked && (
              <div className="rounded-xl border border-[color-mix(in_oklab,var(--accent)_45%,transparent)] bg-[color-mix(in_oklab,var(--accent)_8%,transparent)] px-3 py-2.5 flex flex-col gap-2 text-sm">
                <p>You worked <b>{hoursMinutes(worked.ms)}</b> on this ({formatTime(worked.span.start, zone, settings.hour12)} – {formatTime(worked.span.end, zone, settings.hour12)}). That stays on the calendar, and only the rest is moved.</p>
                <label className="flex items-center gap-2 text-xs text-fg-2">
                  Time it still needs
                  <Select value={need ?? left} onChange={(e) => setNeed(Number(e.target.value))} aria-label="Time it still needs" className="!w-auto">
                    {[...new Set([15, 30, 45, 60, 90, 120, 150, 180, 240, left, ...(need == null ? [] : [need])])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{hoursMinutes(m * 60_000)}</option>)}
                  </Select>
                </label>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              {choices.map((c) => {
                const plan = nexus().postponePlan(id, c.target, needMs);
                return (
                  <button key={c.label} type="button" disabled={!plan || busy} onClick={() => void go(c.target)} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-left transition enabled:hover:border-accent enabled:hover:bg-hover disabled:opacity-50">
                    <span className="text-accent">{c.icon}</span>
                    <span className="text-sm font-semibold">{c.label}</span>
                    <span className="ml-auto text-right text-xs text-muted tabular">
                      {plan ? when(plan.to.start) : c.none}
                      {plan?.dayFull && <span className="block text-warning">{c.target.mode === "week" ? "Monday has no free working time" : "Tomorrow has no free working time"}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="rounded-xl border border-line px-3 py-2.5 flex flex-col gap-2">
              <div className="flex items-center gap-3 text-sm font-semibold"><CalendarPlus size={16} className="text-accent" /> Choose a date and time</div>
              <div className="flex flex-wrap items-center gap-2">
                <DateTimePicker value={at} zone={zone} hour12={settings.hour12} min={now} onChange={setAt} className="flex-1 min-w-[200px]" ariaLabel="Postpone until" />
                <Button variant="primary" disabled={!custom || busy} onClick={() => at != null && void go({ mode: "at", at })}>Postpone</Button>
              </div>
              {at != null && at <= now && <p className="text-xs text-warning">Pick a time in the future.</p>}
              {custom && custom.to.start !== at && <p className="text-xs text-warning">Something fixed is there, so it would start {when(custom.to.start)}.</p>}
            </div>
            {archives && (
              <label className={cx("flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs", keep ? "border-line text-muted" : "border-[color-mix(in_oklab,var(--warning)_50%,transparent)] text-fg-2")}>
                <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="mt-0.5 accent-[var(--accent)]" />
                <span>
                  <b className="text-fg">Keep it on my list.</b> Putting it off to another day now makes {settings.archiveRules.postponed} postponement{settings.archiveRules.postponed === 1 ? "" : "s"}, and NEXUS then moves it to the Archive. Tick this to keep it and start the count again.
                </span>
              </label>
            )}
            <p className="text-[11px] text-muted">Times shown are the first free working time that day, in {zone.split("/").pop()!.replace(/_/g, " ")} time.</p>
          </>
        )}
      </div>
    </Modal>
  );
}
