import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { BUILTIN_CATEGORIES } from "@/data/types";
import { createLocalBackend, memoryKV } from "@/data/backend";
import { createNexusStore } from "@/store/store";
import { EXCEL_HEADINGS, jsonForm, jsonRequest, looksLikeImport, readMinutes, readRepeat, readTasks, toJson, type ImportContext } from "./taskImport";

const NBO = "Africa/Nairobi";
const now = DateTime.fromISO("2026-12-30T10:00", { zone: NBO }).toMillis();
const ctx = (x: Partial<ImportContext> = {}): ImportContext => ({ now, zone: NBO, categories: BUILTIN_CATEGORIES, tasks: [], workEndHour: 17, dayFirst: true, ...x });
const at = (ms: number | null, zone = NBO) => (ms == null ? null : DateTime.fromMillis(ms, { zone }).toFormat("yyyy-MM-dd HH:mm"));

describe("tasks from JSON", () => {
  it("fills in every field of the form", () => {
    const form = JSON.parse(jsonForm(NBO));
    Object.assign(form[0], { title: "Client report", notes: "Two pages", priority: "High", category: "meetings", start: "2026-12-31 14:00", due: "2027-01-02 17:00", duration_minutes: 90, repeat: "weekly on Mon, Thu", reminders_minutes_before: [10, 60], subtasks: ["Draft", ""] });
    const [t] = readTasks(JSON.stringify(form), ctx()).tasks;
    expect(t).toMatchObject({ title: "Client report", notes: "Two pages", priority: "high", categoryId: "meetings", estimateMin: 90, reminders: [10, 60], subtasks: [{ title: "Draft", done: false }], recurrence: { freq: "weekly", interval: 1, byWeekday: [1, 4] }, warnings: [], skip: false });
    expect([at(t.startAt), at(t.dueAt)]).toEqual(["2026-12-31 14:00", "2027-01-02 17:00"]);
  });
  it("an untouched form adds nothing, and unfilled dates are simply empty", () => {
    expect(readTasks(jsonForm(NBO), ctx())).toMatchObject({ tasks: [], error: expect.stringContaining("title") });
    const [t] = readTasks(jsonForm(NBO).replace('"title": ""', '"title": "A"'), ctx()).tasks;
    expect(t).toMatchObject({ startAt: null, dueAt: null, recurrence: null, warnings: ["Reminders need a due date"] });
  });
  it("reads what assistants really answer: a block between sentences, curly quotes, a comma too many", () => {
    const j = 'Here you go:\n```json\n{"tasks": [{“title”: "A", "Deadline": "tomorrow",}, {"task": "B"}]}\n```\nAnything else?';
    expect(readTasks(j, ctx({ spoken: () => now + 1 })).tasks.map((t) => [t.title, t.dueAt])).toEqual([["A", now + 1], ["B", null]]);
    expect(readTasks('[{"title": "A"\n "due": "x"}]', ctx()).error).toMatch(/cannot be read/);
    expect(readTasks('["Buy milk", "Call"]', ctx()).tasks.map((t) => t.title)).toEqual(["Buy milk", "Call"]);
  });
  it("uses the time zone given, and says what it could not read", () => {
    const [t] = readTasks('{"title":"Call","due":"2027-01-05 15:00","time_zone":"Texas"}', ctx()).tasks;
    expect(at(t.dueAt)).toBe("2027-01-06 00:00");
    const [bad] = readTasks('{"title":"X","due":"soonish","priority":"meh","duration":"long","repeat":"at times","client":"Amina"}', ctx()).tasks;
    expect(bad.warnings).toHaveLength(4);
    expect(bad).toMatchObject({ dueAt: null, priority: "medium", estimateMin: null, recurrence: null, notes: "client: Amina" });
  });
});

describe("tasks from Excel", () => {
  it("reads copied rows with their headings, quoted cells and separate time columns", () => {
    const src = 'Task\tDue Date\tDue Time\tPriority\tDuration\tSubtasks\tClient\r\nInvoice\t31/12/2026\t5:00 PM\tUrgent\t1h 30m\t"Draft\nSend ""final"""\tAcme\r\nTidy\t\t\tlow\t45\t\t\r\n\t\t\t\t\t\t\r\n';
    const r = readTasks(src, ctx());
    expect(r).toMatchObject({ kind: "table", error: null, ambiguousDates: false });
    expect(r.tasks.map((t) => t.title)).toEqual(["Invoice", "Tidy"]);
    expect(r.tasks[0]).toMatchObject({ priority: "critical", estimateMin: 90, notes: "Client: Acme", subtasks: [{ title: "Draft", done: false }, { title: 'Send "final"', done: false }] });
    expect(at(r.tasks[0].dueAt)).toBe("2026-12-31 17:00");
  });
  it("asks which way round 03/04 is, and only then", () => {
    const src = "Title\tDue\nA\t03/04/2027 9:00";
    expect(readTasks(src, ctx()).ambiguousDates).toBe(true);
    expect(at(readTasks(src, ctx()).tasks[0].dueAt)).toBe("2027-04-03 09:00");
    expect(at(readTasks(src, ctx({ dayFirst: false })).tasks[0].dueAt)).toBe("2027-03-04 09:00");
    expect(at(readTasks("Title\tDue\nA\t12/31/2026", ctx()).tasks[0].dueAt)).toBe("2026-12-31 17:00");
  });
  it("knows dates in the ways Excel shows and stores them", () => {
    for (const d of ["2027-01-05", "5 Jan 2027", "5-Jan-27", "January 5, 2027", "Tuesday, January 5, 2027", "05.01.2027", 46392]) expect(at(readTasks(JSON.stringify({ title: "A", due: d }), ctx()).tasks[0].dueAt), String(d)).toBe("2027-01-05 17:00");
    expect(at(readTasks(JSON.stringify({ title: "A", due: 46392.375 }), ctx()).tasks[0].dueAt)).toBe("2027-01-05 09:00");
  });
  it("says to copy the headings, and leaves out what is done or already there", () => {
    expect(readTasks("Invoice\t5\nTidy\t6", ctx()).error).toMatch(/headings/);
    expect(readTasks(EXCEL_HEADINGS.join("\t") + "\n", ctx()).error).toBeTruthy();
    const r = readTasks("Title\tStatus\nA\tDone\nB\tOpen\nB\t", ctx());
    expect(r.tasks.map((t) => t.skip)).toEqual([true, false, true]);
  });
  it("turns rows into JSON that reads back the same", () => {
    const src = "Title\tDue\tPriority\tCategory\tRepeat\tReminders\nA\t2027-01-05 09:30\thigh\tTaxes\tevery 2 weeks\t10, 1 hour";
    const a = readTasks(src, ctx()).tasks;
    expect(readTasks(toJson(a, BUILTIN_CATEGORIES), ctx()).tasks).toEqual(a);
    expect(a[0]).toMatchObject({ newCategory: "Taxes", recurrence: { freq: "weekly", interval: 2 }, reminders: [10, 60] });
  });
});

describe("small readers", () => {
  it("minutes and repeats", () => {
    expect(["90", "1h 30m", "1:30", "2 hours", "45 min", "1.5h", 30, "0", "long", "2 cats"].map(readMinutes)).toEqual([90, 90, 90, 120, 45, 90, 30, null, null, null]);
    expect(["daily", "weekdays", "every other week", "every Monday", "Monthly", "blue"].map((x) => readRepeat(x)?.freq ?? null)).toEqual(["daily", "weekdays", "weekly", "weekly", "monthly", null]);
  });
  it("tells a pasted form or table from a task's name", () => {
    expect(looksLikeImport(jsonForm(NBO))).toBe(true);
    expect(looksLikeImport("Title\tDue\nA\t1")).toBe(true);
    for (const s of ["Pay rent Friday 5pm", "Fix [bug] in {app}", "two\nlines", "a\tb"]) expect(looksLikeImport(s), s).toBe(false);
    expect(jsonRequest(NBO, BUILTIN_CATEGORIES, now)).toContain("Work, Personal, Projects, Meetings");
  });
});

describe("adding them", () => {
  it("creates them in order with one message, a new category and the asked start, and one Undo removes them all", async () => {
    let seq = 0;
    const store = createNexusStore({ backend: createLocalBackend(memoryKV()), now: () => now, id: () => `id${++seq}` });
    const s = () => store.getState();
    await s().init();
    await s().setSetting("homeZone", NBO);
    await s().setSetting("routine", { ...s().settings.routine, enabled: false });
    const r = readTasks('[{"title":"One","category":"Taxes","start":"2026-12-31 14:00","duration":30},{"title":"Two","category":"taxes"},{"title":"Three","subtasks":["x"]}]', ctx({ categories: s().categories }));
    const before = s().toasts.length;
    expect(await s().importTasks(r.tasks)).toBe(3);
    expect(s().toasts.length - before).toBe(1);
    expect(s().tasks.map((t) => t.title)).toEqual(["One", "Two", "Three"]);
    const taxes = s().categories.filter((c) => c.name === "Taxes");
    expect(taxes).toHaveLength(1);
    expect(s().tasks.filter((t) => t.categoryId === taxes[0].id)).toHaveLength(2);
    const one = s().tasks.find((t) => t.title === "One")!;
    expect(s().events.filter((e) => e.taskId === one.id).map((e) => [at(e.startAt), at(e.endAt)])).toEqual([["2026-12-31 14:00", "2026-12-31 14:30"]]);
    s().toasts.at(-1)!.action!.run();
    await new Promise((x) => setTimeout(x, 30));
    expect(s().tasks.filter((t) => !t.deletedAt)).toHaveLength(0);
    expect(s().events.filter((e) => !e.deletedAt)).toHaveLength(0);
  });
});
