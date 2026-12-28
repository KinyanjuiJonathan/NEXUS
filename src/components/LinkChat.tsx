import { useEffect, useRef, useState } from "react";
import { Archive, ArchiveRestore, Check, ClipboardPaste, Copy, History, KeyRound, Keyboard, MessagesSquare, Plus, SendHorizontal, Settings2, Square, Trash2 } from "lucide-react";
import { nexus } from "@/store";
import { useUI } from "@/store/ui";
import { native } from "@/lib/platform";
import { prepareText } from "@/lib/typer/engine";
import { isBusy, useTyper } from "@/lib/typer/controller";
import { copyText, linkChat, useLinkChat } from "@/lib/linkchat/useLinkChat";
import type { ChatMessage, LinkChat } from "@/lib/linkchat/store";
import { choose, confirm } from "./Confirm";
import { Button, Field, Input, Modal, Select, Toggle, cx } from "./ui";

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** The text box as plain text: formatting markers and escapes taken out, unless it is typed exactly as written. */
export function padAsPlainText(text: string): string {
  return nexus().settings.typer.format === "literal" ? text : prepareText(text, "strip").text;
}

async function copy(text: string) {
  try {
    await copyText(text);
    nexus().toast({ kind: "success", title: "Reply copied", ttl: 2500 });
  } catch (e) {
    nexus().toast({ kind: "warning", title: "Could not copy", body: e instanceof Error ? e.message : String(e), ttl: 5000 });
  }
}

/** Send what is in the text box to the current linked chat, asking once per chat whether that is all right. */
export async function sendPadToChat(): Promise<void> {
  const s = linkChat();
  const chat = s.chats.find((c) => c.id === s.currentId);
  if (!chat) return;
  const text = padAsPlainText(useTyper.getState().text);
  if (!text.trim()) {
    s.send(""); // says there is nothing to send
    return;
  }
  if (!chat.allowed) {
    const ok = await confirm({
      title: `Send to “${chat.name}”?`,
      body: (
        <>
          The text in the box ({text.trim().length.toLocaleString()} characters) goes to OpenAI, to the linked chat <b className="text-fg">{chat.name}</b> ({chat.model}). From now on, sending to this chat will not ask again.
        </>
      ),
      confirmLabel: "Send",
    });
    if (!ok) return;
    await s.saveChat({ ...chat, allowed: true });
  }
  await s.send(text);
}

function KeySetup({ compact, onSaved }: { compact?: boolean; onSaved?: () => void }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    const why = await linkChat().setKey(key);
    setBusy(false);
    setError(why);
    if (!why) {
      setKey("");
      onSaved?.();
    }
  };
  return (
    <form
      className={cx("flex flex-col gap-2", !compact && "rounded-xl border border-line p-3")}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {!compact && (
        <div className="text-sm">
          <b>Connect to OpenAI.</b> <span className="text-fg-2">Paste an API key from your OpenAI account (platform.openai.com → API keys). It is kept in the Windows Credential Manager, not in NEXUS's files. Use of the API is billed by OpenAI, separately from a ChatGPT subscription.</span>
        </div>
      )}
      <div className="flex gap-2">
        <Input id="linkchat-key" type="password" autoComplete="off" spellCheck={false} placeholder="sk-…" value={key} onChange={(e) => setKey(e.target.value)} aria-label="OpenAI API key" className="flex-1 font-mono" />
        <Button type="submit" variant="primary" icon={<KeyRound size={14} />} disabled={busy || !key.trim() || !native}>{busy ? "Checking…" : "Save key"}</Button>
      </div>
      {!native && <p className="text-[11px] text-muted">Linked chats run in the NEXUS desktop app for Windows.</p>}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </form>
  );
}

/**
 * The OpenAI API key: whether one is saved, and the way to change or remove it.
 * Shown in the linked chat's key dialog and in Settings.
 */
export function ApiKeyManager() {
  const { hasKey, modelsError, models } = useLinkChat((s) => ({ hasKey: s.hasKey, modelsError: s.modelsError, models: s.models }));
  const [changing, setChanging] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!linkChat().ready) void linkChat().load();
  }, []);
  const remove = async () => {
    const ok = await confirm({ title: "Remove the OpenAI API key?", body: "Linked chats stop working until a key is added again. Your chats and their history stay.", confirmLabel: "Remove", danger: true });
    if (!ok) return;
    await linkChat().clearKey();
    setChanging(false);
    setDone(false);
  };
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <KeyRound size={15} className={hasKey ? "text-success" : "text-muted"} />
        <span className="min-w-0 flex-1">
          {hasKey ? <>An OpenAI API key is saved in the Windows Credential Manager.</> : <>No OpenAI API key is saved yet.</>}
          {hasKey && (modelsError ? <span className="block text-xs text-danger">{modelsError}</span> : models.length ? <span className="block text-xs text-muted">It works: {models.length} chat model{models.length === 1 ? "" : "s"} available.</span> : null)}
          {done && <span className="block text-xs text-success">The new key is saved and in use.</span>}
        </span>
        {hasKey && !changing && <Button size="sm" variant="primary" icon={<KeyRound size={13} />} onClick={() => { setChanging(true); setDone(false); }}>Change key</Button>}
        {hasKey && changing && <Button size="sm" variant="ghost" onClick={() => setChanging(false)}>Cancel</Button>}
        {hasKey && <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} className="hover:!text-danger" onClick={() => void remove()}>Remove</Button>}
      </div>
      {(!hasKey || changing) && (
        <>
          {changing && <p className="text-xs text-fg-2">Paste the new key. It replaces the old one for every linked chat; the chats and their history stay.</p>}
          <KeySetup compact onSaved={() => { setChanging(false); setDone(true); }} />
          <p className="text-[11px] text-muted">Get a key at platform.openai.com → API keys. It is kept in the Windows Credential Manager, never in NEXUS's files. Use of the API is billed by OpenAI, separately from a ChatGPT subscription.</p>
        </>
      )}
    </div>
  );
}

function KeyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="OpenAI API key" icon={<KeyRound size={18} className="text-accent" />} width={520} footer={<Button variant="ghost" className="ml-auto" onClick={onClose}>Close</Button>}>
      <ApiKeyManager />
    </Modal>
  );
}

/** Chats that were put away: read them, bring them back, or delete them. */
function ArchivedChats({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { chats, messages } = useLinkChat((s) => ({ chats: s.chats, messages: s.messages }));
  const [reading, setReading] = useState<string | null>(null);
  const list = chats.filter((c) => c.archivedAt).sort((a, b) => b.archivedAt! - a.archivedAt!);
  const remove = async (c: LinkChat) => {
    if (await confirm({ title: `Delete “${c.name}”?`, body: "The chat and its history in NEXUS are deleted. Nothing in your ChatGPT account is affected.", confirmLabel: "Delete", danger: true })) await linkChat().removeChat(c.id);
  };
  return (
    <Modal open={open} onClose={onClose} title="Archived chats" icon={<Archive size={18} className="text-accent" />} width={620} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="flex flex-col gap-2">
        {list.length === 0 && <p className="text-sm text-muted">No archived chats.</p>}
        {list.map((c) => {
          const history = messages.filter((m) => m.chatId === c.id);
          const on = reading === c.id;
          return (
            <div key={c.id} className="rounded-xl border border-line px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="flex-1 min-w-0 text-left" aria-expanded={on} onClick={() => setReading(on ? null : c.id)}>
                  <span className="block truncate text-sm font-medium">{c.name}</span>
                  <span className="text-[11px] text-muted">{history.length} message{history.length === 1 ? "" : "s"} · archived {new Date(c.archivedAt!).toLocaleDateString()}</span>
                </button>
                <Button size="sm" variant="ghost" onClick={() => setReading(on ? null : c.id)}>{on ? "Close" : "Read"}</Button>
                <Button size="sm" variant="soft" icon={<ArchiveRestore size={13} />} onClick={() => void linkChat().archiveChat(c.id, false)}>Restore</Button>
                <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} aria-label={`Delete ${c.name}`} onClick={() => void remove(c)} />
              </div>
              {on && (
                <div className="mt-2 max-h-[300px] overflow-auto scroll-y flex flex-col gap-2 border-t border-line pt-2">
                  {history.length === 0 && <p className="text-xs text-muted">This chat has no messages.</p>}
                  {history.map((m) => <div key={m.id} className="text-sm"><b className="text-[11px] text-muted">{m.role === "user" ? "You" : m.model ?? "Reply"}</b><p className="whitespace-pre-wrap break-words">{m.text}</p></div>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

/** Create or change a linked chat. */
function ChatDialog({ open, chat, onClose }: { open: boolean; chat: LinkChat | null; onClose: () => void }) {
  const { models, suggested, modelsError } = useLinkChat((s) => ({ models: s.models, suggested: s.suggested, modelsError: s.modelsError }));
  const [name, setName] = useState("");
  const [model, setModel] = useState("");
  const [instructions, setInstructions] = useState("");
  const [sendCaptures, setSendCaptures] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setName(chat?.name ?? "");
    setModel(chat?.model ?? suggested ?? models[0] ?? "");
    setInstructions(chat?.instructions ?? "");
    setSendCaptures(chat?.sendCaptures ?? false);
    setError(null);
  }, [open, chat]); // eslint-disable-line react-hooks/exhaustive-deps
  const options = [...new Set([model, ...models].filter(Boolean))];
  const save = async () => {
    const r = await linkChat().saveChat({ ...(chat ?? {}), name, model, instructions, sendCaptures });
    if (typeof r === "string") return setError(r);
    onClose();
  };
  const remove = async () => {
    if (!chat) return;
    const ok = await confirm({ title: `Delete “${chat.name}”?`, body: "The chat and its history in NEXUS are deleted. Nothing in your ChatGPT account is affected.", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    await linkChat().removeChat(chat.id);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={chat ? `Linked chat: ${chat.name}` : "New linked chat"}
      icon={<MessagesSquare size={18} className="text-accent" />}
      width={560}
      footer={
        <div className="flex items-center gap-2 w-full">
          {chat && <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => void remove()} className="hover:!text-danger">Delete</Button>}
          <Button variant="ghost" className="ml-auto" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()}>{chat ? "Save" : "Create chat"}</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Name" hint="For example the project or the kind of question, so you can pick it quickly.">
          <Input id="linkchat-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Model" hint={modelsError ? `Could not load the list of models: ${modelsError} You can type a model name.` : "The models your API key can use."}>
          {modelsError || !options.length ? (
            <Input id="linkchat-model" value={model} onChange={(e) => setModel(e.target.value)} placeholder="gpt-…" spellCheck={false} className="font-mono" />
          ) : (
            <Select id="linkchat-model" value={model} onChange={(e) => setModel(e.target.value)}>
              {options.map((m) => <option key={m} value={m}>{m}{m === suggested ? "  (suggested)" : ""}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Instructions" hint="Sent with every message. To carry on from a ChatGPT chat, paste what it needs to know here: the task, the style, the facts already settled.">
          <textarea id="linkchat-instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={5} className="rounded-xl bg-hover border border-line px-3 py-2 text-sm text-fg placeholder:text-muted outline-none focus:border-accent resize-y" placeholder="For example: You review behaviour reports for coding models. Answer in short paragraphs, in British English." />
        </Field>
        <Toggle checked={sendCaptures} onChange={setSendCaptures} label="Send each reading-region capture to this chat" description="A right-click in the reading region captures the text and sends what is new to this chat straight away; the reply can be copied from the region's bar. Turning this on is your agreement to send to this chat." />
        {chat && (chat.model !== model || chat.instructions !== instructions) && <p className="text-[11px] text-warning">With a new model or new instructions, the next message starts the conversation at OpenAI afresh, with the history kept in NEXUS.</p>}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        <div className="border-t border-line pt-3">
          <ApiKeyManager />
        </div>
      </div>
    </Modal>
  );
}

function Reply({ message, streaming, onCopy }: { message: ChatMessage | null; streaming: string | null; onCopy?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (streaming != null && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [streaming]);
  const text = streaming ?? message?.text ?? "";
  return (
    <div ref={box} className="linkchat-reply max-h-[300px] min-h-[64px] overflow-y-auto scroll-y rounded-xl bg-hover border border-line px-3 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words" aria-live="polite" onDoubleClick={onCopy}>
      {text || (streaming != null ? <span className="text-muted">Waiting for the first words…</span> : null)}
      {streaming != null && <span className="live-caret" />}
    </div>
  );
}

/**
 * A linked GPT chat under the Auto Typer's text box: send the text box to it
 * (typed, pasted or captured from the screen), watch the reply arrive, and
 * copy it, put it in the text box, or have it typed into another app.
 */
export function LinkChatPanel() {
  const s = useLinkChat((st) => ({ ready: st.ready, hasKey: st.hasKey, chats: st.chats, currentId: st.currentId, sending: st.sending, error: st.error, note: st.note, messages: st.messages }));
  const typing = useTyper((t) => isBusy(t.status) || t.starting);
  const [dialog, setDialog] = useState<"new" | "edit" | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const keyRejected = useLinkChat((st) => !!st.modelsError && /API key/i.test(st.modelsError));
  const [showHistory, setShowHistory] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!linkChat().ready) void linkChat().load();
  }, []);
  const active = s.chats.filter((c) => !c.archivedAt);
  const archivedCount = s.chats.length - active.length;
  const chat = active.find((c) => c.id === s.currentId) ?? null;
  const history = chat ? s.messages.filter((m) => m.chatId === chat.id) : [];
  const last = [...history].reverse().find((m) => m.role === "assistant") ?? null;
  const streaming = s.sending && s.sending.chatId === chat?.id ? s.sending.text : null;
  const sending = !!s.sending;

  // Ctrl+Enter sends the text box, from anywhere on this screen
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || useUI.getState().view !== "typer" || document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      if (!linkChat().sending) void sendPadToChat();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const doCopy = async () => {
    if (!last) return;
    await copy(last.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  const putInBox = async () => {
    if (!last) return;
    const pad = useTyper.getState().text;
    if (!pad.trim()) return useTyper.getState().setText(last.text);
    const how = await choose({
      title: "Put the reply in the text box",
      body: "The text box already has text in it.",
      choices: [
        { value: "below", label: "Add below", variant: "soft" },
        { value: "replace", label: "Replace it", variant: "primary" },
      ],
    });
    if (how === "replace") useTyper.getState().setText(last.text);
    if (how === "below") useTyper.getState().setText(`${pad.replace(/\s+$/, "")}\n\n${last.text}`);
  };
  const typeIt = () => last && void useTyper.getState().start(last.text);

  return (
    <section aria-label="Linked chat" className={cx("linkchat mt-3 rounded-xl border p-3 flex flex-col gap-2.5", sending ? "linkchat-on" : "border-line")}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-semibold" style={{ color: sending ? "var(--accent)" : "var(--muted)" }}>
          <MessagesSquare size={14} /> Linked chat
        </span>
        {s.hasKey && active.length > 0 && (
          <>
            <Select className="!w-48 !h-8 !text-sm" value={s.currentId ?? ""} onChange={(e) => linkChat().select(e.target.value)} disabled={sending} aria-label="Linked chat">
              {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Button size="sm" variant="ghost" icon={<Settings2 size={14} />} onClick={() => setDialog("edit")} disabled={!chat} aria-label="Chat settings" title="Name, model, instructions, API key" className="!px-2" />
            <Button size="sm" variant="ghost" icon={<Archive size={14} />} onClick={() => chat && void linkChat().archiveChat(chat.id, true)} disabled={!chat || sending} aria-label="Archive this chat" title="Put this chat away with its history. Bring it back from Archived." className="!px-2" />
          </>
        )}
        {s.hasKey && <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setDialog("new")} disabled={sending}>New chat</Button>}
        {archivedCount > 0 && <Button size="sm" variant="ghost" icon={<Archive size={14} />} onClick={() => setArchiveOpen(true)}>Archived ({archivedCount})</Button>}
        <ArchivedChats open={archiveOpen} onClose={() => setArchiveOpen(false)} />
        {s.hasKey && <Button size="sm" variant="ghost" icon={<KeyRound size={14} />} onClick={() => setKeyOpen(true)} disabled={sending} title="Change or remove the OpenAI API key">API key</Button>}
        {s.hasKey && chat && (
          <span className="ml-auto flex items-center gap-2">
            {sending ? (
              <Button size="sm" variant="danger" icon={<Square size={13} />} onClick={() => void linkChat().cancel()} disabled={s.sending?.stopping}>{s.sending?.stopping ? "Stopping…" : "Stop"}</Button>
            ) : (
              <Button size="sm" variant="primary" icon={<SendHorizontal size={14} />} onClick={() => void sendPadToChat()} title="Send the text box to this chat (Ctrl+Enter)">Send to chat</Button>
            )}
          </span>
        )}
      </div>

      {s.hasKey && (keyRejected || (s.error && /API key/i.test(s.error))) && (
        <div role="alert" className="rounded-lg border border-[color-mix(in_oklab,var(--danger)_45%,transparent)] bg-[color-mix(in_oklab,var(--danger)_8%,transparent)] px-3 py-2 text-xs text-danger flex flex-wrap items-center gap-2">
          <span className="flex-1 min-w-[200px]">OpenAI did not accept the saved API key.</span>
          <Button size="sm" variant="soft" icon={<KeyRound size={13} />} onClick={() => setKeyOpen(true)}>Change key</Button>
        </div>
      )}
      {!s.ready ? null : !s.hasKey ? (
        <KeySetup />
      ) : !chat ? (
        <div className="rounded-xl border border-dashed border-line p-3 text-sm text-fg-2 flex flex-wrap items-center gap-3">
          <span className="flex-1 min-w-[220px]">Create a linked chat: give it a name, pick the model, and write the instructions it should follow. Then send the text box to it, and the reply comes back here.</span>
          <Button variant="primary" icon={<Plus size={14} />} onClick={() => setDialog("new")}>Create a linked chat</Button>
        </div>
      ) : (
        <>
          {(streaming != null || last) ? (
            <Reply message={last} streaming={streaming} onCopy={() => void doCopy()} />
          ) : (
            <p className="text-xs text-muted px-1">Put text in the box above (type it, paste it, or capture it with the reading region), then press Send to chat or Ctrl+Enter. The reply appears here.</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 min-h-[28px]">
            {last && streaming == null && (
              <>
                <Button size="sm" variant="soft" icon={copied ? <Check size={13} /> : <Copy size={13} />} onClick={() => void doCopy()}>{copied ? "Copied" : "Copy"}</Button>
                <Button size="sm" variant="ghost" icon={<ClipboardPaste size={13} />} onClick={() => void putInBox()}>Put in text box</Button>
                <Button size="sm" variant="ghost" icon={<Keyboard size={13} />} onClick={typeIt} disabled={typing || !native} title={native ? "Type the reply into another app, with the rhythm set on the right. The text box is left as it is." : "Typing runs in the desktop app"}>Type it</Button>
              </>
            )}
            <span role="status" className={cx("text-[11px] tabular min-w-0 truncate", s.error ? "text-danger" : "text-muted")}>
              {s.error ?? s.note ?? (streaming != null ? `${chat.model} is writing…` : last ? `${last.model ?? chat.model} · ${time(last.at)}${last.partial ? " · stopped before the end" : ""}` : "")}
            </span>
            {history.length > 0 && (
              <Button size="sm" variant="ghost" className="ml-auto" icon={<History size={13} />} onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}>
                History ({Math.ceil(history.length / 2)})
              </Button>
            )}
          </div>
          {showHistory && history.length > 0 && (
            <div className="rounded-xl border border-line max-h-[320px] overflow-y-auto scroll-y divide-y divide-[var(--border)]">
              {[...history].reverse().map((m) => (
                <div key={m.id} className={cx("px-3 py-2 text-[12.5px] flex gap-2", m.role === "user" ? "text-fg-2" : "text-fg")}>
                  <span className={cx("shrink-0 w-12 text-[10px] uppercase tracking-wider font-semibold pt-0.5", m.role === "user" ? "text-muted" : "text-accent")}>{m.role === "user" ? (m.source === "capture" ? "Capture" : "You") : "Reply"}</span>
                  <span className={cx("min-w-0 flex-1 whitespace-pre-wrap break-words", m.role === "user" && "line-clamp-3")}>{m.text}{m.failed && <span className="text-danger"> · not sent</span>}{m.partial && <span className="text-warning"> · stopped</span>}</span>
                  <span className="shrink-0 text-[10px] text-muted tabular pt-0.5">{time(m.at)}</span>
                  {m.role === "assistant" && <button type="button" onClick={() => void copy(m.text)} className="shrink-0 h-6 w-6 rounded-md flex items-center justify-center text-muted hover:text-accent hover:bg-hover" aria-label="Copy this reply"><Copy size={12} /></button>}
                </div>
              ))}
              <div className="px-3 py-2 flex justify-end">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 size={12} />}
                  className="hover:!text-danger"
                  onClick={async () => {
                    if (await confirm({ title: "Clear this chat's history?", body: "The messages in NEXUS are deleted and the next message starts the conversation afresh.", confirmLabel: "Clear", danger: true })) await linkChat().clearHistory(chat.id);
                  }}
                >
                  Clear history
                </Button>
              </div>
            </div>
          )}
        </>
      )}
      <ChatDialog open={!!dialog} chat={dialog === "edit" ? chat : null} onClose={() => setDialog(null)} />
      <KeyDialog open={keyOpen} onClose={() => setKeyOpen(false)} />
    </section>
  );
}
