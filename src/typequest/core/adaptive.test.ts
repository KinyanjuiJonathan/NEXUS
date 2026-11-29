import { describe, expect, it } from "vitest";
import { TextEngine } from "./engine";
import { buildText, buildWords, describeFocus, findFocus, numberDrill, pickSentences, pseudoWord, shareOf, symbolDrill, type WordBank } from "./adaptive";
import { emptyKeyStats, fingerReport, hardPairs, heatmap, keyMastery, keyWeakness, keyboardMastery, letterMastery, masteryLevel, mergeRound, normalizeKeyStats, punctuationMastery, topConfusions, weakKeys } from "./keystats";
import { LETTERS } from "./layout";
import { seeded } from "./rng";
import type { KeyStats } from "../types";

const COMMON = "the of and to a in is you that it he was for on are as with his they at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part".split(" ");
const EXTENDED = "baby bubble yellow puppy happy copy quick quiet queen equal bright yearly probably pebble payday hobby public supply empty by buy pay boy yes yet play body busy type happen keyboard maybe beyond sympathy bypass yoga python zebra jazz fizz puzzle quiz jump joke major enjoy extra exact relax vivid waves kayak".split(" ");
const NEUTRAL = "house garden window street river mountain forest ocean island desert market school office kitchen dinner coffee orange lemon melon carrot onion tomato rice sugar salt winter summer autumn morning evening night sunrise sunset cloud storm thunder rain snow wind stone metal silver gold iron steel glass wood cotton silk leather engine motor wheel road train station ticket hotel room door floor wall ceiling corner circle square line number letter sentence message signal screen monitor mouse cursor folder file document image video audio music guitar violin drum dance singer writer reader teacher student doctor nurse farmer driver sailor soldier hunter runner swimmer winner loser friend sister mother father daughter cousin uncle hundred thousand million second minute hour week month season century future".split(" ");
const BANK: WordBank = {
  common: COMMON,
  extended: [...EXTENDED, ...NEUTRAL],
  long: ["responsibility", "architecture", "environment", "communication"],
  tricky: ["committee", "accommodate", "occurrence", "necessary"],
  sentences: [
    "The quiet river runs past the old mill.",
    "Where did you put the keys, Amina?",
    "Bring bread, butter and jam; we have tea.",
    "She said, \"Type it twice, then check.\"",
    "What a view from the top of Mount Kenya!",
    "It's nine o'clock: time to begin.",
    "We paid 45 shillings for 3 mangoes (a fair price).",
    "Plan the work and then work the plan.",
  ],
};

/** Type `text` with the given keys always fumbled once and slow, everything else clean and quick. */
function play(stats: KeyStats, text: string, weak: string, day = "2026-11-28"): KeyStats {
  const e = new TextEngine(text);
  let t = 0;
  for (const ch of text) {
    if (weak.includes(ch.toLowerCase())) {
      t += 520;
      e.press("#", t);
      t += 300;
    } else t += 190;
    e.press(ch, t);
  }
  return mergeRound(stats, e.collector.finish(t), day);
}

const PANGRAMS = ["the quick brown fox jumps over the lazy dog", "pack my box with five dozen liquor jugs", "how vexingly quick daft zebras jump", "sphinx of black quartz judge my vow"];

function trained(weak: string, rounds = 12): KeyStats {
  let s = emptyKeyStats();
  for (let i = 0; i < rounds; i++) s = play(s, PANGRAMS[i % PANGRAMS.length], weak);
  return s;
}

describe("key statistics", () => {
  it("start empty and survive whatever was stored", () => {
    expect(normalizeKeyStats(null)).toEqual(emptyKeyStats());
    expect(normalizeKeyStats({ keys: { a: { h: "x", m: -3 }, toolong: { h: 1 } }, pairs: { th: { n: 2 } }, confusions: { "a>s": 3, bad: 1 } })).toMatchObject({
      keys: { a: { h: 0, m: 0, ea: 0.9 } },
      pairs: { th: { n: 2, m: 0, es: 0 } },
      confusions: { "a>s": 3 },
    });
    expect(keyMastery(undefined)).toBe(0);
    expect(masteryLevel(undefined)).toBe("new");
  });

  it("find the keys that are typed wrong and slowly, and no others", () => {
    const s = trained("byp", 40);
    expect(weakKeys(s, LETTERS, 3).sort()).toEqual(["b", "p", "y"]);
    for (const k of "byp") expect(keyMastery(s.keys[k])).toBeLessThan(15);
    for (const k of "etaoin") expect(keyMastery(s.keys[k])).toBeGreaterThan(40);
    expect(keyWeakness(s.keys.b)).toBeGreaterThan(keyWeakness(s.keys.e) + 0.3);
    expect(masteryLevel(s.keys.b)).toBe("weak");
    expect(s.keys.b.d).toBe("2026-11-28");
  });

  it("put accuracy before speed", () => {
    // slow but always right beats fast but often wrong
    const careful = { h: 200, m: 0, ea: 0.995, es: 650, n: 200, d: "" };
    const hasty = { h: 150, m: 50, ea: 0.8, es: 110, n: 200, d: "" };
    expect(keyMastery(careful)).toBeGreaterThanOrEqual(70);
    expect(keyMastery(hasty)).toBe(0);
    expect(keyMastery({ ...careful, es: 200 })).toBe(100);
    // a key met only a few times cannot count as mastered yet
    expect(keyMastery({ h: 8, m: 0, ea: 0.99, es: 200, n: 8, d: "" })).toBeLessThan(25);
  });

  it("let recent rounds outweigh old ones", () => {
    let s = trained("q", 10);
    const before = s.keys.q.ea;
    for (let i = 0; i < 30; i++) s = play(s, "quick quiet quote queen quilt", "");
    expect(s.keys.q.ea).toBeGreaterThan(0.97);
    expect(before).toBeLessThan(0.6);
    expect(s.keys.q.h + s.keys.q.m).toBeGreaterThan(150); // the history itself is kept
  });

  it("report fingers, letter pairs and confusions", () => {
    let s = trained("b");
    const fingers = fingerReport(s);
    expect(fingers.map((f) => f.finger)).toEqual(["lp", "lr", "lm", "li", "ri", "rm", "rr", "rp"]);
    const leftIndex = fingers.find((f) => f.finger === "li")!;
    expect(leftIndex.weakest).toBe("b");
    expect(leftIndex.accuracy).toBeLessThan(fingers.find((f) => f.finger === "rm")!.accuracy);
    expect(topConfusions(s, 3)[0]).toMatchObject({ expected: "b", typed: "#" });
    // a pair that keeps going wrong
    for (let i = 0; i < 8; i++) {
      const e = new TextEngine("ny ny ny ny");
      let t = 0;
      for (const ch of "ny ny ny ny") {
        if (ch === "y") e.press("u", (t += 200));
        e.press(ch, (t += 200));
      }
      s = mergeRound(s, e.collector.finish(t), "2026-11-29");
    }
    expect(hardPairs(s, 3)[0].pair).toBe("ny");
    expect(topConfusions(s, 1)[0]).toMatchObject({ expected: "y", typed: "u" });
    expect(heatmap(s).KeyB.accuracy).toBeLessThan(60);
    expect(heatmap(s).KeyE.accuracy).toBe(100);
  });

  it("sum up into mastery of the letters, the keyboard and punctuation", () => {
    let s = emptyKeyStats();
    expect(letterMastery(s)).toBe(0);
    for (let i = 0; i < 40; i++) s = play(s, PANGRAMS[i % 4], "");
    expect(letterMastery(s)).toBeGreaterThan(60);
    expect(keyboardMastery(s)).toBeLessThan(letterMastery(s)); // no digits or symbols practised yet
    expect(punctuationMastery(s)).toBe(0);
    for (let i = 0; i < 20; i++) s = play(s, "Yes, No. Why? Go! \"So,\" I said: \"It's On.\"", "");
    expect(punctuationMastery(s)).toBeGreaterThan(50);
  });
});

describe("personalised drills", () => {
  it("have no focus until enough has been typed", () => {
    expect(findFocus(emptyKeyStats())).toEqual({ keys: [], pairs: [], marks: [], capitals: false, digits: false });
    expect(describeFocus(emptyKeyStats(), findFocus(emptyKeyStats()))).toMatch(/Play a few rounds/);
  });

  it("bring the weak keys up much more often, without becoming repetitive", () => {
    const stats = trained("byp");
    const focus = findFocus(stats);
    expect(focus.keys.slice(0, 3).sort()).toEqual(["b", "p", "y"]);
    expect(describeFocus(stats, focus)).toMatch(/Work on the keys/);
    const plain = buildWords({ rng: seeded(7), bank: BANK, count: 300, strength: 0 });
    const drill = buildWords({ rng: seeded(7), bank: BANK, count: 300, focus, strength: 0.8 });
    const weak = ["b", "y", "p"];
    expect(shareOf(drill.join(" "), weak)).toBeGreaterThan(shareOf(plain.join(" "), weak) * 2);
    // still mostly ordinary text: the weak keys are under a third of the letters
    expect(shareOf(drill.join(" "), weak)).toBeLessThan(0.34);
    // no word comes back within twelve words
    for (let i = 0; i < drill.length; i++) expect(drill.slice(Math.max(0, i - 12), i)).not.toContain(drill[i]);
    // plenty of different words
    expect(new Set(drill).size).toBeGreaterThan(60);
    // never more than three demanding words in a row
    const heavy = drill.map((w) => weak.reduce((n, k) => n + (w.split(k).length - 1), 0) >= 2);
    for (let i = 3; i < heavy.length; i++) expect(heavy[i] && heavy[i - 1] && heavy[i - 2] && heavy[i - 3]).toBe(false);
  });

  it("are the same for the same seed and differ for another", () => {
    const a = buildWords({ rng: seeded("day-1"), bank: BANK, count: 30 });
    expect(buildWords({ rng: seeded("day-1"), bank: BANK, count: 30 })).toEqual(a);
    expect(buildWords({ rng: seeded("day-2"), bank: BANK, count: 30 })).not.toEqual(a);
  });

  it("keep to the keys a lesson has introduced", () => {
    const words = buildWords({ rng: seeded(3), bank: BANK, count: 60, allowed: "asdfjkl", teach: "jk" });
    expect(words).toHaveLength(60);
    for (const w of words) expect(w).toMatch(/^[asdfjkl]+$/);
    expect(shareOf(words.join(""), ["j", "k"])).toBeGreaterThan(0.2);
    // with more keys known, real words take over
    const real = buildWords({ rng: seeded(3), bank: BANK, count: 60, allowed: "asdfghjklqwertyuiop" });
    expect(real.filter((w) => BANK.common.includes(w) || BANK.extended.includes(w)).length).toBeGreaterThan(50);
    expect(pseudoWord(seeded(1), "asdf", "f")).toMatch(/^[asdf]{2,4}$/);
  });

  it("add capitals, punctuation and numbers when asked", () => {
    const text = buildText({ rng: seeded(5), bank: BANK, count: 80, capitals: 0.2, punctuation: 0.25, numbers: 0.1, marks: ",.?!;:" });
    expect(text).toMatch(/^[A-Z0-9$(]/);
    expect(text).toMatch(/[.?!]$/);
    expect(text).toMatch(/[,;:]/);
    expect(text).toMatch(/\d/);
    expect(text).not.toMatch(/ {2}/);
    // a sentence end is followed by a capital or a number
    for (const m of text.matchAll(/[.?!] (\S)/g)) expect(m[1]).toMatch(/[A-Z0-9$(]/);
    const plain = buildText({ rng: seeded(5), bank: BANK, count: 40 });
    expect(plain).toMatch(/^[a-z ]+$/);
  });

  it("pick sentences for the marks asked for", () => {
    const q = pickSentences({ rng: seeded(2), bank: { ...BANK, sentences: [...BANK.sentences, "Who is there?", "Is it late?", "Can we go now?"] }, count: 3, features: ["question"] });
    expect(q).toHaveLength(3);
    for (const s of q) expect(s).toContain("?");
    expect(new Set(q).size).toBe(3);
    expect(pickSentences({ rng: seeded(2), bank: BANK, count: 50 })).toHaveLength(BANK.sentences.length);
  });

  it("make typeable symbol and number drills", () => {
    const sym = symbolDrill(seeded(9), "{}[]()", 30);
    expect(sym).toMatch(/^[\x20-\x7e]+$/);
    expect(sym).toMatch(/\{[a-z]+\}/);
    const nums = numberDrill(seeded(9), 20);
    expect(nums).toMatch(/^[\x20-\x7e]+$/);
    expect(nums.replace(/[^0-9]/g, "").length).toBeGreaterThan(20);
  });
});
