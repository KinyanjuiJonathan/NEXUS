import { describe, expect, it } from "vitest";
import { createLinkChatStore, type LinkBackend, type SendRequest } from "./store";

/** A backend in memory, whose OpenAI answers are scripted per test. */
function fake(opts: { key?: boolean } = {}) {
  const tables: Record<string, Map<string, unknown>> = { linkchat: new Map(), linkchat_msg: new Map() };
  const sent: SendRequest[] = [];
  let answer: (req: SendRequest, onDelta: (t: string) => void) => Promise<{ responseId: string; text: string; rebuilt: boolean }> = async (_req, onDelta) => {
    onDelta("Hel");
    onDelta("lo");
    return { responseId: `resp_${sent.length}`, text: "Hello", rebuilt: false };
  };
  let hasKey = opts.key ?? true;
  const cancelled: string[] = [];
  const backend: LinkBackend = {
    list: async (kind) => [...tables[kind].values()] as never,
    put: async (kind, r) => void tables[kind].set(r.id, structuredClone(r)),
    remove: async (kind, id) => void tables[kind].delete(id),
    hasKey: async () => hasKey,
    setKey: async (k) => {
      if (!k.startsWith("sk-")) throw new Error("That doesn't look like an OpenAI API key (it starts with sk-).");
      hasKey = true;
    },
    clearKey: async () => {
      hasKey = false;
    },
    models: async () => ({ models: ["gpt-5", "gpt-5-mini"], suggested: "gpt-5" }),
    send: (req, onDelta) => {
      sent.push(structuredClone(req));
      return answer(req, onDelta);
    },
    cancel: async (id) => void cancelled.push(id),
  };
  let n = 0;
  let t = 1_000;
  const store = createLinkChatStore(backend, () => (t += 1000), () => `id${++n}`);
  return { store, sent, tables, cancelled, setAnswer: (a: typeof answer) => (answer = a) };
}

describe("linked chats", () => {
  it("an archived chat keeps its history, is not sent to, and can be brought back", async () => {
    const { store, sent, tables } = fake();
    const s = () => store.getState();
    await s().load();
    await new Promise((r) => setTimeout(r, 0));
    const a = (await s().saveChat({ name: "A" })) as { id: string };
    const b = (await s().saveChat({ name: "B" })) as { id: string };
    await s().send("hi");
    expect(await s().archiveChat(b.id, true)).toBeNull();
    expect(s().currentId).toBe(a.id);
    expect(s().historyOf(b.id)).toHaveLength(2);
    expect(await s().send("more", { chatId: b.id })).toBeNull();
    expect(s().error).toMatch(/archived/);
    expect(sent).toHaveLength(1);
    expect((tables.linkchat.get(b.id) as { archivedAt: number }).archivedAt).toBeGreaterThan(0);
    await s().archiveChat(a.id, true);
    expect(s().currentId).toBeNull();
    await s().load();
    expect(s().currentId).toBeNull();
    await s().archiveChat(b.id, false);
    expect(s().currentId).toBe(b.id);
    expect(await s().send("again")).not.toBeNull();
  });

  it("a new chat gets the suggested model and becomes the current one", async () => {
    const { store } = fake();
    await store.getState().load();
    await new Promise((r) => setTimeout(r, 0));
    const chat = await store.getState().saveChat({ name: "Reviews", instructions: "Answer briefly." });
    expect(chat).toMatchObject({ name: "Reviews", model: "gpt-5", allowed: false, lastResponseId: null });
    expect(store.getState().currentId).toBe((chat as { id: string }).id);
    expect(await store.getState().saveChat({ name: " reviews " })).toBe("Another linked chat already has that name.");
    expect(await store.getState().saveChat({ name: "" })).toBe("Give the chat a name.");
  });

  it("sends, streams the answer, keeps both in the history, and continues from the last answer next time", async () => {
    const { store, sent } = fake();
    await store.getState().load();
    await new Promise((r) => setTimeout(r, 0));
    const chat = (await store.getState().saveChat({ name: "Reviews", instructions: "Answer briefly." })) as { id: string };
    const seen: string[] = [];
    const unsub = store.subscribe((s) => s.sending && seen.push(s.sending.text));
    const reply = await store.getState().send("  First question  ");
    unsub();
    expect(reply).toMatchObject({ role: "assistant", text: "Hello", model: "gpt-5" });
    expect(seen).toContain("Hel");
    expect(seen).toContain("Hello");
    expect(sent[0]).toMatchObject({ model: "gpt-5", instructions: "Answer briefly.", input: "First question", previous: null, history: [] });
    expect(store.getState().chats[0]).toMatchObject({ lastResponseId: "resp_1", allowed: true });
    await store.getState().send("Second");
    expect(sent[1]).toMatchObject({ previous: "resp_1", input: "Second" });
    expect(sent[1].history).toEqual([{ role: "user", text: "First question" }, { role: "assistant", text: "Hello" }]);
    expect(store.getState().historyOf(chat.id).map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(store.getState().sending).toBeNull();
  });

  it("a failed send says why, keeps nothing half-done in the conversation, and does not lose the chain", async () => {
    const { store, sent, setAnswer } = fake();
    await store.getState().load();
    await store.getState().saveChat({ name: "A" });
    await store.getState().send("one");
    setAnswer(async () => {
      throw "OpenAI is limiting requests from this key: too many at once, or the account is out of credit.";
    });
    expect(await store.getState().send("two")).toBeNull();
    expect(store.getState().error).toMatch(/out of credit/);
    const failed = store.getState().messages.find((m) => m.text === "two")!;
    expect(failed.failed).toBe(true);
    setAnswer(async () => ({ responseId: "resp_x", text: "ok", rebuilt: false }));
    await store.getState().send("three");
    // still continues from the last good answer, and the failed message is not part of the history
    expect(sent[2]).toMatchObject({ previous: "resp_1" });
    expect(sent[2].history.map((h) => h.text)).toEqual(["one", "Hello"]);
  });

  it("stopping keeps what was written, and the next message rebuilds the conversation with it", async () => {
    const { store, sent, setAnswer, cancelled } = fake();
    await store.getState().load();
    await store.getState().saveChat({ name: "A" });
    setAnswer(async (_req, onDelta) => {
      onDelta("Partial answ");
      await store.getState().cancel();
      throw "Stopped. What was written so far is kept.";
    });
    const reply = await store.getState().send("long question");
    expect(cancelled).toHaveLength(1);
    expect(reply).toMatchObject({ text: "Partial answ", partial: true });
    expect(store.getState().note).toMatch(/^Stopped/);
    expect(store.getState().error).toBeNull();
    expect(store.getState().chats[0].lastResponseId).toBeNull();
    setAnswer(async () => ({ responseId: "r2", text: "Full", rebuilt: false }));
    await store.getState().send("go on");
    expect(sent[1]).toMatchObject({ previous: null });
    expect(sent[1].history).toEqual([{ role: "user", text: "long question" }, { role: "assistant", text: "Partial answ" }]);
  });

  it("nothing is sent without a key, a chat or text", async () => {
    const { store, sent } = fake({ key: false });
    await store.getState().load();
    expect(await store.getState().send("x")).toBeNull();
    expect(store.getState().error).toBe("Choose or create a linked chat first.");
    await store.getState().saveChat({ name: "A", model: "gpt-5" });
    expect(await store.getState().send("x")).toBeNull();
    expect(store.getState().error).toBe("Add your OpenAI API key first.");
    expect(await store.getState().setKey("nope")).toMatch(/OpenAI API key/);
    expect(await store.getState().setKey("sk-proj-abcdefghijklmnop")).toBeNull();
    expect(await store.getState().send("   ")).toBeNull();
    expect(store.getState().error).toBe("There is no text to send.");
    expect(sent).toHaveLength(0);
  });

  it("changing the model or instructions starts the conversation afresh; chats and history survive a restart", async () => {
    const { store, tables } = fake();
    await store.getState().load();
    const chat = (await store.getState().saveChat({ name: "A", model: "gpt-5" })) as { id: string };
    await store.getState().send("hi");
    expect(store.getState().chats[0].lastResponseId).toBe("resp_1");
    await store.getState().saveChat({ id: chat.id, name: "A", model: "gpt-5-mini" });
    expect(store.getState().chats[0]).toMatchObject({ model: "gpt-5-mini", lastResponseId: null });
    // a new store on the same records: everything is there
    const again = createLinkChatStore({
      list: async (kind) => [...tables[kind].values()] as never,
      put: async () => {},
      remove: async () => {},
      hasKey: async () => true,
      setKey: async () => {},
      clearKey: async () => {},
      models: async () => ({ models: [], suggested: null }),
      send: async () => ({ responseId: "", text: "", rebuilt: false }),
      cancel: async () => {},
    });
    await again.getState().load();
    expect(again.getState().chats.map((c) => c.name)).toEqual(["A"]);
    expect(again.getState().historyOf(chat.id).map((m) => m.text)).toEqual(["hi", "Hello"]);
    await store.getState().clearHistory(chat.id);
    expect(store.getState().historyOf(chat.id)).toHaveLength(0);
    await store.getState().removeChat(chat.id);
    expect(store.getState().chats).toHaveLength(0);
    expect(store.getState().currentId).toBeNull();
  });
});
