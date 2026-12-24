import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Up to 1.1.61 the dialog's focus effect depended on `onClose`. Most callers pass a new function on
 * every render, so each typed letter moved the cursor back to the dialog's first field.
 */
describe("the dialog window", () => {
  it("moves the cursor only when it opens, never again while the user types", () => {
    const src = readFileSync(new URL("./ui.tsx", import.meta.url), "utf8");
    const modal = src.slice(src.indexOf("export function Modal("), src.indexOf("export function EmptyState("));
    const effect = modal.slice(modal.indexOf("if (!open) return;"));
    expect(effect).toContain(".focus()");
    expect(effect.match(/\}, \[([^\]]*)\]\);/)?.[1]).toBe("open");
  });
});
