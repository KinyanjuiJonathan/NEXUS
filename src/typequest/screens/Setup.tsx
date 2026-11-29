import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Lock, Play, Star } from "lucide-react";
import { FACTS } from "../content/knowledge";
import { SNIPPETS } from "../content/code";
import { STORIES } from "../content/stories";
import { CODE_LANGUAGES, KNOWLEDGE_CATEGORIES, type CodeLanguage, type KnowledgeCategory } from "../content/types";
import { describeFocus, findFocus } from "../core/adaptive";
import { CERTS } from "../core/plans";
import { trackLength } from "../core/race";
import { itemsOf, unlockText } from "../core/rewards";
import { CATEGORY_NAME, DRILLS, LANGUAGE_NAME, recommendedDrill, type DrillId, type TextKind } from "../core/texts";
import { GENRE_LOOK } from "../modes/AdventureRound";
import { POWER_COLOR } from "../modes/defender/scene";
import { bestSpeed, SPEED_SECONDS } from "../select";
import { game, useGame } from "../store";
import { clockLabel, dayLabel, dayOfMs } from "../time";
import { MODE_NAME, type ModeId, type RaceLevel } from "../types";
import { Icon, MODE_BLURB, MODE_COLOR } from "../ui/icons";
import { Bar, Btn, Chip, Choice, Panel, Switch, cx } from "../ui/kit";
import { ModeArt } from "../ui/ModeArt";

/**
 * The screen before a game: what it is, the few choices it has, and Start.
 * Choices are remembered, so the second time it is one key: Enter.
 */

function Frame({ mode, how, children, start }: { mode: ModeId; how: string[]; children: ReactNode; start?: { label: string; run: () => void; disabled?: boolean } }) {
  useEffect(() => {
    if (!start || start.disabled) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== "Enter" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.tagName === "BUTTON"))) return;
      e.preventDefault();
      start.run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <div className="tq-page tq-enter">
      <Btn variant="ghost" size="sm" icon={<ArrowLeft size={14} />} className="mb-3" onClick={() => game().go({ name: "modes" })}>
        All modes
      </Btn>
      <div className="grid grid-cols-12 gap-4 items-start">
        <Panel className="col-span-12 lg:col-span-4 overflow-hidden">
          <ModeArt mode={mode} className="w-full h-[150px]" />
          <div className="p-5">
            <h1 className="tq-display text-[24px] font-bold" style={{ color: MODE_COLOR[mode] }}>{MODE_NAME[mode]}</h1>
            <p className="text-sm mt-1" style={{ color: "var(--tq-ink2)" }}>{MODE_BLURB[mode]}</p>
            <ul className="mt-4 space-y-2">
              {how.map((h) => (
                <li key={h} className="flex gap-2.5 text-[13px] tq-dim">
                  <span className="mt-[7px] h-1.5 w-1.5 rounded-full shrink-0" style={{ background: MODE_COLOR[mode] }} />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>
        <Panel className="col-span-12 lg:col-span-8 p-5">
          {children}
          {start && (
            <div className="flex items-center gap-3 mt-6 pt-5" style={{ borderTop: "1px solid var(--tq-line)" }}>
              <Btn variant="primary" size="lg" icon={<Play size={18} fill="currentColor" />} disabled={start.disabled} onClick={start.run}>
                {start.label}
              </Btn>
              <span className="text-xs tq-dim">or press <span className="tq-kbd">Enter</span></span>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-5">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <span className="tq-label" style={{ color: "var(--tq-ink2)" }}>{label}</span>
        {hint && <span className="text-[11.5px] tq-dim">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ speed challenge

function SpeedSetup() {
  const settings = useGame((s) => s.state.settings);
  const records = useGame((s) => s.state.records);
  const [seconds, setSeconds] = useState(settings.speedSeconds);
  const [text, setText] = useState<TextKind>(settings.speedText);
  const [punctuation, setPunctuation] = useState(settings.speedPunctuation);
  const [numbers, setNumbers] = useState(settings.speedNumbers);
  const start = () => {
    const g = game();
    void g.setSettings({ speedSeconds: seconds, speedText: text, speedPunctuation: punctuation, speedNumbers: numbers });
    g.play({ mode: "speed", seconds, text, punctuation, numbers });
  };
  return (
    <Frame mode="speed" how={["The clock starts with your first key and stops by itself.", "Speed is counted the standard way: five characters make a word, and only correct characters count.", "Accuracy counts every wrong key, also the ones you corrected."]} start={{ label: "Start the test", run: start }}>
      <Field label="Length">
        <Choice value={seconds} onChange={setSeconds} options={SPEED_SECONDS.map((s) => ({ value: s, label: s >= 60 ? `${s / 60} min` : `${s} s` }))} />
      </Field>
      <Field label="Text">
        <Choice value={text} onChange={setText} options={[{ value: "words", label: "Words" }, { value: "sentences", label: "Sentences" }, { value: "mixed", label: "Mixed" }]} />
      </Field>
      <div className="grid sm:grid-cols-2 gap-x-8">
        <Switch checked={punctuation || text !== "words"} disabled={text !== "words"} onChange={setPunctuation} label="Capitals and punctuation" text={text !== "words" ? "Sentences always have them." : "Adds commas, full stops and capital letters."} />
        <Switch checked={numbers} onChange={setNumbers} label="Numbers" text="Mixes in prices, dates and figures." />
      </div>
      <Field label="Your records">
        <div className="grid grid-cols-5 gap-2">
          {SPEED_SECONDS.map((s) => {
            const b = bestSpeed(records, s);
            return (
              <button key={s} type="button" className={cx("tq-card py-2.5 text-center", s === seconds && "tq-glow")} onClick={() => setSeconds(s)}>
                <span className="block tq-num text-[20px] font-bold" style={{ color: b ? "var(--tq-gold)" : "var(--tq-faint)" }}>{b ? Math.round(b.wpm) : "–"}</span>
                <span className="block text-[10.5px] tq-dim">{b ? `${b.accuracy.toFixed(0)}% · ` : ""}{s >= 60 ? `${s / 60} min` : `${s} s`}</span>
              </button>
            );
          })}
        </div>
      </Field>
    </Frame>
  );
}

// ------------------------------------------------------------------ speed highway

function RaceSetup() {
  const state = useGame((s) => s.state);
  const { settings, inventory, ghosts, profile } = state;
  const tracks = useMemo(() => itemsOf("track"), []);
  const [trackId, setTrackId] = useState(inventory.owned.includes(profile.equipped.track) ? profile.equipped.track : "track:neon-coast");
  const [level, setLevel] = useState<RaceLevel>(settings.raceLevel);
  const [rivals, setRivals] = useState(settings.raceRivals);
  const [ghost, setGhost] = useState(settings.raceGhost);
  const best = ghosts.tracks[trackId];
  const start = () => {
    const g = game();
    void g.setSettings({ raceLevel: level, raceRivals: rivals, raceGhost: ghost });
    const item = tracks.find((t) => t.id === trackId);
    if (item) void g.equip(item);
    g.play({ mode: "race", trackId, level, rivals, ghost });
  };
  return (
    <Frame mode="race" how={["Every correct key moves the car. Clean typing builds momentum up to full speed.", "Five words in a row without a mistake light the nitro for six seconds.", "A wrong key costs momentum, and the nitro count starts again.", "Your best run on a track comes back as a ghost to race against."]} start={{ label: "Start the race", run: start }}>
      <Field label="Track" hint="Tracks unlock with levels, ranks and coins">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {tracks.map((t) => {
            const owned = inventory.owned.includes(t.id);
            const d = t.data;
            return (
              <button key={t.id} type="button" disabled={!owned} className={cx("tq-card overflow-hidden text-left", t.id === trackId && "tq-glow")} style={{ ["--tone" as string]: String(d.grid) }} onClick={() => setTrackId(t.id)} title={owned ? t.text : unlockText(t)}>
                <span className="relative block h-12" style={{ background: `linear-gradient(180deg, ${d.sky1}, ${d.sky2})` }}>
                  <i className="absolute left-1/2 bottom-0 h-8 w-8 -translate-x-1/2 translate-y-1/3 rounded-full" style={{ background: String(d.sun) }} />
                  <i className="absolute inset-x-0 bottom-0 h-2" style={{ background: String(d.road) }} />
                  {!owned && <span className="absolute inset-0 flex items-center justify-center" style={{ background: "rgba(4,6,14,0.6)" }}><Lock size={16} /></span>}
                </span>
                <span className="block px-2.5 py-2">
                  <span className="block tq-display font-semibold text-[12.5px] truncate">{t.name}</span>
                  <span className="block text-[10.5px] tq-dim truncate">{owned ? `${trackLength(t.id)} characters${ghosts.tracks[t.id] ? ` · best ${clockLabel(ghosts.tracks[t.id].timeMs)}` : ""}` : unlockText(t)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Field>
      <div className="grid sm:grid-cols-2 gap-x-8">
        <Field label="Opponents">
          <Choice value={level} onChange={setLevel} options={[{ value: "easy", label: "Easy" }, { value: "normal", label: "Normal" }, { value: "hard", label: "Hard" }, { value: "adaptive", label: "Matched", title: "Rivals spread just around your own speed" }]} />
        </Field>
        <Field label="How many">
          <Choice value={rivals} onChange={setRivals} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} />
        </Field>
      </div>
      <Switch checked={ghost && !!best} disabled={!best} onChange={setGhost} label="Race your ghost" text={best ? `Your best here: ${clockLabel(best.timeMs)} at ${Math.round(best.wpm)} WPM.` : "Finish a race on this track and your best run comes back as a ghost."} />
      <p className="text-xs tq-dim mt-3">
        Cars, paint and nitro trails are in <button type="button" className="underline" style={{ color: "var(--tq-a)" }} onClick={() => game().go({ name: "rewards", tab: "shop" })}>Rewards</button>. They change how the car looks, never how fast it is.
      </p>
    </Frame>
  );
}

// ------------------------------------------------------------------ keyboard defender

function DefenderSetup() {
  const counters = useGame((s) => s.state.records.counters);
  const [minutes, setMinutes] = useState(0);
  const start = () => game().play({ mode: "defender", ...(minutes ? { minutes } : {}) });
  return (
    <Frame mode="defender" how={["The first letter you type locks on to the nearest word that starts with it.", "Finish the word to destroy it. Backspace lets go of a word.", "Whatever reaches the base costs a life. Every fifth wave is a boss.", "It follows how you are doing: clean waves turn it up, lost lives turn it down."]} start={{ label: "Defend the base", run: start }}>
      <Field label="Game">
        <Choice value={minutes} onChange={setMinutes} options={[{ value: 0, label: "Endless" }, { value: 3, label: "3 minutes" }, { value: 5, label: "5 minutes" }]} />
      </Field>
      <div className="grid grid-cols-3 gap-3 mb-5">
        {(
          [
            ["Best wave", counters["defender.bestWave"] ?? 0],
            ["Best score", (counters["defender.bestScore"] ?? 0).toLocaleString("en")],
            ["Bosses beaten", counters["defender.bosses"] ?? 0],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="tq-well px-4 py-3">
            <div className="tq-label">{label}</div>
            <div className="tq-num text-[22px] font-semibold mt-1">{value || "–"}</div>
          </div>
        ))}
      </div>
      <Field label="Power-ups" hint="Type the capsule's word to use it">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              ["shield", "Shield", "Takes the next hit"],
              ["slow", "Slow", "Six slow seconds"],
              ["bomb", "Bomb", "Clears the screen"],
              ["repair", "Repair", "One life back"],
            ] as const
          ).map(([kind, name, text]) => (
            <div key={kind} className="tq-well px-3 py-2.5">
              <div className="tq-display font-semibold text-[13px]" style={{ color: POWER_COLOR[kind] }}>{name}</div>
              <div className="text-[11.5px] tq-dim">{text}</div>
            </div>
          ))}
        </div>
      </Field>
    </Frame>
  );
}

// ------------------------------------------------------------------ adventure

function AdventureSetup() {
  const chapters = useGame((s) => s.state.inventory.chapters);
  const next = useMemo(() => {
    for (const story of STORIES) {
      const started = story.chapters.some((c) => `${story.id}/${c.id}` in chapters);
      const open = story.chapters.find((c) => !(`${story.id}/${c.id}` in chapters));
      if (started && open) return { story, chapter: open };
    }
    const story = STORIES.find((s) => s.chapters.some((c) => !(`${s.id}/${c.id}` in chapters)));
    const chapter = story?.chapters.find((c) => !(`${story.id}/${c.id}` in chapters));
    return story && chapter ? { story, chapter } : null;
  }, [chapters]);
  return (
    <Frame mode="adventure" how={["Type a passage and the story moves on.", "At a fork, type the phrase of the path you want. Its first letter picks it.", "Finishing a chapter opens the next one. A chapter can be left and carried on later."]} start={next ? { label: `${next.story.chapters.indexOf(next.chapter) === 0 ? "Begin" : "Continue"}: ${next.story.title}`, run: () => game().play({ mode: "adventure", storyId: next.story.id, chapterId: next.chapter.id }) } : undefined}>
      <div className="space-y-3">
        {STORIES.map((story) => {
          const look = GENRE_LOOK[story.genre];
          const doneCount = story.chapters.filter((c) => `${story.id}/${c.id}` in chapters).length;
          return (
            <div key={story.id} className="tq-well p-4" style={{ borderColor: `${look.tone}44` }}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Chip tone={look.tone}>{look.name}</Chip>
                    <span className="inline-flex" title={`Difficulty ${story.difficulty} of 3`}>
                      {[1, 2, 3].map((n) => (
                        <Star key={n} size={11} fill={n <= story.difficulty ? look.tone : "transparent"} style={{ color: n <= story.difficulty ? look.tone : "var(--tq-faint)" }} />
                      ))}
                    </span>
                    <span className="text-[11px] tq-dim">{doneCount} of {story.chapters.length} chapters</span>
                  </div>
                  <h3 className="tq-display text-[17px] font-semibold mt-1.5">{story.title}</h3>
                  <p className="text-[12.5px] tq-dim mt-0.5">{story.tagline}</p>
                </div>
                <div className="flex gap-1.5">
                  {story.chapters.map((c, i) => {
                    const finished = `${story.id}/${c.id}` in chapters;
                    const open = i === 0 || `${story.id}/${story.chapters[i - 1].id}` in chapters;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={!open}
                        title={open ? `Chapter ${i + 1}: ${c.title}. ${c.summary}` : "Finish the chapter before it first"}
                        className="h-10 w-10 rounded-xl inline-flex items-center justify-center tq-num font-bold text-[14px] transition-transform hover:scale-105 disabled:opacity-40 disabled:hover:scale-100"
                        style={finished ? { color: "#04121a", background: look.tone } : { color: open ? look.tone : "var(--tq-dim)", border: `1px solid ${open ? look.tone : "var(--tq-line2)"}`, background: "rgba(0,0,0,0.25)" }}
                        onClick={() => game().play({ mode: "adventure", storyId: story.id, chapterId: c.id })}
                      >
                        {finished ? <Check size={16} /> : open ? i + 1 : <Lock size={13} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Frame>
  );
}

// ------------------------------------------------------------------ programming

const DIFFICULTY = ["Starter", "Easy", "Medium", "Hard"];

function CodeSetup() {
  const settings = useGame((s) => s.state.settings);
  const typed = useGame((s) => s.state.inventory.snippets);
  const stealth = useGame((s) => s.state.records.counters["hack.stealth"] ?? 0);
  const [language, setLanguage] = useState<CodeLanguage | "mixed">(settings.codeLanguage);
  const [difficulty, setDifficulty] = useState(2);
  const [snippets, setSnippets] = useState(2);
  const [hack, setHack] = useState(true);
  const start = () => {
    const g = game();
    if (language !== "mixed") void g.setSettings({ codeLanguage: language });
    g.play({ mode: "code", language, difficulty, snippets, hack });
  };
  return (
    <Frame mode="code" how={["Real code, typed exactly: brackets, quotes, operators and all.", "Line breaks are typed with Enter. Indentation is filled in for you (change that in Settings).", "With the trace on, you are breaking into a fictional system: finish before the trace does. Mistakes speed it up.", "98% accuracy or better makes it a ghost run."]} start={{ label: hack ? "Start the hack" : "Start typing", run: start }}>
      <Field label="Language">
        <div className="grid grid-cols-3 gap-2">
          {([...CODE_LANGUAGES, "mixed"] as (CodeLanguage | "mixed")[]).map((l) => {
            const all = l === "mixed" ? SNIPPETS : SNIPPETS.filter((s) => s.language === l);
            const have = all.filter((s) => s.id in typed).length;
            return (
              <button key={l} type="button" className={cx("tq-card px-3 py-2.5 text-left", l === language && "tq-glow")} style={{ ["--tone" as string]: "#4ade80" }} onClick={() => setLanguage(l)}>
                <span className="block tq-display font-semibold text-[13px]" style={{ fontFamily: "var(--tq-mono)", color: l === language ? "#4ade80" : undefined }}>{l === "mixed" ? "Mixed" : LANGUAGE_NAME[l]}</span>
                <span className="block text-[10.5px] tq-dim mt-0.5">{have} of {all.length} typed</span>
              </button>
            );
          })}
        </div>
      </Field>
      <div className="grid sm:grid-cols-2 gap-x-8">
        <Field label="Difficulty">
          <Choice value={difficulty} onChange={setDifficulty} options={DIFFICULTY.map((d, i) => ({ value: i + 1, label: d }))} />
        </Field>
        <Field label="Snippets">
          <Choice value={snippets} onChange={setSnippets} options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} />
        </Field>
      </div>
      <Switch checked={hack} onChange={setHack} label="Code Hacker: race the trace" text={`A countdown that every mistake shortens.${stealth ? ` Ghost runs so far: ${stealth}.` : ""} Off: no clock, just the code.`} />
    </Frame>
  );
}

// ------------------------------------------------------------------ knowledge

function KnowledgeSetup() {
  const settings = useGame((s) => s.state.settings);
  const known = useGame((s) => s.state.inventory.facts);
  const [category, setCategory] = useState<KnowledgeCategory | "any">(settings.knowledgeCategory);
  const [count, setCount] = useState(4);
  const start = () => {
    const g = game();
    void g.setSettings({ knowledgeCategory: category });
    g.play({ mode: "knowledge", category, count });
  };
  return (
    <Frame mode="knowledge" how={["Type a short fact, then read why it is worth knowing.", "At the end, answer one question about each fact from memory.", "Facts you have not typed yet come first."]} start={{ label: "Start learning", run: start }}>
      <Field label="Subject">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(["any", ...KNOWLEDGE_CATEGORIES] as (KnowledgeCategory | "any")[]).map((c) => {
            const all = c === "any" ? FACTS : FACTS.filter((f) => f.category === c);
            const have = all.filter((f) => f.id in known).length;
            return (
              <button key={c} type="button" className={cx("tq-card px-3 py-2.5 text-left", c === category && "tq-glow")} style={{ ["--tone" as string]: "#38bdf8" }} onClick={() => setCategory(c)}>
                <span className="block tq-display font-semibold text-[13px]" style={{ color: c === category ? "#38bdf8" : undefined }}>{c === "any" ? "All subjects" : CATEGORY_NAME[c]}</span>
                <Bar value={have / all.length} height={4} className="mt-2" tone="#38bdf8" tone2="#818cf8" />
                <span className="block text-[10.5px] tq-dim mt-1">{have} of {all.length} facts</span>
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="Facts in this round">
        <Choice value={count} onChange={setCount} options={[3, 4, 6, 8].map((n) => ({ value: n, label: String(n) }))} />
      </Field>
    </Frame>
  );
}

// ------------------------------------------------------------------ zen

function ZenSetup() {
  const settings = useGame((s) => s.state.settings);
  const owned = useGame((s) => s.state.inventory.owned);
  const place = useGame((s) => s.state.profile.equipped.zen);
  const places = useMemo(() => itemsOf("zen"), []);
  const [text, setText] = useState(settings.zenText);
  const [custom, setCustom] = useState(settings.zenCustom);
  const usable = custom.trim().length >= 20;
  const start = () => {
    const g = game();
    void g.setSettings({ zenText: text, zenCustom: custom.slice(0, 20_000) });
    g.play({ mode: "zen", text });
  };
  return (
    <Frame mode="zen" how={["No clock, no score, no targets. Type for as long as it feels good.", "Press Esc and choose Finish when you have had enough.", "Your key statistics still learn from it, quietly."]} start={{ label: "Begin", run: start, disabled: text === "custom" && !usable }}>
      <Field label="What to type">
        <Choice value={text} onChange={setText} options={[{ value: "passages", label: "Calm passages" }, { value: "words", label: "Gentle words" }, { value: "custom", label: "Your own text" }]} />
      </Field>
      {text === "custom" && (
        <Field label="Your text" hint={usable ? `${custom.trim().length.toLocaleString("en")} characters` : "At least 20 characters"}>
          <textarea className="tq-input" rows={5} value={custom} placeholder="Type or paste anything you would like to practise on: notes, a poem, a page you are learning. It stays on this PC." onChange={(e) => setCustom(e.target.value)} />
          <p className="text-[11.5px] tq-dim mt-1.5">Pasting is fine here: this is choosing the text, not typing it. Curly quotes and long dashes are turned into the ones on your keyboard.</p>
        </Field>
      )}
      <Field label="Place" hint="More places come with levels and coins">
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {places.map((p) => {
            const have = owned.includes(p.id);
            return (
              <button key={p.id} type="button" disabled={!have} className={cx("tq-card overflow-hidden text-left", p.id === place && "tq-glow")} style={{ ["--tone" as string]: "#2dd4bf" }} title={have ? p.text : unlockText(p)} onClick={() => void game().equip(p)}>
                <span className="relative block h-10" style={{ background: `linear-gradient(180deg, ${p.data.a}, ${p.data.b})` }}>
                  {!have && <span className="absolute inset-0 flex items-center justify-center" style={{ background: "rgba(4,6,14,0.55)" }}><Lock size={14} /></span>}
                </span>
                <span className="block px-2.5 py-1.5 tq-display font-semibold text-[12px] truncate">{p.name}</span>
              </button>
            );
          })}
        </div>
      </Field>
      <Switch checked={settings.musicOn} onChange={(v) => void game().setSettings({ musicOn: v })} label="Ambient sound" text="A slow, quiet pad made on this PC. Its volume is in Settings." />
    </Frame>
  );
}

// ------------------------------------------------------------------ training lab

function TrainerSetup() {
  const keys = useGame((s) => s.state.keys);
  const rec = useMemo(() => recommendedDrill(keys), [keys]);
  const focus = useMemo(() => describeFocus(keys, findFocus(keys)), [keys]);
  const [drill, setDrill] = useState<DrillId>(rec.drill);
  const [words, setWords] = useState(40);
  return (
    <Frame mode="trainer" how={["Each drill is built fresh from your own statistics, so it is never the same twice.", "Mistakes must be put right before you go on: here accuracy is the whole point.", "Weak keys are mixed into ordinary words, not hammered on their own."]} start={{ label: "Start the drill", run: () => game().play({ mode: "trainer", drill, words }) }}>
      <div className="tq-well p-4 mb-5 flex items-start gap-3">
        <span style={{ color: "#f87171" }} className="mt-0.5"><Icon name="Crosshair" size={18} /></span>
        <div>
          <p className="tq-label" style={{ color: "var(--tq-ink2)" }}>What the trainer sees</p>
          <p className="text-[13.5px] mt-1">{focus}</p>
        </div>
      </div>
      <Field label="Drill">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {DRILLS.map((d) => (
            <button key={d.id} type="button" className={cx("tq-card px-3 py-2.5 text-left", d.id === drill && "tq-glow")} style={{ ["--tone" as string]: "#f87171" }} onClick={() => setDrill(d.id)}>
              <span className="flex items-center gap-2">
                <span style={{ color: "#f87171" }}><Icon name={d.icon} size={15} /></span>
                <span className="tq-display font-semibold text-[13px]">{d.name}</span>
                {d.id === rec.drill && <Chip tone="var(--tq-gold)" className="!h-5 !text-[10px] ml-auto">For you</Chip>}
              </span>
              <span className="block text-[11.5px] tq-dim mt-1 leading-snug">{d.text}</span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Length">
        <Choice value={words} onChange={setWords} options={[{ value: 20, label: "Short" }, { value: 40, label: "Medium" }, { value: 80, label: "Long" }]} />
      </Field>
    </Frame>
  );
}

// ------------------------------------------------------------------ certification

function CertSetup() {
  const certificates = useGame((s) => s.state.inventory.certificates);
  const zone = useGame((s) => s.nexus.homeZone);
  return (
    <Frame mode="cert" how={["A timed test with a fixed standard: the speed and the accuracy, both, for the whole test.", "There is no keyboard on screen and no second chance within a test. Try as often as you like.", "A passed test gives a certificate with your name that you can save as a picture."]}>
      <div className="space-y-2.5">
        {CERTS.map((c) => {
          const have = certificates.filter((x) => x.id === c.id).sort((a, b) => b.wpm - a.wpm)[0];
          return (
            <div key={c.id} className="tq-well px-4 py-3 flex flex-wrap items-center gap-3" style={have ? { borderColor: `${c.color}66` } : undefined}>
              <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: have ? "#04121a" : c.color, background: have ? c.color : `color-mix(in oklab, ${c.color} 14%, transparent)` }}>
                <Icon name={have ? "BadgeCheck" : "Award"} size={22} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="tq-display font-semibold">{c.title}</p>
                <p className="text-[12px] tq-dim">{c.text}</p>
                <p className="text-[12px] mt-0.5" style={{ color: "var(--tq-ink2)" }}>
                  <span className="tq-num font-semibold">{c.wpm} WPM</span> at <span className="tq-num font-semibold">{c.accuracy}%</span> for {c.minutes} minute{c.minutes === 1 ? "" : "s"}
                  {have && <span style={{ color: c.color }}> · passed with {Math.round(have.wpm)} WPM on {dayLabel(dayOfMs(have.at, zone))}</span>}
                </p>
              </div>
              <Btn variant={have ? "default" : "primary"} size="sm" onClick={() => game().play({ mode: "cert", certId: c.id })}>
                {have ? "Take it again" : "Take the test"}
              </Btn>
            </div>
          );
        })}
      </div>
    </Frame>
  );
}

export function Setup({ mode }: { mode: ModeId }) {
  switch (mode) {
    case "speed":
      return <SpeedSetup />;
    case "race":
      return <RaceSetup />;
    case "defender":
      return <DefenderSetup />;
    case "adventure":
      return <AdventureSetup />;
    case "code":
      return <CodeSetup />;
    case "knowledge":
      return <KnowledgeSetup />;
    case "zen":
      return <ZenSetup />;
    case "trainer":
      return <TrainerSetup />;
    case "cert":
      return <CertSetup />;
    case "campaign":
      return null;
  }
}
