import { useMemo } from "react";
import { create } from "zustand";
import { dayTotals, getTqBackend, type TqBackend } from "./backend";
import { applyWindowMode } from "./bridge";
import { nextLevel } from "./core/campaign";
import { planBreak, seasonDue, seasonOf, type BreakKind, type BreakPlan } from "./core/plans";
import { levelInfo, streakView } from "./core/progression";
import { rankReport } from "./core/ranks";
import { seeded } from "./core/rng";
import { applyResult, buyItem, withCurrentMissions, type ActivityNote, type Outcome, type RoundResult } from "./core/round";
import { changedDocs, docsOf, emptyState, stateFromDocs } from "./core/state";
import { itemById, type ItemDef } from "./core/rewards";
import { CATALOG } from "./core/texts";
import type { RoundSpec } from "./spec";
import { momentAt, type Moment } from "./time";
import type { Avatar, DayTotals, DocKey, Equipped, ModeId, NexusContext, Resume, Session, TqSettings, TqState } from "./types";

/**
 * The game window's state: the saved progress, the screen that is showing
 * and the round being played. Every change to the progress is written to the
 * database straight away; when a write fails the change is kept and tried
 * again, so nothing that was earned is lost to a hiccup.
 */

export type RewardTab = "shop" | "achievements" | "trophies" | "certificates";
export type StatsTab = "overview" | "keys" | "history" | "ladder";

export type Screen =
  | { name: "home" }
  | { name: "modes" }
  | { name: "setup"; mode: ModeId }
  | { name: "campaign"; world?: number }
  | { name: "missions" }
  | { name: "stats"; tab?: StatsTab; sessionId?: string }
  | { name: "rewards"; tab?: RewardTab }
  | { name: "profile" }
  | { name: "settings" }
  | { name: "break"; kind?: BreakKind; minutes?: number }
  | { name: "play" }
  | { name: "results" };

export interface Notice {
  id: number;
  kind: "info" | "good" | "bad";
  title: string;
  text?: string;
}

export interface ActiveRound {
  spec: RoundSpec;
  /** Changes for every new attempt, so a replay starts clean. */
  key: number;
  /** What the mode saved when the round was left, to carry on from. */
  resume: unknown;
}

interface Pending {
  session: Session | null;
  keys: DocKey[];
  activity: ActivityNote[];
}

export interface GameStore {
  ready: boolean;
  error: string | null;
  /** Set while a save has failed and is being retried. */
  saveError: string | null;
  native: boolean;
  state: TqState;
  /** Recent rounds, newest first, without their detail. */
  sessions: Session[];
  days: DayTotals[];
  totalSessions: number;
  nexus: NexusContext;
  screen: Screen;
  round: ActiveRound | null;
  /** Rounds still to come in a break plan. */
  queue: RoundSpec[];
  plan: BreakPlan | null;
  result: RoundResult | null;
  outcome: Outcome | null;
  notices: Notice[];

  init(): Promise<void>;
  reload(): Promise<void>;
  moment(): Moment;
  go(screen: Screen): void;
  /** Start a round. `queue` are the rounds to follow it. */
  play(spec: RoundSpec, opts?: { queue?: RoundSpec[]; resume?: unknown; plan?: BreakPlan | null }): void;
  /** The same round again, and the next one of the plan (or home). */
  again(): void;
  next(): void;
  /** Leave the round without a result. */
  leave(): void;
  finish(result: RoundResult): Promise<void>;
  startBreak(kind: BreakKind): void;
  launch(what: string): void;
  mutate(fn: (s: TqState) => TqState): Promise<void>;
  setSettings(patch: Partial<TqSettings>): Promise<void>;
  setWindowMode(mode: TqSettings["windowMode"] | "fullscreen", pinned?: boolean): Promise<void>;
  saveResume(resume: Resume | null): Promise<void>;
  buy(item: ItemDef): Promise<boolean>;
  equip(item: ItemDef): Promise<void>;
  claimSeason(): Promise<number>;
  notify(n: Omit<Notice, "id">): void;
  dismiss(id: number): void;
  /** Resolves when everything that was changed has been written (or a write has failed and is waiting to be retried). */
  settle(): Promise<void>;
  backend(): TqBackend | null;
}

const DAY_MS = 86_400_000;
let backend: TqBackend | null = null;
let pending: Pending[] = [];
let retry: ReturnType<typeof setTimeout> | null = null;
let writing: Promise<void> = Promise.resolve();
let noticeId = 0;
let roundKey = 0;
/** Full screen is not a saved mode: this remembers what to go back to. */
let fullscreen = false;

const withoutDetail = (s: Session): Session => {
  const { detail: _d, ...rest } = s;
  void _d;
  return rest;
};

export const useGame = create<GameStore>((set, get) => {
  const write = async () => {
    if (!backend || !pending.length) return;
    const batch = pending;
    pending = [];
    try {
      // documents are whole: the latest state of each one that changed is what must be on disk
      const keys = [...new Set(batch.flatMap((p) => p.keys))];
      const sessions = batch.map((p) => p.session).filter((s): s is Session => !!s);
      const activity = batch.flatMap((p) => p.activity);
      const docs = docsOf(get().state, keys);
      if (sessions.length <= 1) await backend.commit(sessions[0] ?? null, docs, activity);
      else {
        for (const s of sessions.slice(0, -1)) await backend.commit(s, {}, []);
        await backend.commit(sessions[sessions.length - 1], docs, activity);
      }
      if (get().saveError) set({ saveError: null });
    } catch (e) {
      pending = [...batch, ...pending];
      set({ saveError: e instanceof Error ? e.message : String(e) });
      if (retry) clearTimeout(retry);
      retry = setTimeout(() => void flush(), 6000);
    }
  };

  /** Writes go one after the other, so an older state can never land on top of a newer one. */
  const flush = (): Promise<void> => {
    writing = writing.then(write, write);
    return writing;
  };

  const persist = (session: Session | null, keys: DocKey[], activity: ActivityNote[] = []) => {
    if (!session && !keys.length) return Promise.resolve();
    pending.push({ session, keys, activity });
    return flush();
  };

  /** New missions when the day or the week has turned. */
  const rollOver = () => {
    const before = get().state;
    const m = get().moment();
    const after = withCurrentMissions(before, m.day, m.week, get().sessions);
    if (after !== before) {
      set({ state: after });
      void persist(null, changedDocs(before, after));
    }
  };

  const load = async () => {
    backend ??= await getTqBackend();
    const now = Date.now();
    const since = now - 180 * DAY_MS;
    const sinceDay = new Date(now - 400 * DAY_MS).toISOString().slice(0, 10);
    const loaded = await backend.load(since, sinceDay, 800);
    const state = stateFromDocs(loaded.docs, now);
    set({ state, sessions: loaded.sessions, days: loaded.days, totalSessions: loaded.totalSessions, nexus: loaded.context, native: backend.native, ready: true, error: null });
    // a first run: write the starting documents so the dashboard in NEXUS has something to read
    if (!("profile" in loaded.docs)) void persist(null, ["profile", "settings", "inventory"]);
    rollOver();
  };

  return {
    ready: false,
    error: null,
    saveError: null,
    native: false,
    state: emptyState(Date.now()),
    sessions: [],
    days: [],
    totalSessions: 0,
    nexus: { homeZone: "UTC", reducedMotion: false, hour12: true },
    screen: { name: "home" },
    round: null,
    queue: [],
    plan: null,
    result: null,
    outcome: null,
    notices: [],

    backend: () => backend,
    settle: () => flush(),

    async init() {
      try {
        await load();
        const s = get().state.settings;
        void applyWindowMode(s.windowMode, s.pinned, s.windowMode === "window" ? undefined : s.compactSize);
        setInterval(rollOver, 30_000);
        window.addEventListener("focus", rollOver);
        backend?.onChanged(() => {
          // another window changed the game's data (a restore or a reset): take it over, unless a round is being played
          if (!get().round) void get().reload();
        });
      } catch (e) {
        set({ ready: false, error: e instanceof Error ? e.message : String(e) });
      }
    },

    async reload() {
      try {
        await load();
      } catch {
        /* keep what is showing */
      }
    },

    moment: () => momentAt(Date.now(), get().nexus.homeZone),

    go(screen) {
      set({ screen, ...(screen.name === "play" || screen.name === "results" ? {} : { round: null, queue: [], plan: null }) });
    },

    play(spec, opts = {}) {
      set({ round: { spec, key: ++roundKey, resume: opts.resume ?? null }, queue: opts.queue ?? [], plan: opts.plan ?? null, screen: { name: "play" }, result: null, outcome: null });
    },

    again() {
      const last = get().round?.spec ?? lastSpec;
      if (last) set({ round: { spec: last, key: ++roundKey, resume: null }, screen: { name: "play" }, result: null, outcome: null });
    },

    next() {
      const [spec, ...rest] = get().queue;
      if (spec) set({ round: { spec, key: ++roundKey, resume: null }, queue: rest, screen: { name: "play" }, result: null, outcome: null });
      else set({ round: null, queue: [], plan: null, screen: { name: "home" }, result: null, outcome: null });
    },

    leave() {
      set({ round: null, queue: [], plan: null, screen: { name: "home" } });
    },

    async finish(result) {
      const spec = get().round?.spec ?? null;
      lastSpec = spec;
      if (result.stats.keystrokes === 0) {
        // nothing was typed: there is nothing to record
        set({ round: null, screen: { name: "home" }, queue: [], plan: null });
        if (get().state.resume) await get().saveResume(null);
        return;
      }
      const m = get().moment();
      const before = get().state;
      const outcome = applyResult(before, result, { id: crypto.randomUUID(), now: m.now, day: m.day, week: m.week, hour: m.hour, sessions: get().sessions, catalog: CATALOG });
      const sessions = [withoutDetail(outcome.session), ...get().sessions].slice(0, 800);
      const today = dayTotals(sessions.filter((s) => s.day === m.day), m.day);
      const days = [...get().days.filter((d) => d.day !== m.day), ...today].sort((a, b) => a.day.localeCompare(b.day));
      set({ state: outcome.state, sessions, days, totalSessions: get().totalSessions + 1, outcome, result, round: null, screen: { name: "results" } });
      await persist(outcome.session, outcome.changed, before.settings.history ? outcome.activity : []);
    },

    startBreak(kind) {
      const { state, sessions } = get();
      const plan = planBreak(kind, state, sessions, seeded(Date.now()));
      if (!plan.rounds.length) {
        set({ screen: { name: "modes" } });
        return;
      }
      get().play(plan.rounds[0], { queue: plan.rounds.slice(1), plan });
    },

    launch(what) {
      const [head, a, b] = what.split(":");
      const { state } = get();
      if (get().round) return; // never pull the player out of a round
      if (head === "continue") {
        const level = nextLevel(state.campaign);
        if (level) get().play({ mode: "campaign", levelId: level.id });
        else set({ screen: { name: "campaign" } });
      } else if (head === "break") {
        const minutes = a === "auto" ? Number(b) || 0 : undefined;
        set({ screen: { name: "break", ...(a && a !== "auto" ? { kind: a as BreakKind } : {}), ...(minutes != null ? { minutes } : {}) } });
      } else if (head === "mode" && a) set({ screen: { name: "setup", mode: a as ModeId } });
      else if (head === "missions") set({ screen: { name: "missions" } });
      else if (head === "stats") set({ screen: { name: "stats" } });
      else if (head === "resume" && state.resume) get().play((state.resume.data as { spec: RoundSpec }).spec, { resume: state.resume.data });
    },

    async mutate(fn) {
      const before = get().state;
      const after = fn(before);
      if (after === before) return;
      set({ state: after });
      await persist(null, changedDocs(before, after));
    },

    setSettings(patch) {
      return get().mutate((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
    },

    async setWindowMode(mode, pinned) {
      const s = get().state.settings;
      const pin = pinned ?? s.pinned;
      if (mode === "fullscreen") {
        fullscreen = !fullscreen;
        await applyWindowMode(fullscreen ? "fullscreen" : s.windowMode, pin, fullscreen || s.windowMode === "window" ? undefined : s.compactSize);
        return;
      }
      fullscreen = false;
      // leaving the compact window: remember how big the player made it
      const compactSize = s.windowMode !== "window" && mode === "window" ? { w: window.innerWidth, h: window.innerHeight } : s.compactSize;
      await get().setSettings({ windowMode: mode, pinned: pin, compactSize });
      await applyWindowMode(mode, pin, mode === "window" ? (s.windowMode !== "window" ? { w: 1180, h: 760 } : undefined) : compactSize);
    },

    saveResume(resume) {
      return get().mutate((s) => (s.resume === resume || (!s.resume && !resume) ? s : { ...s, resume }));
    },

    async buy(item) {
      const before = get().state;
      const after = buyItem(before, item);
      if (after === before) return false;
      set({ state: after });
      await persist(null, changedDocs(before, after));
      return true;
    },

    equip(item) {
      return get().mutate((s) => {
        if (!s.inventory.owned.includes(item.id)) return s;
        const p = s.profile;
        if (item.kind === "avatar" || item.kind === "color" || item.kind === "frame") {
          const field: keyof Avatar = item.kind === "avatar" ? "icon" : item.kind;
          return p.avatar[field] === item.id ? s : { ...s, profile: { ...p, avatar: { ...p.avatar, [field]: item.id } } };
        }
        const field = item.kind as keyof Equipped;
        return p.equipped[field] === item.id ? s : { ...s, profile: { ...p, equipped: { ...p.equipped, [field]: item.id } } };
      });
    },

    async claimSeason() {
      const { state, days } = get();
      const m = get().moment();
      const season = seasonOf(m.day, days, state.inventory, state.settings.dailyGoalMin, state.settings.practiceDays.length);
      const due = seasonDue(season);
      if (!due.length) return 0;
      const coins = due.reduce((n, t) => n + t.coins, 0);
      const tiers = due[due.length - 1].n;
      await get().mutate((s) => ({
        ...s,
        profile: { ...s.profile, coins: s.profile.coins + coins },
        inventory: {
          ...s.inventory,
          seasons: { ...s.inventory.seasons, [season.id]: { tiers, at: m.now } },
          trophies: tiers >= season.tiers.length ? { ...s.inventory.trophies, [`season-${season.id}`]: m.now } : s.inventory.trophies,
        },
      }));
      return coins;
    },

    notify(n) {
      const id = ++noticeId;
      set({ notices: [...get().notices.slice(-3), { ...n, id }] });
      setTimeout(() => get().dismiss(id), 6000);
    },

    dismiss(id) {
      set({ notices: get().notices.filter((n) => n.id !== id) });
    },
  };
});

let lastSpec: RoundSpec | null = null;

/** The game's state without subscribing (for event handlers). */
export const game = () => useGame.getState();

// ------------------------------------------------------------------ what screens read

export function useLevel() {
  const xp = useGame((s) => s.state.profile.xp);
  return useMemo(() => levelInfo(xp), [xp]);
}

export function useRankReport() {
  const sessions = useGame((s) => s.sessions);
  const keys = useGame((s) => s.state.keys);
  const held = useGame((s) => s.state.profile.rank);
  return useMemo(() => rankReport(sessions, keys, held), [sessions, keys, held]);
}

/** Today's totals (zeros when nothing has been played today) and how the daily goal stands. */
export function useToday() {
  const days = useGame((s) => s.days);
  const zone = useGame((s) => s.nexus.homeZone);
  const goal = useGame((s) => s.state.settings.dailyGoalMin);
  const streak = useGame((s) => s.state.profile.streak);
  const practiceDays = useGame((s) => s.state.settings.practiceDays);
  // the day is read when the totals change; a window left open over midnight catches up on its next round or focus
  return useMemo(() => {
    const day = momentAt(Date.now(), zone).day;
    const t = days.find((d) => d.day === day) ?? { day, sessions: 0, durationMs: 0, chars: 0, keystrokes: 0, errors: 0, words: 0, bestWpm: 0, avgWpm: 0, accuracy: 0, xp: 0 };
    const minutes = t.durationMs / 60_000;
    return { day, totals: t, minutes, goal, goalProgress: Math.min(1, minutes / Math.max(1, goal)), streak: streakView(streak, day, practiceDays) };
  }, [days, zone, goal, streak, practiceDays]);
}

export function useItem(id: string): ItemDef | undefined {
  return useMemo(() => itemById(id), [id]);
}
