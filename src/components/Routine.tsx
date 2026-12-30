import { useMemo } from "react";
import { DateTime } from "luxon";
import { AlarmClock, ArrowDown, ArrowUp, BedDouble, BookOpen, Briefcase, Car, ClipboardList, Coffee, Dumbbell, Footprints, GraduationCap, HandHeart, Music, Plus, ShowerHead, Sparkles, Sunrise, Users, Utensils, X } from "lucide-react";
import { useNexus, nexus } from "@/store";
import { useUI } from "@/store/ui";
import { KENYA_ZONE, formatTime } from "@/lib/time";
import { ALL_DAYS, LABEL, MAX_WORK_MIN, MIN_SLEEP_MIN, OWN_COLORS, PRESETS, normalizeRoutine, partName, presetRoutine, routineDay, workMinutes, type OwnActivity, type PartKind, type Preset, type Routine, type RoutineBlock, type RoutineKind } from "@/lib/routine";
import { hoursMinutes } from "@/lib/countdown";
import { Button, IconButton, Modal, Toggle, cx } from "./ui";

const hhmm = (min: number) => `${String(Math.floor((((min % 1440) + 1440) % 1440) / 60)).padStart(2, "0")}:${String(((min % 1440) + 1440) % 1440 % 60).padStart(2, "0")}`;
const toMin = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const ROUTINE_STYLE: Record<RoutineKind, { color: string; icon: React.ReactNode }> = {
  sleep: { color: "#6366f1", icon: <BedDouble size={12} /> },
  wake: { color: "#f59e0b", icon: <Sunrise size={12} /> },
  exercise: { color: "#22c55e", icon: <Dumbbell size={12} /> },
  prepare: { color: "#f59e0b", icon: <AlarmClock size={12} /> },
  breakfast: { color: "#f97316", icon: <Utensils size={12} /> },
  admin: { color: "#a78bfa", icon: <ClipboardList size={12} /> },
  work: { color: "#22d3ee", icon: <Briefcase size={12} /> },
  break: { color: "#94a3b8", icon: <Coffee size={12} /> },
  lunch: { color: "#f97316", icon: <Utensils size={12} /> },
  gym: { color: "#22c55e", icon: <Dumbbell size={12} /> },
  open: { color: "#22d3ee", icon: <Briefcase size={12} /> },
  own: { color: OWN_COLORS[0], icon: <Sparkles size={12} /> },
};

/** A picture that suits the name the user gave. */
const PICTURES: [RegExp, React.ReactNode][] = [
  [/pray|church|mosque|meditat|devotion|worship/i, <HandHeart size={12} />],
  [/gym|exercis|workout|sport|football|swim|yoga|train(?:ing)?\b/i, <Dumbbell size={12} />],
  [/walk|run\b|jog|dog/i, <Footprints size={12} />],
  [/breakfast|lunch|dinner|supper|meal|cook|eat/i, <Utensils size={12} />],
  [/coffee|tea\b/i, <Coffee size={12} />],
  [/commut|drive|travel|school run|pick ?up/i, <Car size={12} />],
  [/class|school|stud(?:y|ies)|lesson|course|homework/i, <GraduationCap size={12} />],
  [/read|journal|writ/i, <BookOpen size={12} />],
  [/famil|kids|child|friend|partner/i, <Users size={12} />],
  [/shower|bath|wash/i, <ShowerHead size={12} />],
  [/music|guitar|piano|sing/i, <Music size={12} />],
];

/** Colour and picture of a part of the day. */
export function routineStyle(b: Pick<RoutineBlock, "kind" | "own" | "label">): { color: string; icon: React.ReactNode } {
  if (!b.own) return ROUTINE_STYLE[b.kind];
  return { color: b.own.color, icon: PICTURES.find(([re]) => re.test(b.label))?.[1] ?? ROUTINE_STYLE.own.icon };
}

const IDEAS = {
  morning: ["Shower", "Prayer", "Walk", "School run", "Commute", "Reading"],
  time: ["Dinner", "Family time", "Class", "Prayer", "Walk the dog", "Study"],
};
const TIMES: Record<string, number> = { Dinner: 19 * 60, "Family time": 20 * 60, Class: 18 * 60, Prayer: 13 * 60, "Walk the dog": 18 * 60, Study: 20 * 60 };
const MINUTES: Partial<Record<PartKind, "wakeUpMin" | "exerciseMin" | "prepareMin" | "breakfastMin" | "adminMin">> = { wake: "wakeUpMin", exercise: "exerciseMin", prepare: "prepareMin", breakfast: "breakfastMin", admin: "adminMin" };

function DayPicker({ value, onChange, label }: { value: number[]; onChange: (v: number[]) => void; label: string }) {
  return (
    <div className="flex gap-1" role="group" aria-label={`Days for ${label}`}>
      {DAYS.map((d, i) => {
        const wd = i + 1;
        const on = value.includes(wd);
        return <button key={wd} type="button" aria-pressed={on} aria-label={DAY_NAMES[i]} onClick={() => onChange(on ? value.filter((x) => x !== wd) : [...value, wd])} className={cx("h-7 w-7 rounded-lg text-[11px] font-semibold", on ? "bg-accent text-white" : "bg-hover text-muted")}>{d}</button>;
      })}
    </div>
  );
}

const field = "h-8 px-2 rounded-lg border border-line bg-hover text-xs text-fg outline-none focus:border-accent";

/** One activity: its colour, name and length, and what else it needs. */
function Row({ label, placeholder, color, onColor, icon, onName, min, onMin, minMin = 0, children, onRemove }: {
  label: string; placeholder: string; color: string; onColor?: (c: string) => void; icon: React.ReactNode; onName: (v: string) => void;
  min: number; onMin: (v: number) => void; minMin?: number; children?: React.ReactNode; onRemove: () => void;
}) {
  const name = label.trim() || (placeholder === "Name it" ? "the new activity" : placeholder);
  return (
    <li className="rounded-xl border border-line px-2.5 py-2 flex flex-wrap items-center gap-2" aria-label={name}>
      {onColor ? (
        <label className="relative shrink-0 h-7 w-7 rounded-lg flex items-center justify-center bg-hover cursor-pointer" style={{ color }} title="Change the colour">
          {icon}<input type="color" value={color} onChange={(e) => onColor(e.target.value)} aria-label={`Colour of ${name}`} className="absolute inset-0 opacity-0 cursor-pointer" />
        </label>
      ) : <span className="shrink-0 h-7 w-7 rounded-lg flex items-center justify-center bg-hover" style={{ color }}>{icon}</span>}
      <input type="text" value={label} placeholder={placeholder} maxLength={60} onChange={(e) => onName(e.target.value)} aria-label={label.trim() ? `Name of ${name}` : "Name of the new activity"} className={cx(field, "flex-1 min-w-[120px]")} />
      <span className="flex items-center gap-1.5 text-[11px] text-muted">
        <input type="number" min={minMin} max={480} step={5} value={min} onChange={(e) => onMin(Number(e.target.value))} aria-label={`Minutes for ${name}`} className={cx(field, "w-16 tabular")} />min
      </span>
      {children}
      <IconButton label={`Take ${name} out`} onClick={onRemove}><X size={14} /></IconButton>
    </li>
  );
}

function AddRow({ items }: { items: { label: string; onAdd: () => void }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-2">
      <span className="text-[11px] text-muted mr-0.5">Add:</span>
      {items.map((i) => <button key={i.label} type="button" onClick={i.onAdd} className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-dashed border-line-strong text-[11px] text-fg-2 hover:text-accent hover:border-accent"><Plus size={11} />{i.label}</button>)}
    </div>
  );
}

function TimeInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return <input type="time" value={hhmm(value)} onChange={(e) => { const m = toMin(e.target.value); if (m != null) onChange(m); }} aria-label={`Start of ${label}`} className={cx(field, "tabular")} />;
}

function Minutes({ label, value, onChange, min = 0, max = 240, step = 5 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <label className="flex flex-col gap-1 text-[11px] text-muted">
      {label}
      <span className="flex items-center gap-1.5">
        <input type="number" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-8 w-20 px-2 rounded-lg border border-line bg-hover text-xs tabular text-fg outline-none focus:border-accent" />
        min
      </span>
    </label>
  );
}

/**
 * The daily routine: sleep, the morning, work sessions with breaks and lunch,
 * and whatever else the user does, by their own names. Tasks are planned inside
 * the work sessions and never over the rest.
 */
export function RoutineDialog() {
  const open = useUI((s) => s.routine);
  const close = () => useUI.getState().openRoutine(false);
  const { r, hour12, texasZone } = useNexus((s) => ({ r: s.settings.routine, hour12: s.settings.hour12, texasZone: s.settings.texasZone }));
  const homeZone = useNexus((s) => s.settings.homeZone);
  const set = (patch: Partial<Routine>) => void nexus().setSetting("routine", normalizeRoutine({ ...nexus().settings.routine, ...patch }));
  const setOwn = (id: string, patch: Partial<OwnActivity>) => set({ own: r.own.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const addOwn = (label: string, place: OwnActivity["place"]) =>
    set({ own: [...r.own, { id: crypto.randomUUID(), label: label === "Something else" ? "" : label, place, min: place === "time" && label !== "Prayer" ? 60 : 15, days: ALL_DAYS, start: TIMES[label] ?? 18 * 60, color: OWN_COLORS[r.own.length % OWN_COLORS.length] }] });
  const rename = (k: PartKind, v: string) => set({ names: { ...r.names, [k]: v } });
  const hide = (k: PartKind) => set({ hidden: [...r.hidden, k] });
  const show = (k: PartKind) => set({ hidden: r.hidden.filter((x) => x !== k), ...(k === "gym" && !r.gymDays.length ? { gymDays: [1, 2, 3, 4, 5] } : {}) });
  const shownMorning = r.morning.filter((k) => !r.hidden.includes(k as PartKind));
  const move = (k: string, by: -1 | 1) => {
    const next = shownMorning[shownMorning.indexOf(k) + by];
    if (next) set({ morning: r.morning.map((x) => (x === k ? next : x === next ? k : x)) });
  };
  const start = async (p: Preset) => {
    const before = r;
    await nexus().setSetting("routine", { ...presetRoutine(p, r), enabled: true });
    nexus().toast({ kind: "success", title: `Routine set to “${PRESETS.find((x) => x.id === p)!.label}”`, body: "Change anything you like.", action: { label: "Undo", run: () => void nexus().setSetting("routine", before) }, ttl: 12_000 });
  };
  const zones = [...new Map([[homeZone, "My time zone"], [KENYA_ZONE, "Kenya time"], [texasZone, "Texas time"], [r.zone, r.zone]].reverse() as [string, string][]).entries()].reverse();
  const today = DateTime.now().setZone(r.zone);
  // the fullest day of the week, so the preview shows everything
  const sample = useMemo(() => {
    let d = today;
    let best = routineDay(d.toISODate()!, r);
    for (let i = 0; i < 6; i++) {
      d = d.plus({ days: 1 });
      const other = routineDay(d.toISODate()!, { ...r, anchors: {} });
      if (other.length > best.length) best = other;
    }
    return best;
  }, [r]); // eslint-disable-line react-hooks/exhaustive-deps
  const work = workMinutes(r);
  const first = sample.find((b) => b.kind === "wake" || b.kind === "work");
  const lastWork = [...sample].reverse().find((b) => b.kind === "work");
  const time = (ms: number) => formatTime(ms, r.zone, hour12);
  const maxSessions = Math.floor(MAX_WORK_MIN / r.sessionMin);

  return (
    <Modal open={open} onClose={close} title="Daily routine" icon={<Sunrise size={18} />} width={860} footer={<Button variant="primary" onClick={close}>Done</Button>}>
      <div className="flex flex-col gap-4">
        <Toggle checked={r.enabled} onChange={(v) => set({ enabled: v })} label="Plan my days around this routine" description="Your day, your way: change, take out or add anything below. Tasks go into the work sessions only and are never put over your sleep, meals or activities. A day you give hours for by hand follows those hours instead." />
        <Toggle
          checked={r.flexible}
          disabled={!r.enabled}
          onChange={(v) => set({ flexible: v })}
          label="Adapt to how my day really goes"
          description="The times below are a starting point, not a timetable. While you are still working, sleep moves later and keeps its full length. After four hours away NEXUS asks whether that was your sleep, and your day then starts when you are back, and the rest of the day follows. The whole waking day stays open for work. Activities at a set time keep their time."
        />
        <section aria-label="Start from">
          <h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-2">Start from a ready-made day</h4>
          <div className="flex flex-wrap gap-2">{PRESETS.map((p) => <Button key={p.id} size="sm" variant="outline" title={p.hint} onClick={() => void start(p.id)}>{p.label}</Button>)}</div>
        </section>
        <div className={cx("grid md:grid-cols-[minmax(0,1fr)_280px] gap-5", !r.enabled && "opacity-50 pointer-events-none")}>
          <div className="flex flex-col gap-4">
            <section className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-[11px] text-muted">
                Routine is in
                <span className="flex gap-1.5">
                  {zones.map(([z, label]) => (
                    <button key={z} type="button" aria-pressed={r.zone === z} onClick={() => set({ zone: z })} className={cx("h-8 px-2.5 rounded-lg border text-xs font-medium transition", r.zone === z ? "border-accent text-accent bg-[color-mix(in_oklab,var(--accent)_10%,transparent)]" : "border-line text-fg-2 hover:text-fg")}>{label}</button>
                  ))}
                </span>
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-muted">
                Wake up at
                <input type="time" value={hhmm(r.wake)} onChange={(e) => { const m = toMin(e.target.value); if (m != null) set({ wake: m }); }} className="h-8 px-2 rounded-lg border border-line bg-hover text-xs tabular text-fg outline-none focus:border-accent" />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-muted">
                Sleep (at least 6 h)
                <span className="flex items-center gap-1.5">
                  <input type="number" min={6} max={12} step={0.5} value={r.sleepMin / 60} onChange={(e) => set({ sleepMin: Math.max(MIN_SLEEP_MIN, Number(e.target.value) * 60) })} className="h-8 w-16 px-2 rounded-lg border border-line bg-hover text-xs tabular text-fg outline-none focus:border-accent" />
                  hours, from {hhmm(r.wake - r.sleepMin)}
                </span>
              </label>
            </section>
            <section>
              <h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-2">After waking up, in this order</h4>
              <ul className="flex flex-col gap-1.5">
                {shownMorning.map((k, i) => {
                  const a = r.own.find((x) => x.id === k);
                  const part = k as PartKind;
                  const name = a ? a.label.trim() || LABEL.own : partName(r, part);
                  const arrows = (
                    <span className="flex">
                      <IconButton label={`Move ${name} up`} disabled={i === 0} onClick={() => move(k, -1)}><ArrowUp size={13} /></IconButton>
                      <IconButton label={`Move ${name} down`} disabled={i === shownMorning.length - 1} onClick={() => move(k, 1)}><ArrowDown size={13} /></IconButton>
                    </span>
                  );
                  if (a) {
                    const st = routineStyle({ kind: "own", own: a, label: a.label });
                    return <Row key={k} label={a.label} placeholder="Name it" color={st.color} icon={st.icon} onColor={(color) => setOwn(a.id, { color })} onName={(label) => setOwn(a.id, { label })} min={a.min} minMin={5} onMin={(min) => setOwn(a.id, { min })} onRemove={() => set({ own: r.own.filter((x) => x.id !== a.id) })}><DayPicker label={name} value={a.days} onChange={(days) => setOwn(a.id, { days })} />{arrows}</Row>;
                  }
                  const mk = MINUTES[part]!;
                  return <Row key={k} label={r.names[part] ?? LABEL[part]} placeholder={LABEL[part]} color={ROUTINE_STYLE[part].color} icon={ROUTINE_STYLE[part].icon} onName={(v) => rename(part, v)} min={r[mk]} onMin={(v) => set({ [mk]: v })} onRemove={() => hide(part)}>{arrows}</Row>;
                })}
              </ul>
              <AddRow items={[...r.hidden.filter((k) => MINUTES[k]).map((k) => ({ label: partName(r, k), onAdd: () => show(k) })), ...[...IDEAS.morning, "Something else"].map((label) => ({ label, onAdd: () => addOwn(label, "morning") }))]} />
            </section>
            <section>
              <h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-2">Work</h4>
              <div className="flex flex-wrap gap-3">
                <label className="flex flex-col gap-1 text-[11px] text-muted">
                  Sessions
                  <input type="number" min={1} max={maxSessions} value={r.sessions} onChange={(e) => set({ sessions: Number(e.target.value) })} className="h-8 w-16 px-2 rounded-lg border border-line bg-hover text-xs tabular text-fg outline-none focus:border-accent" />
                </label>
                <Minutes label="Each session" value={r.sessionMin} onChange={(v) => set({ sessionMin: v })} min={15} />
                <Minutes label="Break between" value={r.breakMin} onChange={(v) => set({ breakMin: v })} max={120} />
                {!r.hidden.includes("lunch") && <label className="flex flex-col gap-1 text-[11px] text-muted">
                  Long break after session
                  <input type="number" min={1} max={r.sessions} value={r.lunchAfter} onChange={(e) => set({ lunchAfter: Number(e.target.value) })} className="h-8 w-16 px-2 rounded-lg border border-line bg-hover text-xs tabular text-fg outline-none focus:border-accent" />
                </label>}
              </div>
              {r.hidden.includes("lunch") ? <AddRow items={[{ label: partName(r, "lunch"), onAdd: () => show("lunch") }]} /> : (
                <ul className="mt-2"><Row label={r.names.lunch ?? LABEL.lunch} placeholder={LABEL.lunch} color={ROUTINE_STYLE.lunch.color} icon={ROUTINE_STYLE.lunch.icon} onName={(v) => rename("lunch", v)} min={r.lunchMin} onMin={(v) => set({ lunchMin: v })} onRemove={() => hide("lunch")} /></ul>
              )}
              <p className={cx("text-[11px] mt-2", work >= MAX_WORK_MIN ? "text-warning" : "text-muted")}>
                {hoursMinutes(work * 60_000)} of work a day (the limit is 12 hours{work >= MAX_WORK_MIN ? ", reached" : ""}). The rest of the day is yours: {hoursMinutes((24 * 60 - work) * 60_000)} for sleep, meals, exercise and rest.
              </p>
            </section>
            <section>
              <h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-2">At a set time</h4>
              <ul className="flex flex-col gap-1.5">
                {!r.hidden.includes("gym") && (
                  <Row label={r.names.gym ?? LABEL.gym} placeholder={LABEL.gym} color={ROUTINE_STYLE.gym.color} icon={ROUTINE_STYLE.gym.icon} onName={(v) => rename("gym", v)} min={r.gymMin} minMin={15} onMin={(v) => set({ gymMin: v })} onRemove={() => hide("gym")}>
                    <TimeInput label={partName(r, "gym")} value={r.gymStart} onChange={(gymStart) => set({ gymStart })} />
                    <DayPicker label={partName(r, "gym")} value={r.gymDays} onChange={(gymDays) => set({ gymDays })} />
                  </Row>
                )}
                {r.own.filter((a) => a.place === "time").map((a) => {
                  const st = routineStyle({ kind: "own", own: a, label: a.label });
                  const name = a.label.trim() || LABEL.own;
                  return (
                    <Row key={a.id} label={a.label} placeholder="Name it" color={st.color} icon={st.icon} onColor={(color) => setOwn(a.id, { color })} onName={(label) => setOwn(a.id, { label })} min={a.min} minMin={5} onMin={(min) => setOwn(a.id, { min })} onRemove={() => set({ own: r.own.filter((x) => x.id !== a.id) })}>
                      <TimeInput label={name} value={a.start} onChange={(start) => setOwn(a.id, { start })} />
                      <DayPicker label={name} value={a.days} onChange={(days) => setOwn(a.id, { days })} />
                    </Row>
                  );
                })}
              </ul>
              <AddRow items={[...(r.hidden.includes("gym") ? [{ label: partName(r, "gym"), onAdd: () => show("gym") }] : []), ...[...IDEAS.time, "Something else"].map((label) => ({ label, onAdd: () => addOwn(label, "time") }))]} />
            </section>
          </div>
          <aside className="rounded-xl border border-line p-3 flex flex-col gap-1 self-start md:sticky md:top-0">
            <h4 className="text-[11px] uppercase tracking-[0.12em] font-semibold text-muted mb-1">A day, in order</h4>
            {sample.map((b) => {
              const st = routineStyle(b);
              return (
                <div key={(b.own?.id ?? b.kind) + b.start} className="flex items-center gap-2 text-[11px] min-w-0">
                  <span className="shrink-0" style={{ color: st.color }}>{st.icon}</span>
                  <span className="tabular text-muted shrink-0 whitespace-nowrap w-[122px]">{time(b.start)} – {time(b.end)}</span>
                  <span className={cx("truncate", b.kind === "work" ? "text-fg font-medium" : "text-fg-2")}>{b.label}</span>
                </div>
              );
            })}
            {first && lastWork && <p className="text-[10px] text-muted mt-1.5">Up at {time(first.start)}, last session ends {time(lastWork.end)}. The computer should be off or asleep during sleep; NEXUS reminds you if it is still in use.</p>}
          </aside>
        </div>
      </div>
    </Modal>
  );
}
