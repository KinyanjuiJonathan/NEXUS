/**
 * Relay: carrying a message from one app to another and the answer back,
 * one key press per step. The pure parts are here: what counts as a new
 * message in a chat that scrolls, what is sent, and which step comes next.
 */

export type RelayStep = "capture" | "send" | "answer";

export const STEP_ORDER: RelayStep[] = ["capture", "send", "answer"];

const key = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();

/** A line that is only a clock time or a day label, as chat apps print under and between messages. */
const NOISE = /^(?:\d{1,2}[:.]\d{2}(?:\s?[ap]\.?m\.?)?(?:\s*[✓✔]+)?|today|yesterday|typing…?|online)$/i;
/** A clock time (and ticks) at the end of a message line. */
const TAIL_TIME = /\s+\d{1,2}[:.]\d{2}(?:\s?[ap]\.?m\.?)?(?:\s*[✓✔/]+)?$/i;

/** The lines of a reading without the times and day labels a chat prints around its messages. */
export function tidy(lines: string[]): string[] {
  return lines.map((l) => l.replace(TAIL_TIME, "").trim()).filter((l) => l && !NOISE.test(l));
}

/**
 * The lines of `now` that were not on screen at the last reading. A chat scrolls: what was at the bottom
 * before is higher up now, so the new lines are the ones after the last place the old reading ends.
 * With nothing in common (a different chat, a full screen of new messages) everything is new.
 */
export function newLines(before: string[], now: string[]): string[] {
  if (!before.length) return now;
  const b = before.map(key);
  const n = now.map(key);
  // the longest run that ends `before` and appears in `now`, found from the bottom of `now`
  let best = { len: 0, end: -1 };
  for (let end = n.length - 1; end >= 0; end--) {
    let len = 0;
    while (len < b.length && end - len >= 0 && n[end - len] === b[b.length - 1 - len]) len++;
    if (len > best.len) best = { len, end };
  }
  if (best.len === 0) {
    // the old bottom line is gone (scrolled off or re-read differently): keep only lines never seen before
    const seen = new Set(b);
    const fresh = now.filter((_, i) => !seen.has(n[i]));
    return fresh.length ? fresh : [];
  }
  return now.slice(best.end + 1);
}

/** Lines that are just the reply that was sent, showing up in the chat it was sent to. */
export function withoutEcho(lines: string[], sent: string): string[] {
  const s = key(sent);
  if (!s) return lines;
  return lines.filter((l) => {
    const k = key(l);
    return !(k.length >= 4 && s.includes(k));
  });
}

/** What is pasted into the answering app: the standing instruction, then the message. */
export function buildPrompt(prefix: string, message: string): string {
  const p = prefix.trim();
  const m = message.trim();
  return p ? `${p}\n\n${m}` : m;
}

/** Whether what is on the clipboard is an answer that was copied, and not the question that was pasted or nothing. */
export function isAnswer(clipboard: string, sent: string): boolean {
  const c = clipboard.trim();
  return c.length > 0 && key(c) !== key(sent);
}

export interface Place {
  x: number;
  y: number;
}

export interface RelayConfig {
  /** The part of the screen where the chat shows its messages. */
  region: { x: number; y: number; w: number; h: number } | null;
  /** The text box that answers (for example ChatGPT). */
  ask: Place | null;
  /** The chat's own text box, where the answer goes. */
  reply: Place | null;
  /** Standing instruction put before every message. */
  prefix: string;
  /** Read the chat by itself and have a new message ready. It is still only sent on the key. */
  watch: boolean;
  enterAsk: boolean;
  enterReply: boolean;
}

export const DEFAULT_RELAY: RelayConfig = { region: null, ask: null, reply: null, prefix: "", watch: true, enterAsk: false, enterReply: false };

const place = (v: unknown): Place | null => {
  const p = v as Place | null;
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: Math.round(p.x), y: Math.round(p.y) } : null;
};

/** Saved settings, whatever state they are in, as a usable configuration. */
export function readConfig(raw: unknown): RelayConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<RelayConfig>;
  const g = r.region;
  const region = g && [g.x, g.y, g.w, g.h].every(Number.isFinite) && g.w > 4 && g.h > 4 ? { x: g.x, y: g.y, w: g.w, h: g.h } : null;
  return {
    region,
    ask: place(r.ask),
    reply: place(r.reply),
    prefix: typeof r.prefix === "string" ? r.prefix.slice(0, 4000) : "",
    watch: typeof r.watch === "boolean" ? r.watch : DEFAULT_RELAY.watch,
    enterAsk: r.enterAsk === true,
    enterReply: r.enterReply === true,
  };
}

/** What is still missing before a step can run, in words for the user; null when it can. */
export function blocker(step: RelayStep, c: RelayConfig): string | null {
  if (step === "capture") return c.region ? null : "Mark the chat's message area first.";
  if (step === "send") return c.ask ? null : "Save the place of the answering text box first.";
  return c.reply ? null : "Save the place of the chat's text box first.";
}
