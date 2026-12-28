import { createStore } from "zustand/vanilla";

/**
 * Linked chats: named conversations with a GPT model that the Auto Typer
 * sends text to. Each chat keeps its own settings and history in NEXUS; the
 * conversation itself is continued at OpenAI from the id of its last answer,
 * and rebuilt from the history here when that is no longer available.
 */

export interface LinkChat {
  id: string;
  name: string;
  model: string;
  /** Standing instructions sent with every message ("Answer in British English", the context of an existing chat…). */
  instructions: string;
  /** The last answer in this chat at OpenAI, to continue from. Null: rebuild from the history kept here. */
  lastResponseId: string | null;
  /** The user agreed that text goes from NEXUS to this chat. */
  allowed: boolean;
  /** Each capture of the reading region is sent to this chat by itself. */
  sendCaptures: boolean;
  createdAt: number;
  updatedAt: number;
  /** Put away: kept with its history, but not offered for sending (1.1.63). */
  archivedAt?: number | null;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  role: "user" | "assistant";
  text: string;
  at: number;
  /** Where the sent text came from. */
  source?: "text" | "capture";
  /** Not delivered: left out when the conversation is rebuilt. */
  failed?: boolean;
  /** The answer was stopped or broke off before the end. */
  partial?: boolean;
  /** For an answer: the model that wrote it. */
  model?: string;
}

export interface SendRequest {
  id: string;
  model: string;
  instructions: string;
  input: string;
  previous: string | null;
  history: { role: "user" | "assistant"; text: string }[];
}

/** What the store needs from the outside world; the desktop app and the tests each give their own. */
export interface LinkBackend {
  list<T>(kind: "linkchat" | "linkchat_msg"): Promise<T[]>;
  put(kind: "linkchat" | "linkchat_msg", record: { id: string }): Promise<void>;
  remove(kind: "linkchat" | "linkchat_msg", id: string): Promise<void>;
  hasKey(): Promise<boolean>;
  setKey(key: string): Promise<void>;
  clearKey(): Promise<void>;
  models(): Promise<{ models: string[]; suggested: string | null }>;
  send(req: SendRequest, onDelta: (text: string) => void): Promise<{ responseId: string; text: string; rebuilt: boolean }>;
  cancel(id: string): Promise<void>;
  /** Remembered on this PC: which chat was open. */
  remember?: { get(): string | null; set(id: string | null): void };
}

/** How many earlier messages go with a rebuilt conversation. */
export const HISTORY_LIMIT = 40;

export interface LinkChatState {
  ready: boolean;
  hasKey: boolean;
  models: string[];
  suggested: string | null;
  modelsError: string | null;
  chats: LinkChat[];
  messages: ChatMessage[];
  currentId: string | null;
  /** The answer being written right now. */
  sending: { chatId: string; reqId: string; text: string; stopping: boolean } | null;
  /** What went wrong with the last send, in plain words. */
  error: string | null;
  /** Something worth knowing about the last send that is not an error ("Stopped", "conversation rebuilt"). */
  note: string | null;

  load(): Promise<void>;
  setKey(key: string): Promise<string | null>;
  clearKey(): Promise<void>;
  refreshModels(): Promise<void>;
  /** Create (no id) or change a chat. Resolves with the chat, or a reason it could not be saved. */
  saveChat(input: Partial<LinkChat> & { name: string }): Promise<LinkChat | string>;
  removeChat(id: string): Promise<void>;
  /** Put a chat away with its history, or bring it back. Resolves with a reason when it cannot. */
  archiveChat(id: string, archived: boolean): Promise<string | null>;
  clearHistory(id: string): Promise<void>;
  select(id: string | null): void;
  /** Send text to the current chat. Resolves with the answer, or null when nothing came back. */
  send(text: string, opts?: { source?: "text" | "capture"; chatId?: string }): Promise<ChatMessage | null>;
  cancel(): Promise<void>;
  /** Messages of one chat, oldest first. */
  historyOf(chatId: string): ChatMessage[];
  /** The last complete or partial answer in a chat. */
  lastReply(chatId: string): ChatMessage | null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function createLinkChatStore(backend: LinkBackend, now: () => number = () => Date.now(), id: () => string = () => crypto.randomUUID()) {
  return createStore<LinkChatState>()((set, get) => {
    const putChat = async (c: LinkChat) => {
      set((s) => ({ chats: s.chats.some((x) => x.id === c.id) ? s.chats.map((x) => (x.id === c.id ? c : x)) : [...s.chats, c] }));
      await backend.put("linkchat", c);
    };
    const putMessage = async (m: ChatMessage) => {
      set((s) => ({ messages: s.messages.some((x) => x.id === m.id) ? s.messages.map((x) => (x.id === m.id ? m : x)) : [...s.messages, m] }));
      await backend.put("linkchat_msg", m);
    };

    return {
      ready: false,
      hasKey: false,
      models: [],
      suggested: null,
      modelsError: null,
      chats: [],
      messages: [],
      currentId: null,
      sending: null,
      error: null,
      note: null,

      async load() {
        const [chats, messages, hasKey] = await Promise.all([
          backend.list<LinkChat>("linkchat").catch(() => []),
          backend.list<ChatMessage>("linkchat_msg").catch(() => []),
          backend.hasKey().catch(() => false),
        ]);
        chats.sort((a, b) => a.createdAt - b.createdAt);
        messages.sort((a, b) => a.at - b.at);
        const remembered = backend.remember?.get() ?? null;
        const open = chats.filter((c) => !c.archivedAt);
        const currentId = open.some((c) => c.id === remembered) ? remembered : (open[0]?.id ?? null);
        set({ ready: true, chats, messages, hasKey, currentId });
        if (hasKey) void get().refreshModels();
      },

      async setKey(key) {
        try {
          await backend.setKey(key.trim());
        } catch (e) {
          return message(e);
        }
        set({ hasKey: true, error: null });
        await get().refreshModels();
        return get().modelsError;
      },

      async clearKey() {
        await backend.clearKey();
        set({ hasKey: false, models: [], suggested: null, modelsError: null });
      },

      async refreshModels() {
        try {
          const m = await backend.models();
          set({ models: m.models, suggested: m.suggested, modelsError: null });
        } catch (e) {
          set({ modelsError: message(e) });
        }
      },

      async saveChat(input) {
        const name = input.name.trim();
        if (!name) return "Give the chat a name.";
        const cur = get().chats.find((c) => c.id === input.id);
        if (get().chats.some((c) => c.id !== cur?.id && c.name.trim().toLowerCase() === name.toLowerCase())) return "Another linked chat already has that name.";
        const model = (input.model ?? cur?.model ?? get().suggested ?? "").trim();
        if (!model) return "Choose a model.";
        const ts = now();
        const chat: LinkChat = {
          lastResponseId: null,
          allowed: false,
          sendCaptures: false,
          instructions: "",
          createdAt: ts,
          ...cur,
          ...input,
          id: cur?.id ?? id(),
          name,
          model,
          updatedAt: ts,
        };
        // sending every capture is itself the user's agreement to send to this chat
        if (chat.sendCaptures) chat.allowed = true;
        // a new model or new instructions: the conversation is rebuilt from the history, under the new settings
        if (cur && (cur.model !== chat.model || cur.instructions !== chat.instructions)) chat.lastResponseId = null;
        await putChat(chat);
        if (!cur) get().select(chat.id);
        return chat;
      },

      async removeChat(chatId) {
        const msgs = get().messages.filter((m) => m.chatId === chatId);
        set((s) => ({ chats: s.chats.filter((c) => c.id !== chatId), messages: s.messages.filter((m) => m.chatId !== chatId) }));
        await backend.remove("linkchat", chatId);
        for (const m of msgs) await backend.remove("linkchat_msg", m.id);
        if (get().currentId === chatId) get().select(get().chats.find((c) => !c.archivedAt)?.id ?? null);
      },

      async archiveChat(chatId, archived) {
        const chat = get().chats.find((c) => c.id === chatId);
        if (!chat) return "That chat no longer exists.";
        if (get().sending?.chatId === chatId) return "Wait for the answer that is being written, or stop it.";
        await putChat({ ...chat, archivedAt: archived ? now() : null, updatedAt: now() });
        if (!archived) get().select(chatId);
        else if (get().currentId === chatId) get().select(get().chats.find((c) => !c.archivedAt)?.id ?? null);
        return null;
      },

      async clearHistory(chatId) {
        const msgs = get().messages.filter((m) => m.chatId === chatId);
        set((s) => ({ messages: s.messages.filter((m) => m.chatId !== chatId) }));
        for (const m of msgs) await backend.remove("linkchat_msg", m.id);
        const chat = get().chats.find((c) => c.id === chatId);
        // a fresh start at OpenAI too
        if (chat) await putChat({ ...chat, lastResponseId: null, updatedAt: now() });
      },

      select(chatId) {
        set({ currentId: chatId, error: null, note: null });
        backend.remember?.set(chatId);
      },

      async send(text, opts = {}) {
        const input = text.trim();
        const chat = get().chats.find((c) => c.id === (opts.chatId ?? get().currentId));
        set({ error: null, note: null });
        if (!input) {
          set({ error: "There is no text to send." });
          return null;
        }
        if (!chat) {
          set({ error: "Choose or create a linked chat first." });
          return null;
        }
        if (chat.archivedAt) {
          set({ error: "That chat is archived. Bring it back first." });
          return null;
        }
        if (!get().hasKey) {
          set({ error: "Add your OpenAI API key first." });
          return null;
        }
        if (get().sending) {
          set({ error: "Wait for the answer that is being written, or stop it." });
          return null;
        }
        const history = get()
          .messages.filter((m) => m.chatId === chat.id && !m.failed && m.text.trim())
          .slice(-HISTORY_LIMIT)
          .map((m) => ({ role: m.role, text: m.text }));
        const asked: ChatMessage = { id: id(), chatId: chat.id, role: "user", text: input, at: now(), source: opts.source ?? "text" };
        await putMessage(asked);
        const reqId = id();
        set({ sending: { chatId: chat.id, reqId, text: "", stopping: false } });
        try {
          const res = await backend.send(
            { id: reqId, model: chat.model, instructions: chat.instructions, input, previous: chat.lastResponseId, history },
            (delta) => set((s) => (s.sending?.reqId === reqId ? { sending: { ...s.sending, text: s.sending.text + delta } } : {})),
          );
          const reply: ChatMessage = { id: id(), chatId: chat.id, role: "assistant", text: res.text, at: now(), model: chat.model };
          await putMessage(reply);
          const latest = get().chats.find((c) => c.id === chat.id) ?? chat;
          await putChat({ ...latest, lastResponseId: res.responseId || null, allowed: true, updatedAt: now() });
          set({ sending: null, note: res.rebuilt ? "The earlier conversation had expired at OpenAI, so it was rebuilt from the history in NEXUS." : null });
          return reply;
        } catch (e) {
          const why = message(e);
          const written = get().sending?.reqId === reqId ? get().sending!.text : "";
          const stopped = get().sending?.stopping || /^Stopped\b/.test(why);
          if (written.trim()) {
            // what was written is kept; the next message rebuilds the conversation so it includes it
            await putMessage({ id: id(), chatId: chat.id, role: "assistant", text: written, at: now(), partial: true, model: chat.model });
            const latest = get().chats.find((c) => c.id === chat.id) ?? chat;
            await putChat({ ...latest, lastResponseId: null, updatedAt: now() });
          } else {
            await putMessage({ ...asked, failed: true });
          }
          set({ sending: null, ...(stopped ? { note: written.trim() ? "Stopped. What was written so far is kept." : "Stopped before any answer came back." } : { error: why }) });
          return written.trim() ? (get().lastReply(chat.id) ?? null) : null;
        }
      },

      async cancel() {
        const s = get().sending;
        if (!s) return;
        set({ sending: { ...s, stopping: true } });
        await backend.cancel(s.reqId);
      },

      historyOf(chatId) {
        return get().messages.filter((m) => m.chatId === chatId);
      },

      lastReply(chatId) {
        const replies = get().messages.filter((m) => m.chatId === chatId && m.role === "assistant");
        return replies[replies.length - 1] ?? null;
      },
    };
  });
}

