import { describe, expect, it } from "vitest";
import { linesOf, toggleBullets } from "./bullets";
import { prepareText } from "./engine";

describe("bullets in the Auto Typer", () => {
  it("bullets only the selected lines, and takes them away again", () => {
    const t = "Intro\nMilk\n\nBread\nEnd";
    const b = toggleBullets(t, 1, 3);
    expect(b).toBe("Intro\n• Milk\n\n• Bread\nEnd");
    expect(toggleBullets(b, 1, 3)).toBe(t);
  });
  it("completes a half-bulleted selection instead of undoing it", () => {
    expect(toggleBullets("• a\nb", 0, 1)).toBe("• a\n• b");
  });
  it("turns dashes and stars into bullets, never doubles them", () => {
    expect(toggleBullets("- a\n\\* b\n  - c", 0, 2)).toBe("• a\n• b\n  • c");
    expect(toggleBullets("- a\n* b", 0, 1, true)).toBe("• a\n• b");
  });
  it("keeps bold, headings, negative numbers and an empty line's bullet", () => {
    expect(toggleBullets("**a** b\n# Title\n-5 degrees", 0, 2)).toBe("• **a** b\n# • Title\n• -5 degrees");
    expect(toggleBullets("", 0, 0)).toBe("• ");
    expect(toggleBullets("# x\n**y**", 0, 1, true)).toBe("• # x\n• **y**");
    expect(prepareText("• **a** b", "strip").text).toBe("• a b");
  });
  it("finds the lines of a selection", () => {
    expect(linesOf("ab\ncd\nef", 1, 4)).toEqual([0, 1]);
    expect(linesOf("ab\ncd\nef", 0, 3)).toEqual([0, 0]);
    expect(linesOf("ab\ncd\nef", 4, 4)).toEqual([1, 1]);
    expect(linesOf("ab\n\nef", 3, 3)).toEqual([1, 1]);
  });
});
