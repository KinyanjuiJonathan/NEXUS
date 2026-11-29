import { create } from "zustand";
import { getTqBackend } from "./backend";
import { onGameWindow, openTypeQuest, typequestStatus, type GameWindowStatus } from "./bridge";
import { stateFromDocs } from "./core/state";
import { EMPTY_LOG, noteOffer, suggest, type SuggestLog, type SuggestReason } from "./suggest";
import { momentAt } from "./time";
import type { DayTotals, Session, SuggestSettings, TqState } from "./types";

/**
 * The NEXUS side of TypeQuest: what the main window knows about the game
 * (enough for the dashboard card), whether the game window is in front, and
 * when a practice session may be offered. The game itself is never loaded
 * here: this file only reads its saved summary.
 */

interface Side {
  loaded: boolean;
  /** The saved progress, as far as the dashboard needs it. */
  state: TqState | null;
  days: DayTotals[];
  last: Session | null;
  totalSessions: number;
  window: GameWindowStatus;
  refresh(): Promise<void>;
  setSuggest(patch: Partial<SuggestSettings>): Promise<void>;
}

const CLOSED: GameWindowStatus = { open: false, visible: false, focused: false, minimized: false, playing: false };
const LOG_KEY = "nexus.typequest.offers";
const DAY_MS = 86_400_000;

export const useTypeQuest = create<Side>((set, get) => ({
  loaded: false,
  state: null,
  days: [],
  last: null,
  totalSessions: 0,
  window: CLOSED,

  async refresh() {
    try {
      const backend = await getTqBackend();
      const sum = await backend.summary(new Date(Date.now() - 35 * DAY_MS).toISOString().slice(0, 10));
      set({ loaded: true, state: "profile" in sum.docs ? stateFromDocs(sum.docs, Date.now()) : null, days: sum.days, last: sum.last, totalSessions: sum.totalSessions });
    } catch {
      set({ loaded: true });
    }
  },

  async setSuggest(patch) {
    const state = get().state;
    if (!state) return;
    const settings = { ...state.settings, suggest: { ...state.settings.suggest, ...patch } };
    set({ state: { ...state, settings } });
    try {
      await (await getTqBackend()).commit(null, { settings }, []);
    } catch {
      /* the next refresh shows what is really stored */
    }
  },
}));

export const launchTypeQuest = (launch?: string) => void openTypeQuest(launch).catch(() => {});

const readLog = (): SuggestLog => {
  try {
    const raw = JSON.parse(localStorage.getItem(LOG_KEY) ?? "null") as Partial<SuggestLog> | null;
    return raw && typeof raw.day === "string" ? { day: raw.day, count: Number(raw.count) || 0, lastAt: Number(raw.lastAt) || 0 } : EMPTY_LOG;
  } catch {
    return EMPTY_LOG;
  }
};

export interface OfferContext {
  /** The user's home time zone. */
  zone: string;
  awayMs?: number;
  freeMin: number | null;
  focusRunning: boolean;
  /** Show the offer: a note inside NEXUS. */
  show(offer: { title: string; body: string; play(): void; notToday(): void }): void;
  /** Also as a system notification, when that is switched on. */
  notify?(title: string, body: string): void;
}

/**
 * Offer a practice session, if the rules allow one right now. The offer is a
 * note with a Play button; nothing happens unless the user presses it.
 */
export function offerPractice(reason: SuggestReason, ctx: OfferContext): boolean {
  const side = useTypeQuest.getState();
  // someone who has never opened the game is not nudged towards it
  if (!side.state || !side.state.profile.onboarded) return false;
  const now = Date.now();
  const day = momentAt(now, ctx.zone).day;
  const settings = side.state.settings;
  const today = side.days.find((d) => d.day === day);
  const log = readLog();
  const s = suggest({ now, day, reason, settings: settings.suggest, log, awayMs: ctx.awayMs ?? 0, freeMin: ctx.freeMin, focusRunning: ctx.focusRunning, gameOpen: side.window.open && side.window.visible && !side.window.minimized, goalDone: !!today && today.durationMs >= settings.dailyGoalMin * 60_000 });
  if (!s) return false;
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(noteOffer(log, now, day)));
  } catch {
    /* not essential */
  }
  ctx.show({ title: s.title, body: s.body, play: () => launchTypeQuest(`break:auto:${s.minutes}`), notToday: () => void useTypeQuest.getState().setSuggest({ quietDay: day }) });
  if (settings.suggest.notify) ctx.notify?.(s.title, s.body);
  return true;
}

/**
 * Follow the game window from the main window. `onFront` is told when the
 * game comes to the front or is put away, so the work clock can treat time in
 * the game as a break (when the game's setting says so).
 */
export function followTypeQuest(onFront: (inFront: boolean) => void): () => void {
  let off: (() => void) | undefined;
  let gone = false;
  let last = false;
  let settle: ReturnType<typeof setTimeout> | null = null;
  const tell = (inFront: boolean) => {
    if (inFront === last) return;
    last = inFront;
    onFront(inFront);
  };
  const apply = (status: GameWindowStatus) => {
    useTypeQuest.setState({ window: status });
    const wanted = useTypeQuest.getState().state?.settings.pauseWorkClock !== false;
    const inFront = wanted && status.open && status.visible && status.focused && !status.minimized;
    if (settle) clearTimeout(settle);
    settle = null;
    // Leaving the game counts at once. Arriving counts after a moment, so a window that only flickers
    // through the focus (Alt+Tab passing over it) does not leave a pause of a split second behind.
    if (!inFront) tell(false);
    else if (!last) settle = setTimeout(() => tell(true), 1200);
  };
  void useTypeQuest
    .getState()
    .refresh()
    .then(() => typequestStatus())
    .then((s) => !gone && apply(s))
    .catch(() => {});
  void onGameWindow(apply).then((u) => (gone ? u() : (off = u)));
  return () => {
    gone = true;
    off?.();
    if (settle) clearTimeout(settle);
    tell(false);
  };
}
