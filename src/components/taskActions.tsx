import { nexus } from "@/store";
import { MAX_TOGETHER, startedBlocks } from "@/lib/taskClock";
import { choose } from "./Confirm";

const MIN = 60_000;

/** Start a task now. When one is already under way, ask: both at the same time, or this one instead. */
export async function askStart(taskId: string) {
  const s = nexus();
  const under = startedBlocks(s.tasks, s.events, Date.now(), [s.settings.activeTaskId, s.settings.secondTaskId]);
  const already = under.some((r) => r.task.id === taskId);
  const running = under.filter((r) => r.task.id !== taskId);
  const task = s.tasks.find((t) => t.id === taskId);
  if (already || !running.length || !task) return void (await s.startTaskNow(taskId));
  const names = running.map((r) => `“${r.task.title}”`).join(" and ");
  const full = running.length >= MAX_TOGETHER;
  const pick = await choose({
    title: `Start “${task.title}” now?`,
    body: (
      <>
        You are working on <b className="text-fg">{names}</b>. {full ? "Two tasks at a time is the most." : <><b className="text-fg">Both at once</b> keeps it going, and the work clock counts for both.</>} <b className="text-fg">Switch</b> starts this one, and {full ? "they continue" : "it continues"} afterwards with the time still needed.
      </>
    ),
    choices: [...(full ? [] : [{ value: "both", label: "Both at once", variant: "primary" as const }]), { value: "switch", label: "Switch", variant: full ? ("primary" as const) : ("soft" as const) }],
  });
  if (pick === "both") await s.startAlongside(taskId);
  if (pick === "switch") await s.startTaskNow(taskId);
}


/** Ask how much more (or less) time a task's block should get, and change it. */
export async function askExtend(eventId: string, title: string) {
  const e = nexus().events.find((x) => x.id === eventId);
  const length = e ? Math.round((e.endAt - e.startAt) / MIN) : null;
  const pick = await choose({
    title: "Change this task's time",
    body: (
      <>
        <b className="text-fg">“{title}”</b>{length != null ? <> has {length} minutes.</> : null} Give it more time, or take some away. The tasks after it move by the same amount, in the same order, and the minutes shown when you edit the task change with it. Fixed appointments stay where they are.
      </>
    ),
    choices: [
      { value: "-30", label: "−30", variant: "soft" },
      { value: "-15", label: "−15", variant: "soft" },
      { value: "15", label: "+15", variant: "soft" },
      { value: "30", label: "+30", variant: "primary" },
      { value: "60", label: "+1 h", variant: "soft" },
      { value: "120", label: "+2 h", variant: "soft" },
    ],
  });
  if (pick) await nexus().extendTask(eventId, Number(pick) * MIN);
}

/** A task that ran out of time and is overdue: ask how much more it needs, counted from now. */
export async function askMoreTime(taskId: string, title: string) {
  const pick = await choose({
    title: "Give this task more time",
    body: (
      <>
        <b className="text-fg">“{title}”</b> ran out of time. How much more does it need, starting now? It stops being overdue, and the tasks after it move along in the same order.
      </>
    ),
    choices: [
      { value: "15", label: "+15 min", variant: "soft" },
      { value: "30", label: "+30 min", variant: "soft" },
      { value: "60", label: "+1 hour", variant: "primary" },
      { value: "120", label: "+2 hours", variant: "soft" },
      { value: "180", label: "+3 hours", variant: "soft" },
    ],
  });
  if (pick) await nexus().giveMoreTime(taskId, Number(pick) * MIN);
}

/** Ask where one more session of a task should go, and add it. */
export async function askRepeat(taskId: string, title: string, done: boolean) {
  const pick = await choose({
    title: done ? "Repeat this task" : "Add one more session",
    body: (
      <>
        <b className="text-fg">“{title}”</b> {done ? "is finished. It will be added again as a new task" : "gets another session"}, as long as its last one.
        <br />
        <b className="text-fg">Right after</b> puts it straight after its current time (or now) and moves later tasks along. <b className="text-fg">Next free time</b> finds a gap and moves nothing.
      </>
    ),
    choices: [
      { value: "after", label: "Right after", variant: "primary" },
      { value: "free", label: "Next free time", variant: "soft" },
    ],
  });
  if (pick) await nexus().repeatTask(taskId, pick as "after" | "free");
}
