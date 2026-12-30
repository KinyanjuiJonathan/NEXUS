import { DateTime } from "luxon";
import type { Category, Frequency, Priority, RecurrenceRule, Task } from "@/data/types";
import { PLACES } from "./dashClocks";
import { normalizeZone } from "./time";

/** Tasks from JSON or from rows copied out of Excel: the form to fill in, and reading it back (1.1.69). */

export interface ImportedTask {
  title: string;
  notes: string;
  priority: Priority;
  /** An existing category, or a name that will become a new one. */
  categoryId: string | null;
  newCategory: string | null;
  startAt: number | null;
  dueAt: number | null;
  tz: string;
  estimateMin: number | null;
  recurrence: RecurrenceRule | null;
  /** Null: the usual reminders. */
  reminders: number[] | null;
  subtasks: { title: string; done: boolean }[];
  /** What was not understood or looks wrong, in plain words. The task can still be added. */
  warnings: string[];
  /** Left out unless the user ticks it (already done, or already on the list). */
  skip: boolean;
}
export interface ImportResult {
  tasks: ImportedTask[];
  error: string | null;
  kind: "json" | "table" | "lines";
  /** Dates such as 03/04/2027 can mean two days: the user says which. */
  ambiguousDates: boolean;
  /** Entries without a title. */
  untitled: number;
}
export interface ImportContext {
  now: number;
  zone: string;
  categories: Category[];
  tasks: Task[];
  workEndHour: number;
  /** 03/04/2027 is 3 April (true) or March 4 (false). */
  dayFirst: boolean;
  /** Understands "tomorrow 5pm": the same reader as Quick add. */
  spoken?: (text: string) => number | null;
}

export const MAX_TASKS = 200;
const BLANK_DATE = "YYYY-MM-DD HH:MM";

type Field = "title" | "notes" | "priority" | "category" | "start" | "startTime" | "due" | "dueTime" | "duration" | "zone" | "repeat" | "reminders" | "subtasks" | "status";
const NAMES: Record<Field, string[]> = {
  title: ["title", "task", "taskname", "tasktitle", "name", "todo", "activity", "subject", "what"],
  notes: ["notes", "note", "description", "details", "comments", "comment", "remarks"],
  priority: ["priority", "importance", "urgency"],
  category: ["category", "categoryname", "project", "group", "type"],
  start: ["start", "startat", "startdate", "startdatetime", "begin", "scheduled", "when"],
  startTime: ["starttime"],
  due: ["due", "dueat", "duedate", "duedatetime", "deadline", "date", "enddate", "finish"],
  dueTime: ["duetime", "time", "endtime", "deadlinetime"],
  duration: ["duration", "durationminutes", "durationmin", "durationmins", "minutes", "estimate", "estimateminutes", "estimatemin", "estimatedtime", "length", "timeneeded"],
  zone: ["timezone", "zone", "tz"],
  repeat: ["repeat", "repeats", "recurrence", "recurring", "frequency"],
  reminders: ["reminders", "reminder", "remindersminutesbefore", "reminderminutesbefore", "remindme"],
  subtasks: ["subtasks", "subtask", "checklist", "steps"],
  status: ["status", "done", "completed", "state"],
};
const FIELD = new Map(Object.entries(NAMES).flatMap(([f, names]) => names.map((n) => [n, f as Field] as const)));
const keyOf = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "");
const fieldOf = (k: string) => FIELD.get(keyOf(k));

/* ── what the user copies ── */

export const EXCEL_HEADINGS = ["Title", "Notes", "Priority", "Category", "Start", "Due", "Duration (minutes)", "Time zone", "Repeat", "Reminders (minutes before)", "Subtasks"];

export function jsonForm(zone: string): string {
  return JSON.stringify([{ title: "", notes: "", priority: "medium", category: "Work", start: BLANK_DATE, due: BLANK_DATE, duration_minutes: 60, time_zone: zone, repeat: "none", reminders_minutes_before: [10], subtasks: ["", ""] }], null, 2);
}

/** The same form with an explanation, to hand to ChatGPT, Claude or a colleague together with the raw notes. */
export function jsonRequest(zone: string, categories: Category[], now: number): string {
  return `Turn my notes below into tasks. Answer with only a JSON list in this form, one entry for each task:

${jsonForm(zone)}

Rules:
- "title" is required. Leave out any other field you have no information for. Do not guess dates.
- "priority" is one of: critical, high, medium, low.
- "category" is one of: ${categories.map((c) => c.name).join(", ")}; or a short new name.
- "start" (when I will do it) and "due" (the deadline) look like ${DateTime.fromMillis(now, { zone }).toFormat("yyyy-MM-dd HH:mm")}, in the time zone of "time_zone".
- "repeat" is one of: none, daily, weekdays, weekly, monthly, yearly; or for example "weekly on Mon, Thu".
- "reminders_minutes_before" counts back from "due".
- Today is ${DateTime.fromMillis(now, { zone }).toFormat("cccc d LLLL yyyy")}.

My notes:
`;
}

/* ── reading values ── */

const text = (v: unknown): string => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)).trim();
const blank = (v: unknown) => v == null || (Array.isArray(v) && !v.length) || /^(|-|n\/?a|none|null|yyyy-mm-dd.*)$/i.test(text(v));

const PRIORITY: Record<string, Priority> = { critical: "critical", urgent: "critical", highest: "critical", high: "high", important: "high", medium: "medium", med: "medium", normal: "medium", moderate: "medium", low: "low", lowest: "low", minor: "low" };
const ZONES: Record<string, string> = {
  eat: "Africa/Nairobi", kenya: "Africa/Nairobi", nairobi: "Africa/Nairobi",
  cst: "America/Chicago", cdt: "America/Chicago", ct: "America/Chicago", central: "America/Chicago", texas: "America/Chicago",
  est: "America/New_York", edt: "America/New_York", et: "America/New_York", eastern: "America/New_York",
  mst: "America/Denver", mdt: "America/Denver", mt: "America/Denver", mountain: "America/Denver",
  pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pt: "America/Los_Angeles", pacific: "America/Los_Angeles",
  gmt: "UTC", utc: "UTC", uk: "Europe/London", london: "Europe/London",
};
function readZone(v: string): string | null {
  const k = v.toLowerCase().replace(/\s*time$/, "").trim();
  return ZONES[k] ?? PLACES.find((p) => p.name.toLowerCase() === k)?.zone ?? (normalizeZone(v, "") || null);
}

/** "90", "1h 30m", "1:30", "2 hours", "45 min" → minutes. */
export function readMinutes(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? Math.round(v) : null;
  const s = text(v).toLowerCase();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s) > 0 ? Math.round(Number(s)) : null;
  const clock = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]) || null;
  let total = 0;
  const rest = s.replace(/(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m)\b/g, (_, n: string, u: string) => {
    total += Number(n) * (u[0] === "d" ? 1440 : u[0] === "h" ? 60 : 1);
    return "";
  });
  return total > 0 && !/[a-z0-9]/.test(rest.replace(/\band\b|\bbefore\b/g, "")) ? Math.round(total) : null;
}

const SLASH = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/;
const TIMES = ["H:mm:ss", "H:mm", "h:mm:ss a", "h:mm a", "h:mma", "h a", "ha"];
const DAYS = ["yyyy-M-d", "yyyy/M/d", "d LLL yyyy", "d LLLL yyyy", "d-LLL-yyyy", "d-LLL-yy", "LLL d yyyy", "LLLL d yyyy", "LLL d, yyyy", "LLLL d, yyyy"];

/** A date and time in `zone`; a date alone means the end of the working day (due) or null hours (start). */
export function readDate(raw: unknown, time: unknown, zone: string, ctx: ImportContext, dateOnlyHour: number): number | null {
  if (typeof raw === "number" || /^\d{5}(\.\d+)?$/.test(text(raw))) {
    // the number Excel keeps for a date: days since 30 December 1899
    const n = Number(raw);
    if (n > 1e11) return n; // milliseconds
    if (n < 20_000 || n > 80_000) return null;
    const d = DateTime.fromObject({ year: 1899, month: 12, day: 30 }, { zone: "UTC" }).plus({ days: Math.floor(n), minutes: Math.round((n % 1) * 1440) });
    const own = n % 1 ? d.hour * 60 + d.minute : (readClock(time) ?? dateOnlyHour * 60);
    return DateTime.fromObject({ year: d.year, month: d.month, day: d.day }, { zone }).plus({ minutes: own }).toMillis();
  }
  let s = text(raw).replace(/\s+/g, " ").replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,? (?=\d|[a-z]{3,9} \d)/i, "");
  // with its own offset: exactly that moment
  if (/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:?\d\d)$/i.test(s)) {
    const d = DateTime.fromISO(s);
    return d.isValid ? d.toMillis() : null;
  }
  s = s.replace(/^(\d{4}-\d{1,2}-\d{1,2})T/, "$1 ").replace(/\.\d{3}$/, "").replace(/(\d) ?([ap])\.?m\.?$/i, (_, d: string, x: string) => `${d} ${x.toUpperCase()}M`);
  const slash = SLASH.exec(s);
  if (slash) {
    const [a, b] = [Number(slash[1]), Number(slash[2])];
    const dayFirst = a > 12 ? true : b > 12 ? false : ctx.dayFirst;
    const year = slash[3].length === 2 ? `20${slash[3]}` : slash[3];
    s = `${year}-${dayFirst ? b : a}-${dayFirst ? a : b}${s.slice(slash[0].length).replace(/^,/, "")}`;
  }
  for (const f of DAYS) {
    const d = DateTime.fromFormat(s, f, { zone, locale: "en" });
    if (d.isValid) return d.plus({ minutes: readClock(time) ?? dateOnlyHour * 60 }).toMillis();
    for (const t of TIMES) {
      const dt = DateTime.fromFormat(s, `${f} ${t}`, { zone, locale: "en" });
      if (dt.isValid) return dt.toMillis();
    }
  }
  return ctx.spoken?.([text(raw), text(time)].filter(Boolean).join(" ")) ?? null;
}
/** A time of day in minutes: "17:00", "5 PM", or the fraction of a day Excel keeps. */
function readClock(v: unknown): number | null {
  if (blank(v)) return null;
  if (typeof v === "number" && v >= 0 && v < 1) return Math.round(v * 1440);
  const s = text(v).replace(/(\d) ?([ap])\.?m\.?$/i, (_, d: string, x: string) => `${d} ${x.toUpperCase()}M`);
  for (const f of TIMES) {
    const d = DateTime.fromFormat(s, f, { locale: "en" });
    if (d.isValid) return d.hour * 60 + d.minute;
  }
  return null;
}

const FREQ: Record<string, Frequency> = { daily: "daily", day: "daily", weekday: "weekdays", weekdays: "weekdays", workdays: "weekdays", weekly: "weekly", week: "weekly", monthly: "monthly", month: "monthly", yearly: "yearly", annually: "yearly", year: "yearly" };
const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export function readRepeat(v: unknown): RecurrenceRule | null {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const r = v as Record<string, unknown>;
    const freq = FREQ[text(r.freq ?? r.frequency).toLowerCase()];
    return freq ? { freq, interval: Math.max(1, Number(r.interval) || 1) } : null;
  }
  const s = text(v).toLowerCase();
  const m = /^(?:every\s+)?(?:(\d+|other)\s+)?(day|week|month|year|weekday|daily|weekly|weekdays|workdays|monthly|yearly|annually)s?\b(.*)$/.exec(s);
  const days = [...new Set((s.match(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*/g) ?? []).map((d) => WEEKDAYS.indexOf(d.slice(0, 3)) + 1))].sort();
  if (!m) return days.length && /^every\b/.test(s) ? { freq: "weekly", interval: 1, byWeekday: days } : null;
  const freq = FREQ[m[2]];
  return { freq, interval: m[1] === "other" ? 2 : Math.max(1, Number(m[1]) || 1), ...(freq === "weekly" && days.length ? { byWeekday: days } : {}) };
}

/* ── reading the whole ── */

type Row = { key: string; value: unknown }[];

/** Rows copied from Excel (tabs) or a CSV: quoted cells may hold line breaks. */
export function readTable(src: string): string[][] {
  const tab = src.includes("\t");
  const sep = tab ? "\t" : ",";
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const s = src.replace(/\r\n?/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep || c === "\n") {
      rows[rows.length - 1].push(cell.trim());
      cell = "";
      if (c === "\n") rows.push([]);
    } else cell += c;
  }
  rows[rows.length - 1].push(cell.trim());
  return rows.filter((r) => r.some((x) => x !== ""));
}

/** JSON as people and assistants really write it: in a ``` block, between sentences, with curly quotes or a comma too many. */
function readJson(src: string): { value?: unknown; error?: string } {
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(src);
  let s = (fence ? fence[1] : src).trim();
  const first = s.search(/[[{]/);
  const last = Math.max(s.lastIndexOf("]"), s.lastIndexOf("}"));
  if (first < 0) return { error: "No JSON was found." };
  s = s.slice(first, last > first ? last + 1 : undefined);
  const tries = [s, s.replace(/[“”„]/g, '"'), s.replace(/[“”„]/g, '"').replace(/,(\s*[\]}])/g, "$1")];
  let message = "";
  for (const t of tries) {
    try {
      return { value: JSON.parse(t) };
    } catch (e) {
      message = e instanceof Error ? e.message : String(e);
      const at = /position (\d+)/.exec(message);
      message = at ? `near line ${t.slice(0, Number(at[1])).split("\n").length}` : "";
    }
  }
  return { error: `This JSON cannot be read${message ? ` (${message})` : ""}. Look for a missing quote mark, comma or bracket.` };
}

/** Whether pasted text is a filled-in form or a table rather than the name of one task. */
export function looksLikeImport(src: string): boolean {
  const s = src.trim();
  if (/^(```(json)?\s*)?[[{][\s\S]*"[\s\S]*:[\s\S]*[\]}]\s*(```)?$/i.test(s)) return true;
  return s.includes("\t") && s.includes("\n") && readTable(s).length > 1;
}

export function readTasks(src: string, ctx: ImportContext): ImportResult {
  const s = src.trim();
  const none = (kind: ImportResult["kind"], error: string | null): ImportResult => ({ tasks: [], error, kind, ambiguousDates: false, untitled: 0 });
  if (!s) return none("lines", null);
  let rows: Row[];
  let kind: ImportResult["kind"];
  if (/^```|^[[{]/.test(s) || /```(json)?\s*[[{]|\n\s*[[{]\s*\n?\s*["{]/i.test(s)) {
    kind = "json";
    const { value, error } = readJson(s);
    if (error) return none(kind, error);
    const inner = value && typeof value === "object" && !Array.isArray(value) && Array.isArray((value as { tasks?: unknown }).tasks) ? (value as { tasks: unknown[] }).tasks : value;
    const list = Array.isArray(inner) ? inner : [inner];
    rows = list.map((x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.entries(x).map(([key, v]) => ({ key, value: v })) : [{ key: "title", value: x }]));
  } else {
    const table = readTable(s);
    const isTable = s.includes("\t") || (table[0].length > 1 && table[0].some((h) => fieldOf(h) === "title"));
    if (!isTable) {
      kind = "lines";
      rows = s.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim()).filter(Boolean).map((l) => [{ key: "title", value: l }]);
    } else {
      kind = "table";
      if (!table[0].some((h) => fieldOf(h) === "title")) return none(kind, "The first row must hold the headings, with one called Title. Press “Copy Excel headings”, paste them into the first row in Excel, and copy the rows again together with them.");
      rows = table.slice(1).map((r) => table[0].map((key, i) => ({ key, value: r[i] ?? "" })));
      if (!rows.length) return none(kind, "Only headings were copied. Copy the rows below them too.");
    }
  }
  if (rows.length > MAX_TASKS) return none(kind, `That is ${rows.length} tasks. At most ${MAX_TASKS} can be added at once.`);

  const open = new Set(ctx.tasks.filter((t) => !t.deletedAt && !t.archivedAt && t.status !== "done").map((t) => t.title.trim().toLowerCase()));
  let ambiguousDates = false;
  let untitled = 0;
  const tasks: ImportedTask[] = [];
  for (const row of rows) {
    const warnings: string[] = [];
    const got = new Map<Field, unknown>();
    const extra: string[] = [];
    for (const { key, value } of row) {
      const f = fieldOf(key);
      if (f && !got.has(f)) { if (!blank(value)) got.set(f, value); }
      else if (key.trim() && !blank(value)) extra.push(`${key.trim()}: ${text(value)}`); // nothing is lost: it goes to the notes
    }
    const title = text(got.get("title"));
    if (!title) {
      if (got.size || extra.length) untitled++;
      continue;
    }
    let tz = ctx.zone;
    if (got.has("zone")) {
      const z = readZone(text(got.get("zone")));
      if (z) tz = z;
      else warnings.push(`Time zone “${text(got.get("zone"))}” is not known, so your own is used`);
    }
    const p = text(got.get("priority")).toLowerCase();
    if (p && !PRIORITY[p]) warnings.push(`Priority “${text(got.get("priority"))}” is not known, so it is Medium`);
    const c = text(got.get("category"));
    const cat = c ? ctx.categories.find((x) => x.name.toLowerCase() === c.toLowerCase() || x.id === c) : undefined;

    const date = (f: "start" | "due", time: "startTime" | "dueTime", hour: number) => {
      if (!got.has(f)) return null;
      const raw = got.get(f);
      const m = SLASH.exec(text(raw));
      if (m && Number(m[1]) <= 12 && Number(m[2]) <= 12 && m[1] !== m[2]) ambiguousDates = true;
      const ms = readDate(raw, got.get(time), tz, ctx, hour);
      if (ms == null) warnings.push(`${f === "due" ? "Due" : "Start"} “${text(raw)}” is not a date NEXUS can read, so it is left empty`);
      return ms;
    };
    const dueAt = date("due", "dueTime", ctx.workEndHour);
    let startAt = date("start", "startTime", 9);
    if (startAt != null && startAt < ctx.now) {
      warnings.push("Its start has passed, so NEXUS finds a new time");
      startAt = null;
    }
    if (dueAt != null && dueAt < ctx.now) warnings.push("Its due time has passed: it will be late");
    const estimateMin = got.has("duration") ? readMinutes(got.get("duration")) : null;
    if (got.has("duration") && estimateMin == null) warnings.push(`Duration “${text(got.get("duration"))}” is not a length of time, so it is left empty`);
    if (startAt != null && dueAt != null && startAt + (estimateMin ?? 60) * 60_000 > dueAt) warnings.push("It would end after its due time");
    let recurrence = got.has("repeat") && !/^(no|never|once|false)$/i.test(text(got.get("repeat"))) ? readRepeat(got.get("repeat")) : null;
    if (got.has("repeat") && !recurrence && !/^(no|never|once|false)$/i.test(text(got.get("repeat")))) warnings.push(`Repeat “${text(got.get("repeat"))}” is not known, so it does not repeat`);
    if (recurrence && dueAt == null) {
      warnings.push("It needs a due date to repeat");
      recurrence = null;
    }
    let reminders: number[] | null = null;
    if (got.has("reminders")) {
      const v = got.get("reminders");
      const parts = Array.isArray(v) ? v : text(v).split(/[,;|]/);
      const zero = (x: unknown) => text(x) === "0";
      const mins = parts.map((x) => (zero(x) ? 0 : readMinutes(x)));
      reminders = [...new Set(mins.filter((x): x is number => x != null))];
      if (mins.includes(null)) warnings.push("A reminder is not a number of minutes, so it is left out");
      if (reminders.length && dueAt == null) warnings.push("Reminders need a due date");
    }
    const sub = got.get("subtasks");
    const subtasks = (Array.isArray(sub) ? sub : sub == null ? [] : text(sub).split(/\s*(?:\n|;|\|)\s*/))
      .map((x) => (x && typeof x === "object" ? { title: text((x as Record<string, unknown>).title ?? (x as Record<string, unknown>).name), done: (x as Record<string, unknown>).done === true } : { title: text(x).replace(/^(?:[-*•]|\d+[.)])\s+/, ""), done: false }))
      .filter((x) => x.title);

    let skip = false;
    if (/^(done|complete|completed|finished|closed|yes|true|x|100%)$/i.test(text(got.get("status")))) {
      warnings.push("Marked as done in your list");
      skip = true;
    }
    const name = title.toLowerCase();
    if (open.has(name)) {
      warnings.push("You already have an open task with this name");
      skip = true;
    }
    open.add(name);
    tasks.push({
      title, notes: [text(got.get("notes")), ...extra].filter(Boolean).join("\n"), priority: PRIORITY[p] ?? "medium",
      categoryId: cat?.id ?? null, newCategory: c && !cat ? c.slice(0, 40) : null,
      startAt, dueAt, tz, estimateMin, recurrence, reminders, subtasks, warnings, skip,
    });
  }
  const error = tasks.length ? null : kind === "json" ? "No task has a title yet. Fill in “title” for each one." : "No task has a title yet.";
  return { tasks, error, kind, ambiguousDates, untitled };
}

/** What was read, as JSON in the form's own shape: turns rows from Excel into JSON. */
export function toJson(tasks: ImportedTask[], categories: Category[]): string {
  const at = (ms: number | null, zone: string) => (ms == null ? undefined : DateTime.fromMillis(ms, { zone }).toFormat("yyyy-MM-dd HH:mm"));
  return JSON.stringify(
    tasks.map((t) => ({
      title: t.title,
      notes: t.notes || undefined,
      priority: t.priority,
      category: t.newCategory ?? categories.find((c) => c.id === t.categoryId)?.name,
      start: at(t.startAt, t.tz),
      due: at(t.dueAt, t.tz),
      duration_minutes: t.estimateMin ?? undefined,
      time_zone: t.tz,
      repeat: t.recurrence ? repeatText(t.recurrence) : undefined,
      reminders_minutes_before: t.reminders ?? undefined,
      subtasks: t.subtasks.length ? t.subtasks.map((s) => s.title) : undefined,
    })),
    null,
    2,
  );
}
export function repeatText(r: RecurrenceRule): string {
  const unit = { daily: "day", weekly: "week", monthly: "month", yearly: "year", weekdays: "weekday" }[r.freq];
  const base = r.interval > 1 && r.freq !== "weekdays" ? `every ${r.interval} ${unit}s` : r.freq;
  return r.byWeekday?.length ? `${base} on ${r.byWeekday.map((d) => WEEKDAYS[d - 1][0].toUpperCase() + WEEKDAYS[d - 1].slice(1)).join(", ")}` : base;
}
