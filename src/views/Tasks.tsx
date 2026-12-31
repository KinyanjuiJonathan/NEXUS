import { Fragment, useMemo, useState } from "react";
import { DateTime } from "luxon";
import { AnimatePresence } from "framer-motion";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ListOrdered, Wand2, Archive, CalendarClock, CalendarDays, CheckCircle2, ChevronDown, CircleDashed, Inbox, ListTodo, Plus, Search, Sun, Trash2, CalendarRange, History, Sunrise } from "lucide-react";
import type { Priority } from "@/data/types";
import { PRIORITIES } from "@/data/types";
import { useNexus, nexus } from "@/store";
import { useUI } from "@/store/ui";
import { useNow } from "@/lib/ticker";
import { parseCommand } from "@/lib/voice/parser";
import { TaskRow } from "@/components/TaskRow";
import { ImportButton } from "@/components/TaskImport";
import { looksLikeImport } from "@/lib/taskImport";
import { QueueOrder, ScheduleQueue } from "@/components/ScheduleQueue";
import { filterTasks, groupTasks, lateCount, taskCounts, type TaskView as TV } from "@/lib/taskViews";
import { queueUnits } from "@/lib/smart/reschedule";
import { routineBlocks } from "@/lib/routine";
import { formatTime } from "@/lib/time";
import { routineStyle } from "@/components/Routine";
import { TAKES_TIME } from "@/components/CardBoard";
import { Button, Card, EmptyState, Input, Select, cx } from "@/components/ui";
import { PRIORITY_META } from "@/components/meta";
import { confirm } from "@/components/Confirm";
import { SuggestionFacts, SuggestionList, useTaskSuggestions } from "@/components/TaskSuggest";
import { clockOf, nextAtUsual, type TaskSuggestion } from "@/lib/taskSuggest";

type TaskView = TV | "queue";

interface ViewInfo {
  id: TaskView;
  label: string;
  /** One line under the title: what is in this list. */
  about: string;
  icon: React.ReactNode;
}
const TODO: ViewInfo[] = [
  { id: "today", label: "Today", about: "What to do today: anything late first, then today's tasks and the ones you have started.", icon: <Sun size={15} /> },
  { id: "later", label: "Tomorrow & later", about: "Tasks planned for tomorrow or after, soonest first.", icon: <CalendarRange size={15} /> },
  { id: "nodate", label: "No date", about: "Tasks you have not planned yet. Give one a date, or press Auto-plan to fit them into your free time.", icon: <CircleDashed size={15} /> },
  { id: "all", label: "All open tasks", about: "Every unfinished task: Today, Tomorrow & later, and No date together.", icon: <Inbox size={15} /> },
];
const PLAN: ViewInfo[] = [
  { id: "queue", label: "Work order", about: "The order you will work in, from what is on your calendar. Drag a task (or use its arrows) to do it earlier or later: it takes over the start time of its new place, and the tasks after it follow. Fixed appointments stay where they are.", icon: <ListOrdered size={15} /> },
];
const HISTORY: ViewInfo[] = [
  { id: "completed", label: "Completed", about: "Tasks you finished, newest first.", icon: <CheckCircle2 size={15} /> },
  { id: "archive", label: "Archive", about: "Tasks put aside, by you or because they waited too long. Bring one back at any time.", icon: <Archive size={15} /> },
  { id: "trash", label: "Trash", about: "Deleted tasks. They stay here for 30 days, then they are gone for good.", icon: <Trash2 size={15} /> },
];
const VIEWS = [...TODO, ...PLAN, ...HISTORY];

function NavHeading({ children }: { children: React.ReactNode }) {
  return <div className="hidden lg:block px-3 pt-3 pb-1 first:pt-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{children}</div>;
}

/** The user's own day, above the lists. Folded away until it is clicked; then today's activities, in order. */
function RoutineNav({ now }: { now: number }) {
  const { routine, zone, hour12 } = useNexus((s) => ({ routine: s.settings.routine, zone: s.settings.homeZone, hour12: s.settings.hour12 }));
  const [open, setOpen] = useState(false);
  const day = DateTime.fromMillis(now, { zone }).startOf("day").toMillis();
  const rows = useMemo(() => {
    const end = DateTime.fromMillis(day, { zone }).plus({ days: 1 }).toMillis();
    return routineBlocks(day, end, routine).filter((b) => TAKES_TIME(b) && b.start >= day && b.start < end);
  }, [routine, day, zone]);
  const on = !!routine?.enabled;
  const edit = () => useUI.getState().openRoutine(true);
  const row = "flex items-center gap-2.5 h-9 px-3 rounded-xl text-sm text-muted hover:text-fg hover:bg-hover whitespace-nowrap shrink-0";
  return (
    <>
      <button type="button" onClick={() => (on ? setOpen(!open) : edit())} aria-expanded={on ? open : undefined} title={on ? "Your activities today" : "Set up your daily routine"} className={cx(row, open && "text-fg")}>
        <Sunrise size={15} className={cx(open && "text-accent")} /> Daily routine
        <ChevronDown size={14} className={cx("ml-auto transition-transform", !open && "-rotate-90")} />
      </button>
      {on && open && (
        <>
          {rows.map((b) => {
            const live = b.start <= now && b.end > now;
            return (
              <button key={b.kind + (b.own?.id ?? "") + b.start} type="button" onClick={edit} title={`${b.label} · ${formatTime(b.start, zone, hour12)} – ${formatTime(b.end, zone, hour12)}\nClick to change your routine`} aria-current={live ? "time" : undefined} className={cx("flex items-center gap-2 h-7 px-3 lg:ml-3 rounded-lg text-[13px] text-muted hover:text-fg hover:bg-hover whitespace-nowrap min-w-0 shrink-0", live && "text-fg font-medium", b.end <= now && "opacity-50")}>
                <span className="w-[13px] shrink-0 flex justify-center" style={{ color: routineStyle(b).color }}>{routineStyle(b).icon}</span>
                <span className="truncate">{b.label}</span>
                <span className={cx("ml-auto pl-2 text-[11px] tabular", live && "text-success")}>{live ? "now" : formatTime(b.start, zone, hour12)}</span>
              </button>
            );
          })}
          <button type="button" onClick={edit} className="h-7 px-3 lg:ml-3 text-left text-[12px] text-accent hover:underline whitespace-nowrap shrink-0">Change my routine</button>
        </>
      )}
    </>
  );
}

function SortableRow(props: React.ComponentProps<typeof TaskRow>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.task.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined, opacity: isDragging ? 0.85 : 1 }}>
      <TaskRow {...props} dragHandle={{ ...attributes, ...listeners } as React.HTMLAttributes<HTMLButtonElement>} />
    </div>
  );
}

export default function Tasks() {
  const now = useNow();
  const { tasks, categories, settings, events } = useNexus((s) => ({ tasks: s.tasks, categories: s.categories, settings: s.settings, events: s.events }));
  const [view, setView] = useState<TaskView>("today");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [pri, setPri] = useState<Priority | "all">("all");
  const [quick, setQuick] = useState("");
  const [focused, setFocused] = useState(false);
  // a suggestion taken from history: its title starts the text, and what the history says comes with it
  const [tpl, setTpl] = useState<TaskSuggestion | null>(null);
  const [atUsual, setAtUsual] = useState(false);
  const template = tpl && quick.trim().toLowerCase().startsWith(tpl.title.toLowerCase()) ? tpl : null;
  const sug = useTaskSuggestions(template ? "" : quick, focused && !template);
  const pick = (x: TaskSuggestion) => {
    setTpl(x);
    setAtUsual(false);
    setQuick(`${x.title} `);
  };
  const minute = Math.floor(now / 60_000);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const counts = useMemo<Record<TaskView, number>>(() => ({ ...taskCounts(tasks, now, settings.homeZone, events), queue: queueUnits(tasks, events, now).length }), [tasks, events, minute, settings.homeZone]); // eslint-disable-line react-hooks/exhaustive-deps
  const late = useMemo(() => lateCount(tasks, now, events), [tasks, events, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => {
    if (view === "queue") return [];
    let l = filterTasks(tasks, view, now, settings.homeZone, events);
    const needle = q.trim().toLowerCase();
    if (needle) l = l.filter((t) => t.title.toLowerCase().includes(needle) || t.notes.toLowerCase().includes(needle) || t.subtasks.some((s) => s.title.toLowerCase().includes(needle)));
    if (cat !== "all") l = l.filter((t) => t.categoryId === cat);
    if (pri !== "all") l = l.filter((t) => t.priority === pri);
    return l;
  }, [tasks, events, view, q, cat, pri, minute, settings.homeZone]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => (view === "queue" ? [] : groupTasks(list, view, now, settings.homeZone, events)), [list, view, events, minute, settings.homeZone]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortable = (view === "all" || view === "today") && !q && cat === "all" && pri === "all";
  const s = nexus();

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = list.map((t) => t.id);
    const moved = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    // Merge the visible order back into the global order, keeping hidden tasks in place.
    const all = [...tasks].sort((a, b) => a.sortOrder - b.sortOrder).map((t) => t.id);
    const slots = all.map((id, i) => (ids.includes(id) ? i : -1)).filter((i) => i >= 0);
    slots.forEach((slot, k) => (all[slot] = moved[k]));
    void s.reorderTasks(all);
  };

  const quickAdd = async () => {
    const text = quick.trim();
    if (!text) return;
    const p = parseCommand(/^(add|create|remind)/i.test(text) ? text : `add ${text}`, { now: Date.now(), homeZone: settings.homeZone, texasZone: settings.texasZone });
    // what the history says, where the typed text does not say otherwise
    const t = template;
    const fromHistory = t
      ? {
          categoryId: t.categoryId,
          priority: t.priority,
          estimateMin: t.estimateMin,
          subtasks: t.subtasks.map((title) => ({ id: crypto.randomUUID(), title, done: false })),
          ...(atUsual && t.usualStart != null ? { dueAt: nextAtUsual(t.usualStart, Date.now(), settings.homeZone) + (t.estimateMin ?? 30) * 60_000, dueTz: settings.homeZone } : {}),
        }
      : {};
    let added;
    if (p.intent.type === "add_task") {
      added = await s.addTask({
        ...fromHistory,
        title: p.intent.title,
        ...(p.intent.dueAt != null ? { dueAt: p.intent.dueAt, dueTz: p.intent.tz } : t ? {} : { dueAt: p.intent.dueAt, dueTz: p.intent.tz }),
        ...(p.intent.estimateMin != null || !t ? { estimateMin: p.intent.estimateMin } : {}),
        priority: p.intent.priority ?? t?.priority ?? undefined,
        categoryId: p.intent.categoryId ?? t?.categoryId ?? (cat !== "all" ? cat : undefined),
        reminders: p.intent.reminderAtTime ? [0] : undefined,
      });
    } else {
      added = await s.addTask({ ...fromHistory, title: text, categoryId: t?.categoryId ?? (cat !== "all" ? cat : undefined) });
    }
    setQuick("");
    setTpl(null);
    setAtUsual(false);
    // a task that belongs in another list must not seem lost
    const st = nexus();
    const inList = (v: TV) => filterTasks(st.tasks, v, Date.now(), st.settings.homeZone, st.events).some((x) => x.id === added.id);
    if (view !== "queue" && !inList(view)) {
      const home = TODO.find((v) => v.id !== "all" && inList(v.id as TV));
      if (home) st.toast({ kind: "success", title: `Added to “${home.label}”`, body: added.title, action: { label: "Show it", run: () => setView(home.id) } });
    }
  };

  const rowProps = { categories, now, hour12: settings.hour12, texasZone: settings.texasZone, warnMin: settings.deadlineWarningMin, canPostpone: view === "today" };

  const inHistory = HISTORY.some((v) => v.id === view);
  const showHistory = historyOpen || inHistory;
  const item = (v: ViewInfo) => (
    <button
      key={v.id}
      onClick={() => {
        setView(v.id);
        // stay open while moving between Completed, Archive and Trash; fold away on leaving
        setHistoryOpen(HISTORY.includes(v));
      }}
      title={v.about}
      aria-current={view === v.id ? "true" : undefined}
      className={cx("flex items-center gap-2.5 h-9 px-3 rounded-xl text-sm whitespace-nowrap transition", HISTORY.includes(v) && "lg:ml-3", view === v.id ? "bg-hover text-fg border border-line" : "text-muted hover:text-fg hover:bg-hover")}
    >
      <span className={cx(view === v.id && "text-accent")}>{v.icon}</span>
      {v.label}
      <span className="ml-auto flex items-center gap-1.5 text-[11px] tabular text-muted">
        {v.id === "today" && late > 0 && <span className="text-danger font-medium">{late} late</span>}
        {counts[v.id] || ""}
      </span>
    </button>
  );
  const heading = (g: (typeof groups)[number]) =>
    g.title && (view === "later" || groups.some((x) => x.late)) ? (
      <h2 className={cx("text-[11px] font-semibold uppercase tracking-[0.12em] mt-1", g.late ? "text-danger" : "text-muted")}>{g.title} · {g.tasks.length}</h2>
    ) : null;

  return (
    <div className="flex flex-col lg:flex-row gap-5">
      <aside className="lg:w-[210px] shrink-0 flex lg:flex-col gap-1 overflow-x-auto">
        <RoutineNav now={now} />
        <NavHeading>To do</NavHeading>
        {TODO.map(item)}
        <NavHeading>Plan</NavHeading>
        {PLAN.map(item)}
        <button onClick={() => useUI.getState().setView("calendar")} className="flex items-center gap-2.5 h-9 px-3 rounded-xl text-sm text-muted hover:text-fg hover:bg-hover whitespace-nowrap">
          <CalendarDays size={15} /> Calendar
        </button>
        <button onClick={() => setHistoryOpen(!showHistory)} aria-expanded={showHistory} disabled={inHistory} title={inHistory ? undefined : "Completed, Archive and Trash"} className="flex items-center gap-2.5 h-9 px-3 lg:mt-2 rounded-xl text-sm text-muted enabled:hover:text-fg enabled:hover:bg-hover whitespace-nowrap">
          <History size={15} /> History
          <ChevronDown size={14} className={cx("ml-auto transition-transform", !showHistory && "-rotate-90")} />
        </button>
        {showHistory && HISTORY.map(item)}
      </aside>

      <div className="flex-1 min-w-0 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto min-w-0 flex-1 basis-64">
            <h1 className="font-display text-2xl font-semibold">{VIEWS.find((v) => v.id === view)!.label}</h1>
            <p className="text-sm text-muted">{VIEWS.find((v) => v.id === view)!.about}</p>
          </div>
          {view !== "trash" && view !== "archive" && view !== "completed" && (
            <>
              <Button size="sm" variant="outline" icon={<Wand2 size={14} />} onClick={() => useUI.getState().openAutoPlan(true)}>Auto-plan</Button>
              <Button size="sm" variant="outline" icon={<CalendarClock size={14} />} onClick={() => useUI.getState().openRescheduleAll(true)} title="Move every open task to a later date or time">Reschedule all</Button>
            </>
          )}
          {view === "completed" && counts.completed > 0 && (
            <Button size="sm" variant="soft" icon={<Archive size={14} />} onClick={async () => { const n = await s.archiveCompleted(); s.toast({ kind: "success", title: `Archived ${n} completed task${n === 1 ? "" : "s"}` }); }}>
              Archive all completed
            </Button>
          )}
          {view === "trash" && counts.trash > 0 && (
            <Button size="sm" variant="danger" icon={<Trash2 size={14} />} onClick={async () => { if (await confirm({ title: "Empty trash?", body: "These tasks will be permanently deleted. This cannot be undone.", confirmLabel: "Delete forever", danger: true })) await s.emptyTrash(); }}>
              Empty trash
            </Button>
          )}
        </div>

        {view !== "trash" && view !== "archive" && view !== "completed" && view !== "queue" && (
          <form onSubmit={(e) => { e.preventDefault(); void quickAdd(); }} className="relative">
            <Card className="flex items-center gap-2 px-3 py-1.5 focus-within:border-accent transition">
              <Plus size={16} className="text-accent" />
              <input
                value={quick}
                onChange={(e) => setQuick(e.target.value)}
                onPaste={(e) => {
                  // a filled-in form or rows from Excel: not the name of one task
                  const text = e.clipboardData.getData("text/plain");
                  if (!looksLikeImport(text)) return;
                  e.preventDefault();
                  useUI.getState().openTaskImport(text);
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onKeyDown={(e) => sug.onKeyDown(e, pick)}
                placeholder="Quick add: “Pay rent Friday 5pm high priority”, or paste JSON or rows from Excel"
                className="flex-1 h-10 bg-transparent outline-none text-sm placeholder:text-muted"
                aria-label="Quick add task"
                aria-autocomplete="list"
              />
              <ImportButton />
              <Button type="submit" size="sm" variant="primary" disabled={!quick.trim()}>Add</Button>
            </Card>
            {template && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 px-1">
                <span className="text-[11px] text-accent font-medium">From your history:</span>
                <SuggestionFacts s={template} categories={categories} hour12={settings.hour12} />
                {template.usualStart != null && (
                  <button type="button" onClick={() => setAtUsual((v) => !v)} aria-pressed={atUsual} title="Make it due at the time you usually do it, plus how long it takes" className={cx("h-6 px-2 rounded-lg border text-[11px] font-medium transition", atUsual ? "border-accent text-accent bg-[color-mix(in_oklab,var(--accent)_12%,transparent)]" : "border-line text-fg-2 hover:text-accent hover:border-accent")}>
                    {atUsual ? "✓ " : ""}Due at the usual time ({clockOf(template.usualStart, settings.hour12)} start)
                  </button>
                )}
                <button type="button" onClick={() => setTpl(null)} className="text-[11px] text-muted hover:text-fg underline">Don't use</button>
              </div>
            )}
            <SuggestionList items={sug.items} index={sug.index} typed={sug.typed} onPick={pick} onHover={sug.setIndex} onDismiss={sug.dismiss} className="absolute left-0 right-0 top-full mt-1 z-30" />
          </form>
        )}

        {view === "queue" && (
          <Card className="p-4 flex flex-col gap-3">
            <QueueOrder />
            <ScheduleQueue now={now} limit={60} />
          </Card>
        )}

        <div className={cx("flex flex-wrap gap-2", view === "queue" && "hidden")}>
          <div className="relative flex-1 min-w-[200px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input id="task-search" placeholder="Search tasks, notes, subtasks  ( / )" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <Select value={cat} onChange={(e) => setCat(e.target.value)} className="!w-40" aria-label="Category filter">
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select value={pri} onChange={(e) => setPri(e.target.value as Priority | "all")} className="!w-36" aria-label="Priority filter">
            <option value="all">All priorities</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
          </Select>
        </div>

        {view === "queue" ? null : list.length === 0 ? (
          <Card>
            <EmptyState
              icon={view === "trash" ? <Trash2 size={22} /> : view === "completed" ? <History size={22} /> : <ListTodo size={22} />}
              title={q || cat !== "all" || pri !== "all" ? "No tasks match your filters" : view === "trash" ? "Trash is empty" : view === "today" ? "Nothing left for today 🎉" : view === "later" ? "Nothing planned after today" : view === "nodate" ? "Every task has a date" : "Nothing here yet"}
              body={view === "today" ? "Add a task above, press N, or use your voice (V)." : undefined}
            />
          </Card>
        ) : sortable ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={list.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              <div className="flex flex-col gap-2">
                {groups.map((g) => (
                  <Fragment key={g.title}>
                    {heading(g)}
                    {g.tasks.map((t) => <SortableRow key={t.id} task={t} active={t.id === settings.activeTaskId || t.id === settings.secondTaskId} {...rowProps} />)}
                  </Fragment>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        ) : (
          <div className="flex flex-col gap-2">
            {groups.map((g) => (
              <Fragment key={g.title}>
                {heading(g)}
                <AnimatePresence initial={false}>
                  {g.tasks.map((t) => <TaskRow key={t.id} task={t} active={t.id === settings.activeTaskId || t.id === settings.secondTaskId} {...rowProps} />)}
                </AnimatePresence>
              </Fragment>
            ))}
          </div>
        )}
        {sortable && list.length > 1 && <p className="text-[11px] text-muted">Tip: drag the handle (or focus it and use Space + arrow keys) to reorder.</p>}
      </div>
    </div>
  );
}
