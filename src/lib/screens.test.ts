import { describe, expect, it } from "vitest";
import { fromWindow, itemProblem, monitorOf, normalizeLayouts, snapZone, splitArgs, spread, zoneName, type Monitor, type ScreenItem } from "./screens";

const M: Monitor[] = [
  { name: "A", x: 0, y: 0, w: 1920, h: 1040, primary: true },
  { name: "B", x: 1920, y: 0, w: 1920, h: 1040, primary: false },
];
const it0 = (p: Partial<ScreenItem> = {}): ScreenItem => ({ id: "1", kind: "rustdesk", label: "PC", program: "", args: "", target: "123 456 789", monitor: "A", zone: { x: 0, y: 0, w: 1, h: 1 }, ...p });

describe("Screens", () => {
  it("snaps to halves, corners and the whole screen", () => {
    expect([snapZone(0.1, 0.5), snapZone(0.9, 0.1), snapZone(0.5, 0.5), snapZone(0.5, 0.9)].map(zoneName)).toEqual(["Left half", "Top right", "Whole screen", "Bottom half"]);
  });
  it("spreads windows over the monitors without overlap", () => {
    for (const n of [1, 2, 3, 5, 9]) {
      const out = spread(Array.from({ length: n }, (_, i) => it0({ id: String(i) })), M);
      expect(out).toHaveLength(n);
      for (const m of ["A", "B"]) {
        const z = out.filter((i) => i.monitor === m).map((i) => i.zone);
        if (z.length) expect(z.reduce((a, q) => a + q.w * q.h, 0)).toBeCloseTo(1);
      }
    }
  });
  it("uses the main monitor when its own is not connected", () => {
    expect(monitorOf(it0({ monitor: "gone" }), M)?.name).toBe("A");
  });
  it("says what is wrong before opening", () => {
    expect(itemProblem(it0())).toBeNull();
    expect(itemProblem(it0({ target: "--password x" }))).toBeTruthy();
    expect(itemProblem(it0({ kind: "site", target: "file:///c:/x" }))).toBeTruthy();
    expect(itemProblem(it0({ kind: "site", target: "https://mail.google.com" }))).toBeNull();
    expect(itemProblem(it0({ kind: "app", program: "C:\\Program Files\\X\\x.exe" }))).toBeNull();
    expect(itemProblem(it0({ kind: "app", program: "x.exe" }))).toBeTruthy();
  });
  it("splits arguments, and reads a RustDesk window's ID", () => {
    expect(splitArgs('"C:\\My files\\a.xlsx" /n')).toEqual(["C:\\My files\\a.xlsx", "/n"]);
    const w = fromWindow({ title: "123 456 789 - Remote Desktop - RustDesk", program: "C:\\Program Files\\RustDesk\\rustdesk.exe", monitor: "B", zone: { x: 0, y: 0, w: 0.5, h: 1 } }, "n");
    expect([w.kind, w.target, w.label, w.monitor]).toEqual(["rustdesk", "123456789", "123 456 789", "B"]);
  });
  it("keeps saved layouts sensible", () => {
    const [l] = normalizeLayouts([{ id: "x", items: [{ id: "i", kind: "app", zone: { x: 0.8, w: 5 } }, { id: "j", kind: "script" }] }, null]);
    expect(l.items).toHaveLength(1);
    expect(l.items[0].zone).toEqual({ x: 0.8, y: 0, w: expect.closeTo(0.2), h: 1 });
    expect(normalizeLayouts("no")).toEqual([]);
  });
});
