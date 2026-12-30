import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CalendarEvent, Task } from "@/data/types";
import type { IdleNews } from "./platform";

const MIN = 60_000;
const START = 1_800_000_000_000;
const world = vi.hoisted(() => ({ s: {} as Record<string, unknown>, tell: null as null | ((n: unknown) => void), slept: [] as number[], asked: [] as string[] }));

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), useEffect: (f: () => void) => void f() }));
vi.mock("@/store", () => ({ nexus: () => world.s, useNexus: (f: (s: unknown) => unknown) => f(world.s) }));
vi.mock("./typer/controller", () => ({ isBusy: () => false, useTyper: { getState: () => ({ status: "idle", starting: false }) } }));
vi.mock("./typer/liveController", () => ({ useLive: { getState: () => ({ running: false }) } }));
vi.mock("./platform", () => ({
  native: true,
  notifyQuietly: async () => {},
  listenTo: async (_: string, cb: (n: unknown) => void) => ((world.tell = cb), () => {}),
  sleepNow: async () => (world.slept.push(Date.now()), true),
}));

const { useAutoSleep, useSleepNote } = await import("./useAutoSleep");
const minutes = (ms: number) => (ms - START) / MIN;

/** Nobody touches the PC from START on; the monitor tells the window every `every` ms. */
async function away(o: { every: number; forMin: number; keptAwake?: boolean; each?: () => void }) {
  for (let t = START + MIN; t <= START + o.forMin * MIN; t += o.every) {
    vi.setSystemTime(t);
    o.each?.();
    world.tell!({ idleMs: t - START, wokeAt: START - 60 * MIN, keptAwake: !!o.keptAwake } satisfies IdleNews);
    await vi.advanceTimersByTimeAsync(0);
  }
}

describe("a computer nobody is using", () => {
  beforeEach(async () => {
    vi.useRealTimers();
    vi.useFakeTimers({ now: START });
    world.slept = [];
    world.asked = [];
    world.s = {
      ready: true, timers: [], tasks: [], events: [],
      settings: { hour12: true, sleepWhenAway: { enabled: true, minutes: 10, always: false } },
      toast: (t: { title: string }) => (world.asked.push(t.title), "x"), dismissToast: () => {},
    };
    useAutoSleep();
    await vi.advanceTimersByTimeAsync(0);
  });

  it("sleeps after ten minutes", async () => {
    await away({ every: 5000, forMin: 11 });
    expect(world.asked).toHaveLength(1);
    expect(minutes(world.slept[0])).toBe(10);
    expect(useSleepNote.getState().note?.what).toBe("slept");
  });

  it("also when the window hears only once a minute or less", async () => {
    await away({ every: MIN + 700, forMin: 14 });
    expect(world.slept.length).toBeGreaterThan(0);
  });

  it("also while NEXUS keeps moving an unfinished task ahead", async () => {
    world.s.tasks = [{ id: "t", title: "T", status: "todo", dueAt: START + 20 * MIN, deletedAt: null, archivedAt: null, reminders: [10, 5] } as unknown as Task];
    const move = () => {
      world.s.events = [{ id: "e", taskId: "t", title: "T", fixed: false, important: false, deletedAt: null, recurrence: null, reminders: [], startAt: Date.now() + 5 * MIN, endAt: Date.now() + 35 * MIN } as unknown as CalendarEvent];
    };
    await away({ every: 5000, forMin: 11, each: move });
    expect(world.slept).toHaveLength(1);
  });

  it("another program keeps it awake, and says so, unless the user chose otherwise", async () => {
    await away({ every: 5000, forMin: 11, keptAwake: true });
    expect(world.slept).toHaveLength(0);
    expect(useSleepNote.getState().note).toMatchObject({ what: "awake", why: "another program asked Windows to stay awake" });
    (world.s.settings as { sleepWhenAway: { always: boolean } }).sleepWhenAway.always = true;
    await away({ every: 5000, forMin: 12, keptAwake: true });
    expect(world.slept.length).toBeGreaterThan(0);
  });
});
