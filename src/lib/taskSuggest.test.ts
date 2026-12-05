import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import type { CalendarEvent, Task } from "@/data/types";
import { clockOf, familyKey, nextAtUsual, nextInSeries, suggestTasks } from "./taskSuggest";

const NBO = "Africa/Nairobi";
const at = (iso: string) => DateTime.fromISO(iso, { zone: NBO }).toMillis();
let seq = 0;
const task = (title: string, created: string, more: Partial<Task> = {}): Task => ({
  id: `t${++seq}`, title, notes: "", priority: "medium", categoryId: "work", status: "done", dueAt: null, dueTz: null,
  estimateMin: null, spentMs: 0, sortOrder: seq, recurrence: null, reminders: [], subtasks: [], completedAt: null,
  archivedAt: null, deletedAt: null, createdAt: at(created), updatedAt: at(created), ...more,
});
const block = (t: Task, start: string, end: string, workedMin = 0): CalendarEvent => ({
  id: `e${++seq}`, title: t.title, notes: "", startAt: at(start), endAt: at(end), tz: NBO, taskId: t.id, recurrence: null,
  important: false, reminders: [], color: null, fixed: false, sched: workedMin ? { workedMs: workedMin * 60_000 } : null,
  createdAt: 0, updatedAt: 0, deletedAt: null,
});
const opts = { zone: NBO, now: at("2026-12-05T09:00") }; // a Saturday

describe("suggestions while typing a new task", () => {
  it("groups titles that differ only in numbers and punctuation", () => {
    expect(familyKey("Week 3 report!")).toBe(familyKey("week 12 Report"));
    expect(familyKey("Gladys, Mineh Ai Content Reviewer- Video Annotation")).toBe("gladys mineh ai content reviewer video annotation");
  });

  it("continues a numbered series, but not years or ids", () => {
    expect(nextInSeries(["Week 2 report", "Week 3 report"])).toBe("Week 4 report");
    expect(nextInSeries(["Chapter 1 draft"])).toBe("Chapter 2 draft");
    expect(nextInSeries(["Budget 2026"])).toBeNull();
    expect(nextInSeries(["Plan 3 sites", "Plan 3 sites"])).toBeNull();
  });

  it("brings what the history says: category, priority, the time it really takes, the usual time and the checklist", () => {
    const a = task("Gladys English Document Comparative Evaluation", "2026-12-01T08:00", { priority: "high", estimateMin: 60 });
    const b = task("Gladys English Document Comparative Evaluation", "2026-12-03T08:00", {
      priority: "high", estimateMin: 60, subtasks: [{ id: "s", title: "Read both documents", done: true }, { id: "s2", title: "Score", done: true }],
    });
    const other = task("Groceries", "2026-12-04T08:00", { categoryId: "personal" });
    const events = [block(a, "2026-12-01T14:30", "2026-12-01T16:10", 100), block(b, "2026-12-03T14:40", "2026-12-03T16:20", 110)];
    const [s] = suggestTasks("glad eng", [a, b, other], events, opts);
    expect(s).toMatchObject({ title: a.title, categoryId: "work", priority: "high", estimateMin: 105, measured: true, count: 2, subtasks: ["Read both documents", "Score"] });
    expect(clockOf(s.usualStart!, true)).toBe("2:35 PM");
    expect(suggestTasks("groc", [a, b, other], events, opts)[0].categoryId).toBe("personal");
    expect(suggestTasks("zzz", [a, b, other], events, opts)).toEqual([]);
  });

  it("offers the next of a series, and does not offer a task that is still open as a new one", () => {
    const l = [task("Week 2 report", "2026-11-21T08:00"), task("Week 3 report", "2026-11-28T08:00")];
    const [s] = suggestTasks("week", l, [], opts);
    expect(s).toMatchObject({ title: "Week 4 report", previous: "Week 3 report" });
    const open = task("Call the bank", "2026-12-04T08:00", { status: "todo" });
    expect(suggestTasks("", [open, ...l], [], opts).map((x) => x.title)).not.toContain("Call the bank");
  });

  it("with nothing typed, puts what is usually done on this weekday first", () => {
    const sat = ["2026-11-21T08:00", "2026-11-28T08:00"].map((d) => task("Clean the house", d, { categoryId: "personal" }));
    const often = ["2026-12-01T08:00", "2026-12-02T08:00", "2026-12-03T08:00"].map((d) => task("Email inbox zero", d));
    const out = suggestTasks("", [...sat, ...often], [], opts);
    expect(out[0]).toMatchObject({ title: "Clean the house", reason: "Often on Saturdays" });
    expect(out.map((x) => x.title)).toContain("Email inbox zero");
  });

  it("the usual time is the next one ahead", () => {
    expect(nextAtUsual(14 * 60, at("2026-12-05T09:00"), NBO)).toBe(at("2026-12-05T14:00"));
    expect(nextAtUsual(8 * 60, at("2026-12-05T09:00"), NBO)).toBe(at("2026-12-06T08:00"));
  });
});
