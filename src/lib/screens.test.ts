import { describe, expect, it } from "vitest";
import { arrangements, normalizeTabs, stackTabs, tabName, fillIds, freePlace, fromWindow, itemProblem, joinTabs, monitorOf, normalizeLayouts, snapZone, splitArgs, spread, tidyGroups, unitsOf, zoneName, type Monitor, type ScreenItem } from "./screens";

const M: Monitor[] = [
  { name: "A", x: 0, y: 0, w: 1920, h: 1040, primary: true },
  { name: "B", x: 1920, y: 0, w: 1920, h: 1040, primary: false },
];
const it0 = (p: Partial<ScreenItem> = {}): ScreenItem => ({ id: "1", kind: "rustdesk", label: "PC", program: "", args: "", target: "123 456 789", monitor: "A", zone: { x: 0, y: 0, w: 1, h: 1 }, group: "", ...p });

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
  it("suggests arrangements that keep every window and do not overlap", () => {
    let g = 0;
    const five = Array.from({ length: 5 }, (_, i) => it0({ id: String(i), target: `10000000${i}` }));
    const ways = arrangements(five, M, () => `g${g++}`);
    expect(ways.map((w) => w.id)).toEqual(["even", "big", "grid", "tabs", "tabs-halves", "tabs-screens"]);
    for (const w of ways) {
      expect(w.items.map((i) => i.id).sort()).toEqual(["0", "1", "2", "3", "4"]);
      for (const m of ["A", "B"]) {
        const z = unitsOf(w.items.filter((i) => i.monitor === m)).map((u) => u.items[0].zone);
        if (z.length) expect(z.reduce((a, q) => a + q.w * q.h, 0)).toBeCloseTo(1);
      }
    }
    expect(unitsOf(ways.find((w) => w.id === "tabs-halves")!.items).map((u) => u.items.length)).toEqual([3, 2]);
    // programs cannot be tabs
    expect(arrangements([...five, it0({ id: "p", kind: "app" })], M, () => "g").some((w) => w.id.startsWith("tabs"))).toBe(false);
    expect(arrangements([five[0]], M, () => "g")).toEqual([]);
  });
  it("saves computers that lie in one place as tabs, and names tabs", () => {
    const out = stackTabs([it0({ id: "a" }), it0({ id: "b" }), it0({ id: "c", monitor: "B" }), it0({ id: "d", kind: "app" })], () => crypto.randomUUID());
    expect(unitsOf(out).map((u) => u.items.map((i) => i.id).join(""))).toEqual(["ab", "c", "d"]);
    expect([tabName("Ann@pc", 1, "full"), tabName("Ann@pc", 1, "short"), tabName("Ann@pc", 1, "number")]).toEqual(["Ann@pc", "Ann", "2"]);
    expect(normalizeTabs({ style: "x", names: "short", reconnect: false })).toEqual({ style: "line", names: "short", reconnect: false, taskbarAway: true });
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

  const RD = { program: "C:\\Program Files\\RustDesk\\rustdesk.exe", tabs: false, computers: [{ id: "111222333", name: "Office- Ann@lenovom" }, { id: "444555666", name: "Studio@pc" }] };
  it("finds a RustDesk computer's ID by the name on its window", () => {
    const at = { program: RD.program, monitor: "A", zone: { x: 0, y: 0, w: 0.5, h: 1 } };
    const w = fromWindow({ ...at, title: "Office- Ann@lenovom - Remote Desktop - RustDesk" }, "n", RD.computers);
    expect([w.kind, w.label, w.target, itemProblem(w)]).toEqual(["rustdesk", "Office- Ann@lenovom", "111222333", null]);
    expect(fromWindow({ ...at, title: "RustDesk" }, "n", RD.computers)).toMatchObject({ kind: "app", program: RD.program });
    expect(fromWindow({ ...at, title: "New one@host-12345678 - Remote Desktop - RustDesk" }, "n", RD.computers).target).toBe("");
  });
  it("fills in the IDs that layouts of 1.1.75 are missing", () => {
    const old = normalizeLayouts([{ id: "x", items: [it0({ id: "a", label: "studio@PC", target: "" }), it0({ id: "b", label: "RustDesk", target: "" }), it0({ id: "c", label: "Gone@x", target: "" })] }]);
    const [l] = fillIds(old, RD)!;
    expect(l.items.map((i) => [i.kind, i.target])).toEqual([["rustdesk", "444555666"], ["app", ""], ["rustdesk", ""]]);
    expect(fillIds([l], RD)).toBeNull();
  });
  it("windows that share a place are one unit, and stay together", () => {
    const left = { x: 0, y: 0, w: 0.5, h: 1 };
    const items = [it0({ id: "a", zone: left }), it0({ id: "b" }), it0({ id: "c" })];
    const two = joinTabs(items, "c", "a", "g");
    expect(two.map((i) => [i.id, i.group])).toEqual([["a", "g"], ["c", "g"], ["b", ""]]);
    expect(two[1].zone).toEqual(left);
    expect(unitsOf(two).map((u) => u.items.length)).toEqual([2, 1]);
    const out = spread(two, M);
    expect(out[0].monitor).toBe(out[1].monitor);
    expect(out[0].zone).toEqual(out[1].zone);
    expect(out[2].monitor).not.toBe(out[0].monitor);
    // the last one left is a window by itself again
    expect(tidyGroups(two.filter((i) => i.id !== "c")).map((i) => i.group)).toEqual(["", ""]);
  });
  it("puts a new window where there is room", () => {
    expect(freePlace([], M)).toMatchObject({ monitor: "A", zone: { w: 1, h: 1 } });
    const items = [it0({ id: "a", zone: { x: 0, y: 0, w: 0.5, h: 1 } }), it0({ id: "b", monitor: "B" })];
    expect(freePlace(items, M)).toEqual({ monitor: "A", zone: { x: 0.5, y: 0, w: 0.5, h: 1 } });
    expect(freePlace([...items, it0({ id: "c" })], M)).toMatchObject({ monitor: "A", zone: { w: 1 } });
  });
});
