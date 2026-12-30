import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { pcDaily, pcTotals, type PcDay } from "./pcTime";

const NBO = "Africa/Nairobi";
const at = (iso: string) => DateTime.fromISO(iso, { zone: NBO }).toMillis();
const H = 3_600_000;

describe("computer on and idle time", () => {
  it("splits at the user's midnight, not at the UTC one the records use", () => {
    // on from 22:00 to 04:00 in Nairobi; idle from 23:30 to 01:00. UTC midnight is 03:00 there.
    const days: PcDay[] = [
      { id: "a", on: [[at("2026-12-29T22:00"), at("2026-12-30T03:00")]], idle: [[at("2026-12-29T23:30"), at("2026-12-30T01:00")]] },
      { id: "b", on: [[at("2026-12-30T03:00"), at("2026-12-30T04:00")]], idle: [] },
    ];
    const [mon, tue] = pcDaily(days, 2, at("2026-12-30T12:00"), NBO);
    expect([mon.onMs, mon.idleMs]).toEqual([2 * H, H / 2]);
    expect([tue.onMs, tue.idleMs]).toEqual([4 * H, H]);
    expect(tue.spells).toEqual([{ start: at("2026-12-30T00:00"), end: at("2026-12-30T01:00") }]);
  });
  it("counts an overlap once, and idle is never more than on", () => {
    const t = at("2026-12-30T10:00");
    const r = pcTotals([{ id: "a", on: [[t, t + H], [t + H / 2, t + 2 * H]], idle: [[t, t + H], [t + H, t + 3 * H]] }], t - H, t + 9 * H);
    expect(r).toMatchObject({ onMs: 3 * H, idleMs: 3 * H });
    expect(r.spells).toHaveLength(1);
    expect(pcTotals([], 0, 1)).toEqual({ onMs: 0, idleMs: 0, sleepMs: 0, spells: [] });
    // asleep is a figure of its own, also over midnight
    expect(pcTotals([{ id: "b", on: [[t, t + H]], idle: [], sleep: [[t - 3 * H, t]] }], t - H, t + H)).toMatchObject({ onMs: H, idleMs: 0, sleepMs: H });
  });
});
