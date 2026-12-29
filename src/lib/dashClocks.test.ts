import { describe, expect, it } from "vitest";
import { PLACES, dashClocks, gap, normalizeClocks, optionLabel, placeOf, setClock } from "./dashClocks";
import { isValidZone, zoneDiffHours } from "./time";

const KE = "Africa/Nairobi", TX = "America/Chicago", NY = "America/New_York";

describe("the two dashboard clocks", () => {
  it("start as Kenya and Texas and follow the Texas setting until changed", () => {
    expect(dashClocks(null, "America/Denver")).toEqual([KE, "America/Denver"]);
    expect(dashClocks([NY, KE], TX)).toEqual([NY, KE]);
  });
  it("are always two different places", () => {
    expect(setClock([KE, TX], 1, NY)).toEqual([KE, NY]);
    expect(setClock([KE, TX], 0, NY)).toEqual([NY, TX]);
    expect(setClock([KE, TX], 0, TX)).toEqual([TX, KE]);
    expect(setClock([KE, TX], 1, KE)).toEqual([TX, KE]);
    expect(setClock([KE, TX], 1, TX)).toEqual([KE, TX]);
    for (const bad of [null, [KE], [KE, KE], [KE, "Moon/Base"], [KE, TX, NY], "x"]) expect(normalizeClocks(bad)).toBeNull();
    expect(normalizeClocks([NY, KE])).toEqual([NY, KE]);
  });
  it("show the right time in winter and in summer", () => {
    const winter = Date.parse("2026-12-29T03:43:00Z"), summer = Date.parse("2026-07-01T03:43:00Z");
    expect(optionLabel(TX, winter, true)).toMatch(/9:43 PM CST$/);
    expect(optionLabel(NY, winter, true)).toMatch(/10:43 PM EST$/);
    expect(optionLabel(TX, summer, true)).toMatch(/10:43 PM CDT$/);
  });
  it("name every place, and the gap in hours and minutes", () => {
    for (const p of PLACES) expect(isValidZone(p.zone), p.zone).toBe(true);
    expect(placeOf("Asia/Tokyo")).toEqual({ tag: "TOK", name: "Tokyo" });
    expect(gap(zoneDiffHours("Asia/Kolkata", KE, Date.parse("2026-12-29T00:00:00Z")))).toBe("2 h 30 min");
    expect(gap(9)).toBe("9 h");
    expect(gap(0)).toBe("");
  });
});
