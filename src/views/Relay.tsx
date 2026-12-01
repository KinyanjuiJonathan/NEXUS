import { useEffect, type ReactNode } from "react";
import { ArrowRight, Check, ClipboardCheck, Crosshair, MessageSquareText, RotateCcw, ScanText, Send, Settings2 } from "lucide-react";
import { useNexus } from "@/store";
import { native } from "@/lib/platform";
import { useRelay } from "@/lib/relay/store";
import { blocker, type RelayStep } from "@/lib/relay/logic";
import { Button, Card, CardHeader, Field, Kbd, Toggle, cx } from "@/components/ui";

const accel = (s: string) => s.replace("CommandOrControl", "Ctrl");

/**
 * Relay: a chat message to an answering app and the answer back, one key per step.
 *   1  the message is read from the chat area (by itself when watching, or on the key)
 *   2  the key pastes it into the answering text box; sending there stays with the user
 *   3  the user copies the answer; the key pastes it into the chat's text box
 * Every click and paste on another app happens only on the key or the button.
 */
export default function RelayPanel() {
  const shortcut = useNexus((s) => s.settings.shortcuts.toggleTyper);
  const r = useRelay();
  const c = r.config;

  // While this panel is on screen the start/stop key runs the relay's next step.
  useEffect(() => {
    useRelay.getState().setActive(true);
    return () => useRelay.getState().setActive(false);
  }, []);

  // Watching: read the chat area every few seconds while waiting for a message. It only fills the message in.
  useEffect(() => {
    if (!native || !c.watch || !c.region || r.step !== "capture") return;
    const iv = setInterval(() => void useRelay.getState().capture(true), 2500);
    return () => clearInterval(iv);
  }, [c.watch, c.region, r.step]);

  // Waiting for the answer: notice when something new is copied.
  useEffect(() => {
    if (!native || r.step !== "answer") return;
    const iv = setInterval(() => void useRelay.getState().peek(), 500);
    return () => clearInterval(iv);
  }, [r.step]);

  const keyHint = shortcut ? <Kbd>{accel(shortcut)}</Kbd> : null;
  const missing = blocker(r.step, c);
  const next: Record<RelayStep, { label: string; icon: ReactNode; wait: string }> = {
    capture: { label: "Read the chat now", icon: <ScanText size={16} />, wait: c.watch && c.region ? "Watching the chat for a new message…" : "Waiting. Press the key when a message has arrived." },
    send: { label: "Paste into the answering box", icon: <Send size={16} />, wait: "Message ready. Nothing is sent until you press the key." },
    answer: { label: "Paste the answer into the chat", icon: <ClipboardCheck size={16} />, wait: r.answer ? "Answer copied. Press the key to put it in the chat." : "Send it there, then copy the answer (its Copy button or Ctrl+C)." },
  };
  const steps: { id: RelayStep; title: string }[] = [
    { id: "capture", title: "Message arrives" },
    { id: "send", title: "Ask" },
    { id: "answer", title: "Answer back" },
  ];
  const at = steps.findIndex((s) => s.id === r.step);
  const ready = !!(c.region && c.ask && c.reply);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)] items-start">
      <Card glow={r.step !== "capture"} className="flex flex-col">
        <CardHeader title="Relay" icon={<MessageSquareText size={16} />} right={<span className="text-xs text-muted tabular">{r.rounds > 0 ? `${r.rounds} answered this session` : "One key per step"}</span>} />
        <div className="px-5 pb-5 flex flex-col gap-4">
          <ol className="flex items-center gap-2" aria-label="Steps">
            {steps.map((s, i) => (
              <li key={s.id} className="flex items-center gap-2 min-w-0">
                <span className={cx("h-7 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border transition-colors", i === at ? "border-accent text-accent bg-[color-mix(in_oklab,var(--accent)_12%,transparent)]" : i < at ? "border-line text-success" : "border-line text-muted")} aria-current={i === at ? "step" : undefined}>
                  {i < at ? <Check size={12} /> : <span className="tabular">{i + 1}</span>}
                  <span className="truncate">{s.title}</span>
                </span>
                {i < steps.length - 1 && <ArrowRight size={13} className="text-muted shrink-0" />}
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="lg" icon={next[r.step].icon} disabled={r.busy || !!r.placing || !native} onClick={() => void r.advance()} title={native ? undefined : "The relay runs in the NEXUS desktop app for Windows."}>
              {next[r.step].label}
            </Button>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-fg text-sm" role="status" aria-live="polite">{r.busy ? "Working…" : next[r.step].wait}</p>
              <p className="text-xs text-muted">{keyHint ? <>Press {keyHint} from any app, or use the button.</> : "Use the button. A key can be set in Settings → Shortcuts."} {r.note}</p>
            </div>
            <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} disabled={r.busy || (r.step === "capture" && !r.message)} onClick={r.restart} title="Drop this message and wait for the next one">Start over</Button>
          </div>
          {(r.error || missing) && <p className={cx("text-xs", r.error ? "text-danger" : "text-warning")} role="alert">{r.error || missing}</p>}

          <Field label="Message" hint={c.prefix.trim() ? "Your instruction is added in front of it when it is pasted." : undefined}>
            <textarea
              value={r.message}
              onChange={(e) => r.setMessage(e.target.value)}
              rows={7}
              spellCheck={false}
              aria-label="Message to send"
              placeholder={c.region ? "The message read from the chat appears here. You can also type or paste one." : "Mark the chat's message area on the right to begin, or type a message here."}
              className="typer-pad rounded-xl bg-hover border border-line focus:border-accent focus:ring-2 focus:ring-[var(--glow)] transition resize-y text-[13px] w-full"
            />
          </Field>
          {r.answer && (
            <Field label={r.step === "answer" ? "Answer copied" : "Last answer"}>
              <div className="rounded-xl border border-line bg-hover px-3 py-2 text-[13px] text-fg-2 whitespace-pre-wrap max-h-40 overflow-auto">{r.answer}</div>
            </Field>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Set-up" icon={<Settings2 size={16} />} right={ready ? <span className="text-xs text-success inline-flex items-center gap-1"><Check size={12} /> Ready</span> : <span className="text-xs text-muted">Three places to save</span>} />
        <div className="px-5 pb-4 flex flex-col gap-3">
          <Spot n={1} title="Chat messages" done={!!c.region} detail={c.region ? `${c.region.w} × ${c.region.h} px area` : "The part of the chat window where messages appear."}>
            <Button size="sm" variant={c.region ? "ghost" : "soft"} icon={<ScanText size={14} />} disabled={!native || r.busy} onClick={() => void r.markRegion()}>{c.region ? "Change" : "Mark area"}</Button>
          </Spot>
          <Spot n={2} title="Answering text box" done={!!c.ask} detail={r.placing?.which === "ask" ? `Hold the mouse over the text box… ${r.placing.left}` : c.ask ? `Saved at ${c.ask.x}, ${c.ask.y}` : "For example the ChatGPT message box."}>
            <Button size="sm" variant={c.ask ? "ghost" : "soft"} icon={<Crosshair size={14} />} disabled={!native || !!r.placing} onClick={() => void r.savePlace("ask")}>{c.ask ? "Change" : "Save place"}</Button>
          </Spot>
          <Spot n={3} title="Chat text box" done={!!c.reply} detail={r.placing?.which === "reply" ? `Hold the mouse over the text box… ${r.placing.left}` : c.reply ? `Saved at ${c.reply.x}, ${c.reply.y}` : "Where you type a WhatsApp message."}>
            <Button size="sm" variant={c.reply ? "ghost" : "soft"} icon={<Crosshair size={14} />} disabled={!native || !!r.placing} onClick={() => void r.savePlace("reply")}>{c.reply ? "Change" : "Save place"}</Button>
          </Spot>
          <p className="text-[11px] text-muted">To save a place, press the button and move the mouse over the text box within 3 seconds. Keep both windows where they are afterwards; if one moves, save its place again.</p>

          <Field label="Instruction (optional)" hint="Put in front of every message, for example: Reply to this customer briefly and politely.">
            <textarea value={c.prefix} onChange={(e) => r.set({ prefix: e.target.value })} rows={3} aria-label="Instruction added before each message" className="rounded-xl bg-hover border border-line px-3 py-2 text-[13px] text-fg outline-none focus:border-accent resize-y w-full" />
          </Field>
          <div className="flex flex-col">
            <Toggle checked={c.watch} onChange={(v) => r.set({ watch: v })} label="Watch the chat for new messages" description="Reads the chat area every few seconds while waiting, so the message is ready when you press the key. Nothing is sent by itself." />
            <Toggle checked={c.enterAsk} onChange={(v) => r.set({ enterAsk: v })} label="Press Enter after pasting the message" description="Off: you press Send in the answering app yourself." />
            <Toggle checked={c.enterReply} onChange={(v) => r.set({ enterReply: v })} label="Press Enter after pasting the answer" description="Off: the answer waits in the chat's text box for you to read and send." />
          </div>
        </div>
      </Card>
    </div>
  );
}

function Spot({ n, title, detail, done, children }: { n: number; title: string; detail: string; done: boolean; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
      <span className={cx("h-6 w-6 shrink-0 rounded-full text-[11px] font-semibold inline-flex items-center justify-center", done ? "text-success bg-[color-mix(in_oklab,var(--success)_14%,transparent)]" : "text-muted bg-hover")}>{done ? <Check size={12} /> : n}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-fg">{title}</div>
        <div className="text-[11px] text-muted truncate tabular">{detail}</div>
      </div>
      {children}
    </div>
  );
}
