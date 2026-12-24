import { DateTime } from "luxon";
import { atMinutes, normalizeZone } from "@/lib/time";
import { routineWork, type Routine } from "@/lib/routine";

/**
 * When the user intends to work.
 *
 * Working hours are not a fixed 9-to-5: each day can have its own plan (a
 * start and an end as instants, so "8 AM Texas time" and "5 PM Kenya time"
 * are the same thing), or be a day off. A day without a plan follows the most
 * recent plan's pattern, weekends included; only when no plan was ever given
 * do the fixed hours and working days from Settings apply.
 */

export type DayPlan = { start: number; end: number; zone: string } | { off: true };
export type WorkPlans = Record<string, DayPlan>;
/**
 * Usual hours for each weekday (ISO 1 = Monday … 7 = Sunday): start and end in
 * minutes after midnight in the home zone, or "off". An end at or before the
 * start runs into the next day. Weekdays without an entry follow the latest
 * day plan, then the fixed hours.
 */
export type WorkWeek = Partial<Record<number, [number, number] | "off">>;

export interface WorkHours {
  zone: string;
  startHour: number;
  endHour: number;
  /** ISO weekdays (1 = Monday) used when there is no plan at all. */
  days: number[];
  /** Plans by ISO date in `zone`. */
  plans?: WorkPlans;
  /** Usual hours per weekday. */
  week?: WorkWeek;
  /** The daily routine: its work sessions are the working time of any day without hours of its own. */
  routine?: Routine;
}

interface Interval {
  start: number;
  end: number;
}

const isOff = (p: DayPlan | undefined): p is { off: true } => !!p && "off" in p;

export const dayKey = (ms: number, zone: string) => DateTime.fromMillis(ms, { zone }).toISODate()!;
export const isoWeekday = (ms: number, zone: string) => DateTime.fromMillis(ms, { zone }).weekday;

/**
 * The hours a day without its own plan follows: those of the latest planned day, at the same clock
 * time in the zone they were given in. Hours given as 8 AM Texas time stay 8 AM in Texas when the
 * clocks change there, so in Kenya they move from 4 PM to 5 PM on the first Sunday of November.
 */
export function usualHours(key: string, plans: WorkPlans | undefined, zone: string): Interval | null {
  if (!plans) return null;
  const from = Object.keys(plans).filter((k) => !isOff(plans[k])).sort().pop();
  if (!from) return null;
  const p = plans[from] as { start: number; end: number; zone: string };
  const wall = DateTime.fromMillis(p.start, { zone: normalizeZone(p.zone, zone) });
  // the clock time can belong to the day before or after the home-zone day it was planned for
  const utcDay = (iso: string) => DateTime.fromISO(iso, { zone: "utc" });
  const shift = Math.round(utcDay(wall.toISODate()!).diff(utcDay(from), "days").days);
  const start = atMinutes(DateTime.fromISO(key, { zone: wall.zoneName! }).plus({ days: shift }), wall.hour * 60 + wall.minute).toMillis();
  return { start, end: start + Math.max(0, p.end - p.start) };
}

/** Working time of the day `key` (ISO date in the home zone), or null for a day off. `planned` says whether the user set it. */
export function hoursFor(key: string, wh: WorkHours): (Interval & { planned: boolean }) | null {
  const own = wh.plans?.[key];
  if (isOff(own)) return null;
  if (own) return { start: own.start, end: own.end, planned: true };
  const day = DateTime.fromISO(key, { zone: wh.zone }).startOf("day");
  const weekly = wh.week?.[day.weekday];
  if (weekly === "off") return null;
  if (weekly) {
    const start = atMinutes(day, weekly[0]).toMillis();
    const end = atMinutes(day, weekly[1] > weekly[0] ? weekly[1] : weekly[1] + 24 * 60).toMillis();
    return { start, end, planned: false };
  }
  if (wh.routine?.enabled) {
    const spans = routineSpans(key, wh);
    return spans.length ? { start: spans[0].start, end: spans[spans.length - 1].end, planned: false } : null;
  }
  const usual = usualHours(key, wh.plans, wh.zone);
  if (usual) return { ...usual, planned: false };
  if (!wh.days.includes(day.weekday)) return null;
  const start = day.set({ hour: Math.min(23, wh.startHour) }).toMillis();
  const end = wh.endHour >= 24 ? day.plus({ days: 1 }).toMillis() : day.set({ hour: wh.endHour }).toMillis();
  return { start, end: Math.max(start, end), planned: false };
}

/** Working time overlapping [from, to), one interval per working day, earliest first. */
export function workWindows(from: number, to: number, wh: WorkHours): Interval[] {
  const out: Interval[] = [];
  // a plan can run past midnight, so the day before `from` may still be under way
  let d = DateTime.fromMillis(from, { zone: wh.zone }).startOf("day").minus({ days: 1 });
  for (let i = 0; i < 64 && d.toMillis() < to; i++, d = d.plus({ days: 1 })) {
    const key = d.toISODate()!;
    // The routine's day has a lunch in the middle, so it is two stretches of work, not one.
    const own = wh.plans?.[key] ?? wh.week?.[d.weekday];
    const parts = !own && wh.routine?.enabled ? routineSpans(key, wh) : [hoursFor(key, wh)];
    for (const h of parts) if (h && h.end > from && h.start < to && h.end > h.start) out.push({ start: h.start, end: h.end });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The routine's working stretches that begin on the home-zone day `key`. */
function routineSpans(key: string, wh: WorkHours): Interval[] {
  const r = wh.routine!;
  const day = DateTime.fromISO(key, { zone: wh.zone }).startOf("day");
  const from = day.toMillis();
  const to = day.plus({ days: 1 }).toMillis();
  const out: Interval[] = [];
  // the routine's own calendar day can straddle two home-zone days
  for (const k of new Set([day.setZone(r.zone).toISODate()!, day.plus({ days: 1 }).minus({ milliseconds: 1 }).setZone(r.zone).toISODate()!])) {
    for (const s of routineWork(k, r)) if (s.start >= from && s.start < to) out.push(s);
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Working hours as the schedulers need them, from the settings. */
export function workHours(s: { homeZone: string; workStartHour: number; workEndHour: number; workDays: number[]; workPlans?: WorkPlans; workWeek?: WorkWeek; routine?: Routine }): WorkHours {
  return { zone: s.homeZone, startHour: s.workStartHour, endHour: s.workEndHour, days: s.workDays, plans: s.workPlans, week: s.workWeek, routine: s.routine };
}

/** Plans worth keeping: the last two weeks and everything ahead. */
export function prunePlans(plans: WorkPlans, now: number, zone: string): WorkPlans {
  const cutoff = DateTime.fromMillis(now, { zone }).minus({ days: 14 }).toISODate()!;
  return Object.fromEntries(Object.entries(plans).filter(([k]) => k >= cutoff));
}
