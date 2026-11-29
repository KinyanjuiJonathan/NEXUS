import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { copyText, invokeSafe, linkChatCancel, linkChatSend, native, openaiClearKey, openaiHasKey, openaiModels, openaiSetKey } from "@/lib/platform";
import { createLinkChatStore, type LinkBackend, type LinkChatState } from "./store";

const CURRENT_KEY = "nexus.linkchat.current";

const remember = {
  get: () => {
    try {
      return localStorage.getItem(CURRENT_KEY);
    } catch {
      return null;
    }
  },
  set: (v: string | null) => {
    try {
      if (v) localStorage.setItem(CURRENT_KEY, v);
      else localStorage.removeItem(CURRENT_KEY);
    } catch {
      /* not essential */
    }
  },
};

/** In the desktop app: the NEXUS database and the OpenAI connection on the native side. */
const desktop: LinkBackend = {
  list: (kind) => invokeSafe("records_list", { kind }),
  put: (kind, record) => invokeSafe("record_put", { kind, record }),
  remove: (kind, id) => invokeSafe("record_delete", { kind, id }),
  hasKey: openaiHasKey,
  setKey: openaiSetKey,
  clearKey: openaiClearKey,
  models: openaiModels,
  send: linkChatSend,
  cancel: linkChatCancel,
  remember,
};

/** In a browser preview: chats are kept in this browser, and nothing can be sent. */
function preview(): LinkBackend {
  const key = (k: string) => `nexus.linkchat.${k}`;
  const read = <T,>(k: string): T[] => {
    try {
      return JSON.parse(localStorage.getItem(key(k)) ?? "[]") as T[];
    } catch {
      return [];
    }
  };
  const write = (k: string, v: unknown) => {
    try {
      localStorage.setItem(key(k), JSON.stringify(v));
    } catch {
      /* preview only */
    }
  };
  const off = () => Promise.reject(new Error("Linked chats run in the NEXUS desktop app for Windows."));
  return {
    list: async (kind) => read(kind),
    put: async (kind, record) => write(kind, [...read<{ id: string }>(kind).filter((r) => r.id !== record.id), record]),
    remove: async (kind, id) => write(kind, read<{ id: string }>(kind).filter((r) => r.id !== id)),
    hasKey: async () => false,
    setKey: off,
    clearKey: async () => {},
    models: off,
    send: off,
    cancel: async () => {},
    remember,
  };
}

export const linkChatStore = createLinkChatStore(native ? desktop : preview());
export const linkChat = () => linkChatStore.getState();
export function useLinkChat<T>(pick: (s: LinkChatState) => T): T {
  return useStore(linkChatStore, useShallow(pick));
}
export { copyText };
