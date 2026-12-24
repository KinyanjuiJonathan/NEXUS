import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { occurrencesBetween } from "./recurrence";
import { DEFAULT_ROUTINE, normalizeRoutine, wakeAt } from "./routine";
import { KENYA_ZONE, TEXAS_CENTRAL, clockFor, zoneDiffHours } from "./time";
import { hoursFor, type WorkHours, type WorkPlans } from "./workPlan";

const at = (iso: string, zone: string) => DateTime.fromISO(iso, { zone }).toMillis();
const show = (ms: number, zone: string) => DateTime.fromMillis(ms, { zone }).toFormat("ccc HH:mm");
const base: WorkHours = { zone: KENYA_ZONE, startHour: 9, endHour: 17, days: [1, 2, 3, 4, 5] };

describe("Texas time follows the real clock changes (1 November 2026, 14 March 2027)", () => {
  it("shows the right time to the minute on both sides of each change", () => {
    const tx = (ms: number) => { const c = clockFor(TEXAS_CENTRAL, ms, true); return `${c.time} ${c.meridiem} ${c.abbr}`; };
    expect(tx(Date.UTC(2026, 10, 1, 6, 59))).toBe("1:59 AM CDT");
    expect(tx(Date.UTC(2026, 10, 1, 7, 0))).toBe("1:00 AM CST");
    expect(tx(Date.UTC(2026, 11, 24, 17, 42))).toBe("11:42 AM CST");
    expect(tx(Date.UTC(2027, 2, 14, 7, 59))).toBe("1:59 AM CST");
    expect(tx(Date.UTC(2027, 2, 14, 8, 0))).toBe("3:00 AM CDT");
    expect(zoneDiffHours(TEXAS_CENTRAL, KENYA_ZONE, Date.UTC(2026, 9, 20))).toBe(8);
    expect(zoneDiffHours(TEXAS_CENTRAL, KENYA_ZONE, Date.UTC(2026, 10, 20))).toBe(9);
  });

  it("keeps hours given in Texas time at the same Texas time, and hours given in Kenya time in Kenya", () => {
    const plan = (zone: string): WorkPlans => ({ "2026-10-30": { start: at("2026-10-30T08:00", TEXAS_CENTRAL), end: at("2026-10-30T16:00", TEXAS_CENTRAL), zone } });
    const tx = { ...base, plans: plan(TEXAS_CENTRAL) };
    expect(show(hoursFor("2026-10-31", tx)!.start, KENYA_ZONE)).toBe("Sat 16:00");
    for (const day of ["2026-11-01", "2026-11-02", "2026-12-24"]) {
      const h = hoursFor(day, tx)!;
      expect(show(h.start, TEXAS_CENTRAL).slice(4)).toBe("08:00");
      expect(show(h.start, KENYA_ZONE).slice(4)).toBe("17:00");
      expect(h.end - h.start).toBe(8 * 3600_000);
    }
    expect(show(hoursFor("2026-11-02", { ...base, plans: plan(KENYA_ZONE) })!.start, KENYA_ZONE)).toBe("Mon 16:00");
  });

  it("handles Texas hours that fall on the previous Texas day", () => {
    // 02:00 in Nairobi on the 30th is 18:00 on the 29th in Texas
    const plans: WorkPlans = { "2026-10-30": { start: at("2026-10-29T18:00", TEXAS_CENTRAL), end: at("2026-10-29T22:00", TEXAS_CENTRAL), zone: TEXAS_CENTRAL } };
    expect(show(hoursFor("2026-11-03", { ...base, plans })!.start, TEXAS_CENTRAL)).toBe("Mon 18:00");
    expect(show(hoursFor("2026-11-03", { ...base, plans })!.start, KENYA_ZONE)).toBe("Tue 03:00");
  });

  it("starts the weekly hours and the routine at the set clock time on the day of the change itself", () => {
    const week = { 7: [9 * 60, 17 * 60] as [number, number] };
    const routine = normalizeRoutine({ ...DEFAULT_ROUTINE, zone: TEXAS_CENTRAL, wake: 7 * 60 });
    for (const day of ["2026-11-01", "2027-03-14"]) {
      const h = hoursFor(day, { ...base, zone: TEXAS_CENTRAL, week })!;
      expect([show(h.start, TEXAS_CENTRAL), show(h.end, TEXAS_CENTRAL)]).toEqual(["Sun 09:00", "Sun 17:00"]);
      expect(show(wakeAt(day, routine), TEXAS_CENTRAL)).toBe("Sun 07:00");
    }
  });

  it("keeps a repeating Texas appointment at its Texas time", () => {
    const from = at("2026-10-30T15:00", TEXAS_CENTRAL);
    const days = occurrencesBetween(from, TEXAS_CENTRAL, { freq: "daily", interval: 1 } as never, from, from + 5 * 86_400_000);
    expect(days.length).toBeGreaterThan(3);
    expect(new Set(days.map((d) => show(d, TEXAS_CENTRAL).slice(4)))).toEqual(new Set(["15:00"]));
  });
});
