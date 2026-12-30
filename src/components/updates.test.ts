import { beforeEach, describe, expect, it, vi } from "vitest";

/** How a copy follows the approved versions. This copy is 1.1.62 throughout. */
vi.stubGlobal("__APP_VERSION__", "1.1.62");
vi.stubGlobal("__APP_BUILD_NO__", 200);
type Rel = { version: string; prerelease: boolean; notes: string; installerUrl: string; installerSha256: string; url: string };
const rel = (version: string, prerelease = false): Rel => ({ version, prerelease, notes: "<!-- nexus-schema: 6 -->", installerUrl: "https://x/setup.exe", installerSha256: "a".repeat(64), url: "" });
const world = { stable: rel("v1.1.60"), test: null as Rel | null, withdrawn: false, idle: 0 };
const calls: string[] = [];
const toasts: { title: string; secondary?: { run: () => void } }[] = [];
const settings = { updateAuto: true, updateTestBuilds: true };

vi.mock("@/lib/platform", () => ({
  native: true,
  appFlavor: async () => ({ preview: false, schema: 6 }),
  latestRelease: async (tests: boolean) => (tests && world.test ? world.test : world.stable),
  releaseStatus: async () => ({ found: true, withdrawn: world.withdrawn, prerelease: true }),
  installUpdate: async (r: Rel) => void calls.push(`install ${r.version}`),
  stageUpdate: async (r: Rel) => void calls.push(`download ${r.version}`),
  runStagedUpdate: async () => void calls.push("run"),
  unstageUpdate: async () => void calls.push("forget"),
  idleSeconds: async () => world.idle,
  openExternal: vi.fn(), openTypingLab: vi.fn(), usagePing: vi.fn(),
}));
vi.mock("@/store", () => ({
  nexus: () => ({ settings, toast: (t: (typeof toasts)[number]) => String(toasts.push(t)), dismissToast: () => {} }),
  useNexus: () => undefined,
}));
vi.mock("@/lib/typer/controller", () => ({ isBusy: (s: string) => s === "typing", useTyper: { getState: () => typer } }));
vi.mock("./ReleaseControl", () => ({ ReleaseControl: () => null }));
const typer = { status: "idle", starting: false };

async function fresh() {
  vi.resetModules();
  return (await import("./Updates")).checkForUpdate;
}

describe("following the newest approved version", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    toasts.length = 0;
    Object.assign(world, { stable: rel("v1.1.60"), test: null, withdrawn: false, idle: 0 });
    Object.assign(settings, { updateAuto: true, updateTestBuilds: true });
    typer.status = "idle";
    vi.spyOn(performance, "now").mockReturnValue(3600_000); // long after start-up
  });

  it("a withdrawn test build goes back to what everyone runs, even with test builds on", async () => {
    world.test = rel("v1.1.61", true);
    world.withdrawn = true;
    await (await fresh())(false);
    expect(toasts[0].title).toMatch(/Going back to NEXUS 1\.1\.60/);
    await vi.advanceTimersByTimeAsync(31_000);
    expect(calls).toEqual(["install v1.1.60"]);
  });

  it("a test build that was not withdrawn stays", async () => {
    world.test = rel("v1.1.62", true);
    await (await fresh())(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(calls).toEqual([]);
  });

  it("downloads in the background and installs only when the user is away and nothing is being typed", async () => {
    world.stable = rel("v1.1.63");
    const check = await fresh();
    await check(false);
    expect(calls).toEqual(["download v1.1.63"]);
    await check(false); // an hour later: not downloaded or announced twice
    expect(calls).toHaveLength(1);
    expect(toasts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(calls).toHaveLength(1); // still working
    world.idle = 400;
    typer.status = "typing";
    await vi.advanceTimersByTimeAsync(300_000);
    expect(calls).toHaveLength(1);
    typer.status = "idle";
    await vi.advanceTimersByTimeAsync(31_000);
    expect(calls).toEqual(["download v1.1.63", "run"]);
  });

  it("Later waits a day, then the newest version is taken, whichever that is by then", async () => {
    world.stable = rel("v1.1.63");
    const check = await fresh();
    await check(false);
    toasts[0].secondary!.run();
    world.idle = 9999;
    await vi.advanceTimersByTimeAsync(3600_000);
    await check(false);
    expect(calls).toEqual(["download v1.1.63", "forget"]);
    world.stable = rel("v1.1.64");
    await check(false);
    expect(calls.at(-1)).toBe("download v1.1.64");
  });

  it("installs after the short notice at start-up", async () => {
    vi.spyOn(performance, "now").mockReturnValue(20_000);
    world.stable = rel("v1.1.63");
    await (await fresh())(false);
    await vi.advanceTimersByTimeAsync(31_000);
    expect(calls).toEqual(["install v1.1.63"]);
  });

  const built = (r: Rel, n: number, more = "") => ({ ...r, notes: `${r.notes}\n<!-- nexus-build: ${n} -->${more}` });

  it("the same version built again is offered to a copy on an earlier build, once for each build", async () => {
    const check = await fresh();
    world.test = built(rel("v1.1.62", true), 200);
    await check(false);
    expect(toasts).toHaveLength(0);
    world.test = built(rel("v1.1.62", true), 201, "\n<!-- nexus-building -->"); // its files are being replaced
    await check(false);
    expect(toasts).toHaveLength(0);
    world.test = built(rel("v1.1.62", true), 201);
    await check(false);
    await check(false);
    expect(toasts.map((t) => t.title)).toEqual(["NEXUS 1.1.62 (test build) is available"]);
    world.test = built(rel("v1.1.62", true), 202);
    await check(false);
    expect(toasts).toHaveLength(2);
  });

  it("a copy on an early build moves to the released one of the same version", async () => {
    world.stable = built(rel("v1.1.62"), 203);
    await (await fresh())(false);
    expect(calls).toEqual(["download v1.1.62"]);
  });
});
