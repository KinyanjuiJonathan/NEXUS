import { describe, expect, it } from "vitest";
import { scaledWrong } from "./refit";

describe("noticing a page drawn at the wrong scale", () => {
  it("is fine when the page matches its display", () => {
    expect(scaledWrong(1, 1)).toBe(false);
    expect(scaledWrong(1.5, 1.5)).toBe(false);
    expect(scaledWrong(1.25, 1.2500001)).toBe(false);
  });
  it("notices a page drawn for another display", () => {
    expect(scaledWrong(1.5, 1)).toBe(true);
    expect(scaledWrong(2, 1.25)).toBe(true);
    expect(scaledWrong(1, 1.5)).toBe(true);
  });
  it("ignores answers that make no sense", () => {
    expect(scaledWrong(NaN, 1)).toBe(false);
    expect(scaledWrong(1.5, 0)).toBe(false);
  });
});
