import { beforeEach, describe, expect, it, vi } from "vitest";

const copied: string[] = [];
const settings = { typer: { format: "markdown" as string, copyCaptures: true } };
vi.mock("@/lib/platform", () => ({
  native: false,
  copyText: async (t: string) => void copied.push(t),
  clipboardSet: async (t: string) => void copied.push(t),
  closeRegion: vi.fn(), openRegion: vi.fn(), pickRegion: vi.fn(), regionNote: vi.fn(), screenRead: vi.fn(),
  startDictation: vi.fn(), typerStart: vi.fn(), typerStop: vi.fn(),
}));
vi.mock("@/store", () => ({ nexus: () => ({ settings }) }));
vi.mock("@/lib/voice/engine", () => ({ listen: vi.fn() }));
vi.mock("@/lib/linkchat/useLinkChat", () => ({ linkChat: () => ({ chats: [] }) }));

const { copyPad } = await import("./liveController");
const { useTyper } = await import("./controller");

describe("copying the text box after a capture", () => {
  beforeEach(() => {
    copied.length = 0;
    settings.typer.format = "markdown";
  });
  it("copies all of the text box, as plain text", async () => {
    useTyper.getState().setText("First line **bold**\nSecond line");
    expect(await copyPad()).toBe(true);
    expect(copied).toEqual(["First line bold\nSecond line"]);
  });
  it("copies exactly as written when the text is typed literally", async () => {
    settings.typer.format = "literal";
    useTyper.getState().setText("a **b**");
    await copyPad();
    expect(copied).toEqual(["a **b**"]);
  });
  it("copies nothing from an empty text box", async () => {
    useTyper.getState().setText("  \n");
    expect(await copyPad()).toBe(false);
    expect(copied).toEqual([]);
  });
});
