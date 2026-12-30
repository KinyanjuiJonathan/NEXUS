import { describe, expect, it } from "vitest";
import type { Occurrence } from "@/data/types";
import { boardDay, dropTime, without } from "./cardBoard";

const H = 3600_000;
const o = (id: string, from: number, to: number) => ({ event: { id }, start: from * H, end: to * H }) as unknown as Occurrence;
const day = { from: 0, to: 24 * H, work: [{ start: 9 * H, end: 17 * H }], taken: [{ start: 12 * H, end: 13 * H }] };

describe("the card board", () => {
  it("leaves out the time that is taken, overlaps included", () => {
    expect(without([{ start: 0, end: 10 }], [{ start: 6, end: 8 }, { start: 2, end: 4 }, { start: 3, end: 5 }])).toEqual([{ start: 0, end: 2 }, { start: 5, end: 6 }, { start: 8, end: 10 }]);
  });

  it("puts the present moment after what has started and before what is to come", () => {
    const { items, freeMs } = boardDay({ ...day, occ: [o("c", 15, 16), o("a", 9, 10), o("b", 10, 11.5)], now: 11 * H });
    expect(items.map((i) => (i.kind === "card" ? i.occ.event.id : `${i.kind}@${i.start / H}`))).toEqual(["a", "b", "now@11", "free@11.5", "free@13", "c", "free@16"]);
    expect(freeMs).toBe(3.5 * H);
  });

  it("shows the marker in a gap, and only on today", () => {
    expect(boardDay({ ...day, occ: [], now: 10 * H }).items.map((i) => i.kind)).toEqual(["now", "free", "free"]);
    const other = boardDay({ ...day, from: 24 * H, to: 48 * H, work: [{ start: 33 * H, end: 41 * H }], taken: [], occ: [], now: 10 * H });
    expect(other.items.map((i) => i.kind)).toEqual(["free"]);
    // a past day has no free time left
    expect(boardDay({ ...day, occ: [], now: 30 * H }).items).toEqual([]);
  });

  it("a card dropped on a day keeps its time, or takes the first slot it fits in", () => {
    const free = [{ start: 9 * H, end: 9.5 * H }, { start: 13 * H, end: 17 * H }];
    const d = { durationMs: H, others: [o("x", 10, 11)], free, now: 0 };
    expect(dropTime({ ...d, sameTime: 14 * H })).toBe(14 * H);
    expect(dropTime({ ...d, sameTime: 10.5 * H })).toBe(13 * H);
    expect(dropTime({ ...d, sameTime: 14 * H, now: 15 * H, free: [{ start: 15 * H, end: 17 * H }] })).toBe(15 * H);
    expect(dropTime({ ...d, sameTime: 10.5 * H, free: [] })).toBe(10.5 * H);
  });
});
