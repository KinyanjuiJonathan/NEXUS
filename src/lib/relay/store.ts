import { create } from "zustand";
import { pickRegion, relayClipboard, relayPaste, relayPoint, screenRead } from "@/lib/platform";
import { layout } from "@/lib/typer/extract";
import { DEFAULT_RELAY, blocker, buildPrompt, isAnswer, newLines, readConfig, tidy, withoutEcho, type RelayConfig, type RelayStep } from "./logic";

/**
 * The relay as it runs. Nothing here acts by itself on another app: reading the
 * chat only fills in the message; clicking and pasting happen on `advance()`,
 * which is the user's key or button.
 */

const KEY = "nexus.relay";
const load = (): RelayConfig => {
  try {
    return readConfig(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return DEFAULT_RELAY;
  }
};

interface RelayStore {
  config: RelayConfig;
  /** Relay is the mode on screen: the start/stop key belongs to it. */
  active: boolean;
  step: RelayStep;
  /** The message waiting to be sent (editable). */
  message: string;
  /** The answer that was copied, once seen. */
  answer: string;
  busy: boolean;
  note: string;
  error: string;
  /** Seconds left while a place is being saved, and which one. */
  placing: { which: "ask" | "reply"; left: number } | null;
  rounds: number;
  set(patch: Partial<RelayConfig>): void;
  setActive(on: boolean): void;
  setMessage(text: string): void;
  markRegion(): Promise<void>;
  savePlace(which: "ask" | "reply"): Promise<void>;
  /** Read the chat now. `auto` readings only report a message that is new. */
  capture(auto?: boolean): Promise<void>;
  /** Do the next step: read the chat, send the message, or send the answer back. */
  advance(): Promise<void>;
  /** Look at the clipboard for an answer (called while waiting for one). */
  peek(): Promise<void>;
  restart(): void;
}

/** What the chat showed at the last reading, and the last text sent into it. Not shown, so not in the store. */
let seen: string[] = [];
let sentReply = "";
let sentPrompt = "";

const words = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function read(region: NonNullable<RelayConfig["region"]>): Promise<string[]> {
  const lines = await screenRead(region);
  return tidy(layout(lines, { height: region.h }).map((l) => l.text));
}

export const useRelay = create<RelayStore>((set, get) => ({
  config: load(),
  active: false,
  step: "capture",
  message: "",
  answer: "",
  busy: false,
  note: "",
  error: "",
  placing: null,
  rounds: 0,

  set: (patch) => {
    const config = { ...get().config, ...patch };
    set({ config });
    try {
      localStorage.setItem(KEY, JSON.stringify(config));
    } catch {
      /* kept for this run only */
    }
  },
  setActive: (active) => set({ active }),
  setMessage: (message) => set({ message, step: message.trim() ? (get().step === "capture" ? "send" : get().step) : get().step === "send" ? "capture" : get().step }),

  markRegion: async () => {
    set({ error: "" });
    try {
      const region = await pickRegion(true);
      if (!region) return;
      get().set({ region });
      // what is on screen now is already read: only later messages count as new
      seen = await read(region).catch(() => []);
      set({ note: "Chat area saved. Messages that arrive from now on are picked up." });
    } catch (e) {
      set({ error: words(e) });
    }
  },

  savePlace: async (which) => {
    if (get().placing) return;
    set({ error: "" });
    for (let left = 3; left > 0; left--) {
      set({ placing: { which, left } });
      await new Promise((r) => setTimeout(r, 1000));
    }
    try {
      const p = await relayPoint();
      get().set(which === "ask" ? { ask: p } : { reply: p });
      set({ note: which === "ask" ? "Place of the answering text box saved." : "Place of the chat's text box saved." });
    } catch (e) {
      set({ error: words(e) });
    } finally {
      set({ placing: null });
    }
  },

  capture: async (auto = false) => {
    const { config, busy, step } = get();
    if (busy || !config.region || (auto && step !== "capture")) return;
    if (!auto) set({ busy: true, error: "" });
    try {
      const now = await read(config.region);
      const fresh = withoutEcho(newLines(seen, now), sentReply);
      seen = now;
      // a reading that started while the user moved on must not overwrite their step
      if (auto && (get().step !== "capture" || get().busy)) return;
      if (fresh.length) set({ message: fresh.join("\n"), step: "send", note: auto ? "New message picked up." : "Message read." });
      else if (!auto) {
        // asked for by hand and nothing is new: offer what the chat shows, so the key is never a dead end
        if (now.length) set({ message: now.join("\n"), step: "send", note: "Nothing new, so this is everything the chat area shows. Trim it if needed." });
        else set({ note: "No text was found in the chat area." });
      }
    } catch (e) {
      if (!auto) set({ error: words(e) });
    } finally {
      if (!auto) set({ busy: false });
    }
  },

  peek: async () => {
    const s = get();
    if (s.step !== "answer" || s.busy) return;
    const clip = await relayClipboard().catch(() => "");
    if (get().step === "answer" && isAnswer(clip, sentPrompt) && clip !== get().answer) set({ answer: clip, note: "Answer copied. Press the key to put it in the chat." });
  },

  advance: async () => {
    const s = get();
    if (s.busy || s.placing) return;
    const missing = blocker(s.step, s.config);
    if (missing) return set({ error: missing });
    if (s.step === "capture") return get().capture(false);
    set({ busy: true, error: "" });
    try {
      if (s.step === "send") {
        const prompt = buildPrompt(s.config.prefix, s.message);
        if (!prompt) throw new Error("There is no message to send yet.");
        await relayPaste(s.config.ask!, prompt, s.config.enterAsk);
        sentPrompt = prompt;
        set({ step: "answer", answer: "", note: s.config.enterAsk ? "Sent. Copy the answer when it is ready, then press the key." : "Pasted. Send it, copy the answer, then press the key." });
      } else {
        const clip = await relayClipboard();
        const answer = isAnswer(clip, sentPrompt) ? clip : s.answer;
        if (!answer.trim()) throw new Error("Copy the answer first, then press the key again.");
        await relayPaste(s.config.reply!, answer, s.config.enterReply);
        sentReply = answer;
        set({ step: "capture", message: "", answer, rounds: s.rounds + 1, note: s.config.enterReply ? "Answer sent. Waiting for the next message." : "Answer pasted in the chat. Send it when you are happy with it." });
      }
    } catch (e) {
      set({ error: words(e) });
    } finally {
      set({ busy: false });
    }
  },

  restart: () => set({ step: "capture", message: "", answer: "", error: "", note: "Started over. Waiting for a message." }),
}));
