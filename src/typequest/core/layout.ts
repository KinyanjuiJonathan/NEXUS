/**
 * The keyboard as a touch typist uses it: the US QWERTY layout, with the
 * finger that belongs to each key.
 *
 * Standard assignment: both index fingers rest on F and J and each covers two
 * columns; the other fingers cover one column each; the little fingers also
 * take the keys at the edges; either thumb presses the space bar. A capital
 * or shifted symbol is typed with the Shift key of the *other* hand.
 */

export type Finger = "lp" | "lr" | "lm" | "li" | "th" | "ri" | "rm" | "rr" | "rp";
export type Hand = "left" | "right" | "both";

export const FINGERS: Finger[] = ["lp", "lr", "lm", "li", "th", "ri", "rm", "rr", "rp"];

export const FINGER_NAME: Record<Finger, string> = {
  lp: "Left little finger",
  lr: "Left ring finger",
  lm: "Left middle finger",
  li: "Left index finger",
  th: "Thumb",
  ri: "Right index finger",
  rm: "Right middle finger",
  rr: "Right ring finger",
  rp: "Right little finger",
};

export const FINGER_SHORT: Record<Finger, string> = { lp: "L little", lr: "L ring", lm: "L middle", li: "L index", th: "Thumb", ri: "R index", rm: "R middle", rr: "R ring", rp: "R little" };

/** One colour per finger, the same on both hands, bright enough for a dark keyboard. */
export const FINGER_COLOR: Record<Finger, string> = {
  lp: "#f472b6",
  lr: "#fb923c",
  lm: "#facc15",
  li: "#4ade80",
  th: "#94a3b8",
  ri: "#22d3ee",
  rm: "#818cf8",
  rr: "#c084fc",
  rp: "#f87171",
};

export const handOf = (f: Finger): Hand => (f === "th" ? "both" : f[0] === "l" ? "left" : "right");

export interface KeyDef {
  /** KeyboardEvent.code. */
  code: string;
  /** What the key types on its own, and with Shift. Empty for keys that type nothing. */
  base: string;
  shift: string;
  /** The legend when it is not the character itself. */
  label?: string;
  finger: Finger;
  /** 0 = number row … 4 = space bar row. */
  row: number;
  /** Width in key units (an ordinary key is 1). */
  w: number;
}

const k = (code: string, base: string, shift: string, finger: Finger, row: number, w = 1, label?: string): KeyDef => ({ code, base, shift, finger, row, w, label });

/** Every key that is drawn, row by row, left to right. */
export const KEY_ROWS: KeyDef[][] = [
  [
    k("Backquote", "`", "~", "lp", 0), k("Digit1", "1", "!", "lp", 0), k("Digit2", "2", "@", "lr", 0), k("Digit3", "3", "#", "lm", 0), k("Digit4", "4", "$", "li", 0),
    k("Digit5", "5", "%", "li", 0), k("Digit6", "6", "^", "ri", 0), k("Digit7", "7", "&", "ri", 0), k("Digit8", "8", "*", "rm", 0), k("Digit9", "9", "(", "rr", 0),
    k("Digit0", "0", ")", "rp", 0), k("Minus", "-", "_", "rp", 0), k("Equal", "=", "+", "rp", 0), k("Backspace", "", "", "rp", 0, 2, "Backspace"),
  ],
  [
    k("Tab", "", "", "lp", 1, 1.5, "Tab"), k("KeyQ", "q", "Q", "lp", 1), k("KeyW", "w", "W", "lr", 1), k("KeyE", "e", "E", "lm", 1), k("KeyR", "r", "R", "li", 1),
    k("KeyT", "t", "T", "li", 1), k("KeyY", "y", "Y", "ri", 1), k("KeyU", "u", "U", "ri", 1), k("KeyI", "i", "I", "rm", 1), k("KeyO", "o", "O", "rr", 1),
    k("KeyP", "p", "P", "rp", 1), k("BracketLeft", "[", "{", "rp", 1), k("BracketRight", "]", "}", "rp", 1), k("Backslash", "\\", "|", "rp", 1, 1.5),
  ],
  [
    k("CapsLock", "", "", "lp", 2, 1.75, "Caps"), k("KeyA", "a", "A", "lp", 2), k("KeyS", "s", "S", "lr", 2), k("KeyD", "d", "D", "lm", 2), k("KeyF", "f", "F", "li", 2),
    k("KeyG", "g", "G", "li", 2), k("KeyH", "h", "H", "ri", 2), k("KeyJ", "j", "J", "ri", 2), k("KeyK", "k", "K", "rm", 2), k("KeyL", "l", "L", "rr", 2),
    k("Semicolon", ";", ":", "rp", 2), k("Quote", "'", '"', "rp", 2), k("Enter", "", "", "rp", 2, 2.25, "Enter"),
  ],
  [
    k("ShiftLeft", "", "", "lp", 3, 2.25, "Shift"), k("KeyZ", "z", "Z", "lp", 3), k("KeyX", "x", "X", "lr", 3), k("KeyC", "c", "C", "lm", 3), k("KeyV", "v", "V", "li", 3),
    k("KeyB", "b", "B", "li", 3), k("KeyN", "n", "N", "ri", 3), k("KeyM", "m", "M", "ri", 3), k("Comma", ",", "<", "rm", 3), k("Period", ".", ">", "rr", 3),
    k("Slash", "/", "?", "rp", 3), k("ShiftRight", "", "", "rp", 3, 2.75, "Shift"),
  ],
  [k("Space", " ", " ", "th", 4, 6.25, "Space")],
];

export const KEYS: KeyDef[] = KEY_ROWS.flat();

export interface CharInfo {
  key: KeyDef;
  /** The character needs Shift. */
  shift: boolean;
  finger: Finger;
  /** The Shift key to hold: the one on the other hand. */
  shiftCode: "ShiftLeft" | "ShiftRight" | null;
}

const CHARS = new Map<string, CharInfo>();
for (const key of KEYS) {
  if (!key.base) continue;
  CHARS.set(key.base, { key, shift: false, finger: key.finger, shiftCode: null });
  if (key.shift && key.shift !== key.base) {
    CHARS.set(key.shift, { key, shift: true, finger: key.finger, shiftCode: handOf(key.finger) === "left" ? "ShiftRight" : "ShiftLeft" });
  }
}
const ENTER = KEYS.find((x) => x.code === "Enter")!;
const TAB = KEYS.find((x) => x.code === "Tab")!;
CHARS.set("\n", { key: ENTER, shift: false, finger: ENTER.finger, shiftCode: null });
CHARS.set("\t", { key: TAB, shift: false, finger: TAB.finger, shiftCode: null });

/** How a character is typed, or null when it is not on the keyboard. */
export function charInfo(ch: string): CharInfo | null {
  return CHARS.get(ch) ?? null;
}

export function fingerFor(ch: string): Finger | null {
  return CHARS.get(ch)?.finger ?? null;
}

/**
 * The name a character is tracked under: capitals count towards their letter
 * (holding Shift is tracked on its own), every other character is itself.
 */
export function statKey(ch: string): string {
  return ch >= "A" && ch <= "Z" ? ch.toLowerCase() : ch;
}

export const LETTERS = "abcdefghijklmnopqrstuvwxyz";
export const DIGITS = "0123456789";
/** Marks that belong to ordinary writing. */
export const PUNCTUATION = ".,;:'\"?!-()";
/** Everything else on the keyboard: what programmers type. */
export const SYMBOLS = "`~@#$%^&*_=+[]{}\\|<>/";

export type CharClass = "letter" | "capital" | "digit" | "punct" | "symbol" | "space" | "enter" | "other";

export function classOf(ch: string): CharClass {
  if (ch >= "a" && ch <= "z") return "letter";
  if (ch >= "A" && ch <= "Z") return "capital";
  if (ch >= "0" && ch <= "9") return "digit";
  if (ch === " ") return "space";
  if (ch === "\n") return "enter";
  if (PUNCTUATION.includes(ch)) return "punct";
  if (SYMBOLS.includes(ch)) return "symbol";
  return "other";
}

export const HOME_ROW = "asdfghjkl;";
export const TOP_ROW = "qwertyuiop";
export const BOTTOM_ROW = "zxcvbnm,./";

/** The characters each finger types without Shift. */
export const FINGER_KEYS: Record<Finger, string> = FINGERS.reduce(
  (acc, f) => {
    acc[f] = KEYS.filter((x) => x.finger === f && x.base && x.base !== " ").map((x) => x.base).join("");
    return acc;
  },
  {} as Record<Finger, string>,
);
