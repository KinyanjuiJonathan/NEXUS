import { isTauri } from "@/data/backend";
import { loadWhenReady } from "@/lib/startup";
import type { ActivityNote } from "./core/round";
import type { DayTotals, NexusContext, Session } from "./types";

/**
 * Where TypeQuest keeps its progress. In the desktop app that is the NEXUS
 * database (so NEXUS's automatic backups cover it); in a plain browser, used
 * for development and for the automated play-through tests, it is local
 * storage with the same behaviour. The game only ever talks to this interface.
 */

export interface Loaded {
  docs: Record<string, unknown>;
  /** Recent rounds, newest first, without their detail. */
  sessions: Session[];
  days: DayTotals[];
  totalSessions: number;
  context: NexusContext;
}

export interface Summary {
  docs: Record<string, unknown>;
  days: DayTotals[];
  last: Session | null;
  totalSessions: number;
}

export interface TqBackend {
  readonly native: boolean;
  load(since: number, sinceDay: string, limit: number): Promise<Loaded>;
  /** Save a round (if any), the documents it changed and its history entries: all of it, or none. */
  commit(session: Session | null, docs: Record<string, unknown>, activity: ActivityNote[]): Promise<void>;
  /** One round with its detail. */
  session(id: string): Promise<Session | null>;
  sessions(since: number, limit: number, mode?: string): Promise<Session[]>;
  /** The fastest counted rounds of a mode (and variant). */
  top(mode: string, variant: string | null, limit: number): Promise<Session[]>;
  days(sinceDay: string): Promise<DayTotals[]>;
  /** What the NEXUS dashboard shows. */
  summary(sinceDay: string): Promise<Summary>;
  /** Write all progress to a file the user chooses. Resolves to where, or null when cancelled. */
  exportProgress(): Promise<string | null>;
  /** Replace all progress with a file the user chooses. Resolves to where the previous data was kept, or null when cancelled. */
  importProgress(): Promise<string | null>;
  /** Forget all progress. Resolves to where the previous data was kept. */
  reset(): Promise<string | null>;
  /** Game data was changed by another window. */
  onChanged(cb: () => void): () => void;
}

const localZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

// ---------------------------------------------------------------- desktop app

async function tauriBackend(): Promise<TqBackend> {
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const label = getCurrentWebviewWindow().label;
  return {
    native: true,
    async load(since, sinceDay, limit) {
      // The database may still be opening when the window loads: wait for it instead of failing.
      const r = await loadWhenReady(() => invoke<Loaded & { context: Partial<NexusContext> }>("tq_load", { since, sinceDay, limit }));
      return { ...r, context: { homeZone: r.context.homeZone || localZone(), reducedMotion: !!r.context.reducedMotion, hour12: r.context.hour12 !== false } };
    },
    commit: (session, docs, activity) => invoke("tq_commit", { session, docs, activity }),
    session: (id) => invoke("tq_session", { id }),
    sessions: (since, limit, mode) => invoke("tq_sessions", { since, limit, mode: mode ?? null }),
    top: (mode, variant, limit) => invoke("tq_top", { mode, variant, limit }),
    days: (sinceDay) => invoke("tq_days", { sinceDay }),
    summary: (sinceDay) => loadWhenReady(() => invoke<Summary>("tq_summary", { sinceDay })),
    async exportProgress() {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const path = await save({ defaultPath: `typequest-progress-${new Date().toISOString().slice(0, 10)}.json`, filters: [{ name: "TypeQuest progress", extensions: ["json"] }] });
      if (!path) return null;
      await invoke("tq_export", { path });
      return path;
    },
    async importProgress() {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const path = await open({ multiple: false, filters: [{ name: "TypeQuest progress", extensions: ["json"] }] });
      if (typeof path !== "string") return null;
      return invoke<string>("tq_import", { path });
    },
    reset: () => invoke<string>("tq_reset"),
    onChanged(cb) {
      let un: (() => void) | null = null;
      let cancelled = false;
      void listen<{ origin: string; entity: string }>("nexus://data-changed", (e) => {
        if (e.payload.origin !== label && (e.payload.entity.startsWith("typequest") || e.payload.entity === "all")) cb();
      }).then((u) => (cancelled ? u() : (un = u)));
      return () => {
        cancelled = true;
        un?.();
      };
    },
  };
}

// ---------------------------------------------------------------- browser / tests

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export const STORAGE_KEY = "nexus.typequest.v1";
const NEXUS_KEY = "nexus.v1";
const BUNDLE_APP = "NEXUS TypeQuest";

interface LocalDB {
  docs: Record<string, unknown>;
  sessions: Session[];
}

/** Totals per day, as the database computes them. */
export function dayTotals(sessions: Session[], sinceDay: string): DayTotals[] {
  const by = new Map<string, Session[]>();
  for (const s of sessions) if (s.day >= sinceDay) by.set(s.day, [...(by.get(s.day) ?? []), s]);
  return [...by.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([day, list]) => {
      const sum = (f: (s: Session) => number) => list.reduce((a, s) => a + f(s), 0);
      const ms = sum((s) => s.durationMs);
      const keystrokes = sum((s) => s.keystrokes);
      return {
        day,
        sessions: list.length,
        durationMs: ms,
        chars: sum((s) => s.chars),
        keystrokes,
        errors: sum((s) => s.errors),
        words: sum((s) => s.words),
        bestWpm: Math.max(0, ...list.filter((s) => s.counted).map((s) => s.wpm)),
        avgWpm: ms > 0 ? sum((s) => s.wpm * s.durationMs) / ms : 0,
        accuracy: keystrokes > 0 ? Math.max(0, Math.min(100, (100 * (keystrokes - sum((s) => s.errors))) / keystrokes)) : 0,
        xp: sum((s) => s.xp),
      };
    });
}

const summaryOf = (s: Session): Session => {
  const { detail: _detail, ...rest } = s;
  void _detail;
  return rest;
};

export function localBackend(kv: KV, opts: { files?: boolean } = {}): TqBackend {
  const read = (): LocalDB => {
    try {
      const raw = kv.getItem(STORAGE_KEY);
      if (raw) {
        const d = JSON.parse(raw) as Partial<LocalDB>;
        return { docs: d.docs && typeof d.docs === "object" ? d.docs : {}, sessions: Array.isArray(d.sessions) ? d.sessions : [] };
      }
    } catch {
      /* unreadable: start afresh */
    }
    return { docs: {}, sessions: [] };
  };
  const write = (db: LocalDB) => kv.setItem(STORAGE_KEY, JSON.stringify(db));
  const context = (): NexusContext => {
    let settings: Record<string, unknown> = {};
    try {
      settings = (JSON.parse(kv.getItem(NEXUS_KEY) ?? "{}") as { settings?: Record<string, unknown> }).settings ?? {};
    } catch {
      /* no NEXUS data in this browser */
    }
    return { homeZone: typeof settings.homeZone === "string" ? settings.homeZone : localZone(), reducedMotion: settings.reducedMotion === true, hour12: settings.hour12 !== false };
  };
  const newestFirst = (list: Session[]) => [...list].sort((a, b) => b.startedAt - a.startedAt);
  return {
    native: false,
    async load(since, sinceDay, limit) {
      const db = read();
      return { docs: structuredClone(db.docs), sessions: newestFirst(db.sessions).filter((s) => s.startedAt >= since).slice(0, limit).map(summaryOf), days: dayTotals(db.sessions, sinceDay), totalSessions: db.sessions.length, context: context() };
    },
    async commit(session, docs, activity) {
      const db = read();
      if (session) {
        if (!session.id || session.endedAt < session.startedAt || !/^\d{4}-\d{2}-\d{2}$/.test(session.day) || session.accuracy < 0 || session.accuracy > 100) throw new Error("this round cannot be saved");
        db.sessions = [...db.sessions.filter((s) => s.id !== session.id), structuredClone(session)];
      }
      for (const [k, v] of Object.entries(docs)) db.docs[k] = structuredClone(v);
      write(db);
      if (activity.length) {
        // the browser preview of NEXUS keeps its history in its own entry: add to it the way the database would
        try {
          const nx = JSON.parse(kv.getItem(NEXUS_KEY) ?? "null") as { activity?: unknown[] } | null;
          if (nx) {
            nx.activity = [...activity, ...(nx.activity ?? [])];
            kv.setItem(NEXUS_KEY, JSON.stringify(nx));
          }
        } catch {
          /* not essential */
        }
      }
    },
    async session(id) {
      return structuredClone(read().sessions.find((s) => s.id === id) ?? null);
    },
    async sessions(since, limit, mode) {
      return newestFirst(read().sessions).filter((s) => s.startedAt >= since && (!mode || s.mode === mode)).slice(0, limit).map(summaryOf);
    },
    async top(mode, variant, limit) {
      return read().sessions.filter((s) => s.mode === mode && (variant == null || s.variant === variant) && s.counted && s.completed).sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy || a.startedAt - b.startedAt).slice(0, limit).map(summaryOf);
    },
    async days(sinceDay) {
      return dayTotals(read().sessions, sinceDay);
    },
    async summary(sinceDay) {
      const db = read();
      const docs: Record<string, unknown> = {};
      for (const k of ["profile", "missions", "settings", "campaign"]) if (k in db.docs) docs[k] = structuredClone(db.docs[k]);
      return { docs, days: dayTotals(db.sessions, sinceDay), last: newestFirst(db.sessions).map(summaryOf)[0] ?? null, totalSessions: db.sessions.length };
    },
    async exportProgress() {
      if (!opts.files) return null;
      const db = read();
      const text = JSON.stringify({ app: BUNDLE_APP, format: 1, exportedAt: Date.now(), docs: db.docs, sessions: db.sessions }, null, 2);
      const name = `typequest-progress-${new Date().toISOString().slice(0, 10)}.json`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return name;
    },
    async importProgress() {
      if (!opts.files) return null;
      const file = await new Promise<File | null>((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "application/json,.json";
        input.onchange = () => resolve(input.files?.[0] ?? null);
        input.oncancel = () => resolve(null);
        input.click();
      });
      if (!file) return null;
      const b = JSON.parse(await file.text()) as { app?: string; docs?: Record<string, unknown>; sessions?: Session[] };
      if (b.app !== BUNDLE_APP) throw new Error("that file is not a TypeQuest export");
      kv.setItem(`${STORAGE_KEY}.before-restore`, kv.getItem(STORAGE_KEY) ?? "");
      write({ docs: b.docs ?? {}, sessions: Array.isArray(b.sessions) ? b.sessions : [] });
      return "this browser's storage";
    },
    async reset() {
      kv.setItem(`${STORAGE_KEY}.before-reset`, kv.getItem(STORAGE_KEY) ?? "");
      write({ docs: {}, sessions: [] });
      return "this browser's storage";
    },
    onChanged(cb) {
      if (typeof window === "undefined") return () => {};
      const on = (e: StorageEvent) => {
        if (e.key === STORAGE_KEY) cb();
      };
      window.addEventListener("storage", on);
      return () => window.removeEventListener("storage", on);
    },
  };
}

export function memoryKV(): KV {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

let shared: Promise<TqBackend> | null = null;

/** The backend for this window: the database in the desktop app, local storage in a browser. */
export function getTqBackend(): Promise<TqBackend> {
  shared ??= isTauri() ? tauriBackend() : Promise.resolve(localBackend(window.localStorage, { files: true }));
  return shared;
}
