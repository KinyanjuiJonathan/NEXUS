import { useEffect, useMemo, useRef, useState } from "react";
import { Brain, Check, Lightbulb, Pause, X } from "lucide-react";
import { sfx } from "../audio/sfx";
import type { Fact } from "../content/types";
import { TextEngine } from "../core/engine";
import { seeded, shuffle } from "../core/rng";
import type { RoundResult } from "../core/round";
import { Collector } from "../core/stats";
import { CATEGORY_NAME, factsFor } from "../core/texts";
import { specLabel, type RoundSpec } from "../spec";
import { game, useGame } from "../store";
import { Hud } from "../ui/Hud";
import { Keyboard, type KeyboardHandle } from "../ui/Keyboard";
import { Bar, Btn, Chip, Empty, Panel, cx, useShake } from "../ui/kit";
import { PauseMenu } from "../ui/PauseMenu";
import { TypingLane, type LaneHandle } from "../ui/TypingLane";
import type { ModeProps } from "./Play";
import { guideFor } from "./text";
import { useRound } from "./useRound";

/**
 * Knowledge: type a fact, read why it matters, and at the end answer a
 * question about each one from memory. The typing is the practice; the
 * questions are what make the facts stay.
 */

const SLIPS = 3;
const TONE = "#38bdf8";

type Stage = "type" | "takeaway" | "recall" | "answer";

/** Characters of an answer that have to be typed (letters and digits); the rest is filled in. */
const typedChar = (ch: string) => /[a-z0-9]/i.test(ch);

export function KnowledgeRound({ spec, onDone, onQuit, onRestart }: ModeProps) {
  const settings = useGame((s) => s.state.settings);
  const kbSkin = useGame((s) => String(s.state.profile.equipped.keyboard.split(":")[1] ?? "classic"));
  const k = spec as Extract<RoundSpec, { mode: "knowledge" }>;

  const setup = useMemo(() => {
    const { state } = game();
    const rng = seeded(`${Date.now()}:knowledge`);
    const facts = factsFor({ rng, category: k.category, count: k.count, known: state.inventory.facts });
    return { rng, facts, quiz: shuffle(rng, facts), known: state.inventory.facts, guide: guideFor(state.settings, state.keys), rules: { errorMode: state.settings.errorMode, backspace: state.settings.backspace } };
    // one set of facts per mount: the round is remounted for a new attempt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const collector = useMemo(() => new Collector({ gapCapMs: 3000 }), []);

  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<Stage>("type");
  const [answer, setAnswer] = useState({ at: 0, slips: 0, shown: false });
  const right = useRef(0);
  const done = useRef(false);
  const lane = useRef<LaneHandle>(null);
  const kb = useRef<KeyboardHandle>(null);
  const [frame, shake] = useShake<HTMLDivElement>();

  const fact: Fact | undefined = stage === "recall" || stage === "answer" ? setup.quiz[index] : setup.facts[index];
  const engine = useMemo(() => new TextEngine(setup.facts[stage === "type" || stage === "takeaway" ? index : 0]?.text ?? "", setup.rules, collector), [setup, index, stage === "type" || stage === "takeaway", collector]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (completed: boolean) => {
    if (done.current) return;
    done.current = true;
    const now = round.now();
    round.end();
    const stats = collector.finish(now);
    const taint = round.tainted();
    if (completed) sfx.finish();
    const all = completed || stage === "recall" || stage === "answer";
    const typed = all ? setup.facts : setup.facts.slice(0, stage === "type" ? index : index + 1);
    const result: RoundResult = {
      mode: "knowledge",
      variant: k.category,
      title: specLabel(spec),
      startedAt: round.startedAt() || Date.now(),
      endedAt: Date.now(),
      stats,
      completed,
      counted: !taint,
      ...(taint ? { note: taint } : {}),
      sample: setup.facts.map((f) => f.text).join(" ").slice(0, 400),
      facts: typed.map((f) => f.id),
      ...(completed ? { recall: { asked: setup.quiz.length, right: right.current } } : {}),
      extra: { category: k.category, facts: typed.length, recalled: right.current },
    };
    onDone(result);
  };

  /** The answer with what is not typed already filled in, as far as `at` characters are done. */
  const nextTyped = (text: string, from: number) => {
    let i = from;
    while (i < text.length && !typedChar(text[i])) i++;
    return i;
  };

  const advanceQuiz = () => {
    if (index + 1 >= setup.quiz.length) {
      finish(true);
      return;
    }
    setIndex(index + 1);
    setAnswer({ at: nextTyped(setup.quiz[index + 1].recall.a, 0), slips: 0, shown: false });
    setStage("recall");
  };

  const round = useRound({
    onStart: () => sfx.start(),
    onPause: (now) => collector.pause(now),
    onResume: (now) => {
      // the clock only runs while a fact is being typed
      if (stage === "type") collector.resume(now);
    },
    onKey: (key, now) => {
      if (done.current || !fact) return;
      if (stage === "takeaway") {
        if (key !== " " && key !== "Enter") return;
        sfx.click();
        if (index + 1 < setup.facts.length) {
          setIndex(index + 1);
          setStage("type");
        } else {
          // the questions are answered from memory, in a different order, off the clock
          collector.pause(now);
          setIndex(0);
          setAnswer({ at: nextTyped(setup.quiz[0].recall.a, 0), slips: 0, shown: false });
          setStage("recall");
        }
        return;
      }
      if (stage === "answer") {
        if (key === " " || key === "Enter") advanceQuiz();
        return;
      }
      if (stage === "recall") {
        if (key.length !== 1 || key === " ") return;
        const a = fact.recall.a;
        if (key.toLowerCase() === a[answer.at]?.toLowerCase()) {
          sfx.key();
          const at = nextTyped(a, answer.at + 1);
          if (at >= a.length) {
            right.current++;
            sfx.star(1);
            setAnswer({ at, slips: answer.slips, shown: false });
            setStage("answer");
          } else setAnswer({ ...answer, at });
        } else {
          sfx.error();
          shake();
          const slips = answer.slips + 1;
          if (slips >= SLIPS) {
            setAnswer({ at: answer.at, slips, shown: true });
            setStage("answer");
          } else setAnswer({ ...answer, slips });
        }
        return;
      }
      const out = engine.press(key, now);
      if (out.kind === "none") return;
      lane.current?.sync();
      if (out.kind === "correct") sfx.key();
      else if (out.kind === "wrong") {
        sfx.error();
        lane.current?.miss();
        kb.current?.wrong(out.typed);
        shake();
      }
      kb.current?.show(engine.expected || null);
      if (engine.done) {
        sfx.word();
        setStage("takeaway");
      }
    },
  });

  useEffect(() => {
    kb.current?.show(stage === "type" ? engine.expected || null : null);
  }, [engine, stage]);

  if (!setup.facts.length) return <Empty icon="Lightbulb" title="No facts to show" text="This subject has no facts in this version." action={<Btn onClick={onQuit}>Back</Btn>} />;
  if (!fact) return null;

  const compact = settings.windowMode !== "window";
  const typing = stage === "type" || stage === "takeaway";
  const total = setup.facts.length;
  const progress = typing ? (index + (stage === "takeaway" ? 1 : engine.progress)) / total : 1;
  const isNew = !(fact.id in setup.known);
  const a = fact.recall.a;
  const correct = stage === "answer" && !answer.shown;

  return (
    <div className="relative h-full flex flex-col">
      <header className="flex items-center gap-4 px-6 pt-4">
        <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: TONE, background: `color-mix(in oklab, ${TONE} 16%, transparent)` }}>
          {typing ? <Lightbulb size={19} /> : <Brain size={19} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="tq-label" style={{ color: TONE }}>{typing ? `Fact ${index + 1} of ${total}` : `Recall ${index + 1} of ${setup.quiz.length}`} · {CATEGORY_NAME[fact.category]}</p>
          <h1 className="tq-display text-[20px] font-semibold truncate">{typing ? fact.title : "What do you remember?"}</h1>
        </div>
        {typing && isNew && <Chip tone="var(--tq-gold)">New to you</Chip>}
        <div className="w-40 tq-hide-compact">
          <Bar value={progress} tone={TONE} tone2="#818cf8" height={6} />
        </div>
        <button type="button" className="tq-icon-btn" aria-label="Pause" title="Pause (Esc)" onClick={() => (round.phase === "playing" ? round.pause() : round.resume())}>
          <Pause size={16} />
        </button>
      </header>

      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-5 px-6 py-4">
        {typing ? (
          <>
            <Hud collector={collector} active={round.phase === "playing" && stage === "type"} className={cx(round.phase === "ready" && "opacity-40")} />
            <div ref={frame} className="w-full max-w-[940px]">
              <Panel className="px-7 py-5" lit={round.phase === "playing"}>
                <TypingLane key={fact.id} ref={lane} engine={engine} lines={compact ? 3 : 4} caret={settings.caret} pop={settings.animations !== "off"} />
              </Panel>
            </div>
            {stage === "takeaway" ? (
              <div className="w-full max-w-[720px] tq-rise">
                <div className="tq-panel p-4 flex items-start gap-3" style={{ borderColor: `color-mix(in oklab, ${TONE} 45%, transparent)` }}>
                  <Lightbulb size={18} style={{ color: "var(--tq-gold)" }} className="mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="tq-label" style={{ color: "var(--tq-gold)" }}>Worth remembering</p>
                    <p className="text-[14.5px] mt-1" style={{ color: "var(--tq-ink)" }}>{fact.takeaway}</p>
                  </div>
                </div>
                <p className="text-center text-xs tq-dim mt-3">
                  <span className="tq-kbd">Space</span> {index + 1 < total ? "for the next fact" : "for the questions"}
                </p>
              </div>
            ) : (
              <p className="text-xs tq-dim min-h-[18px]">{round.phase === "ready" ? "Type the fact to keep it · the clock starts with your first key" : round.capsLock ? "Caps Lock is on" : ""}</p>
            )}
            {(setup.guide === "full" || setup.guide === "plain") && !compact && stage === "type" && <Keyboard ref={kb} mode={setup.guide === "full" ? "full" : "plain"} skin={kbSkin} hands={settings.fingerHints} />}
          </>
        ) : (
          <div ref={frame} className="w-full max-w-[720px]">
            <Panel className="p-7 text-center" lit>
              <p className="tq-label" style={{ color: TONE }}>{fact.title}</p>
              <p className="tq-display text-[22px] font-semibold mt-2 leading-snug">{fact.recall.q}</p>
              <div className="flex flex-wrap justify-center gap-1.5 mt-6" aria-label="Answer">
                {Array.from(a).map((ch, i) => {
                  const open = i < answer.at || stage === "answer" || !typedChar(ch);
                  return ch === " " ? (
                    <span key={i} className="w-4" />
                  ) : (
                    <span
                      key={i}
                      className={cx("h-12 min-w-9 px-1.5 rounded-xl inline-flex items-center justify-center text-[22px] font-semibold", i === answer.at && stage === "recall" && "tq-pulse")}
                      style={{
                        fontFamily: "var(--tq-mono)",
                        color: stage === "answer" ? (correct ? "var(--tq-ok)" : i < answer.at ? "var(--tq-ink)" : "var(--tq-gold)") : "var(--tq-ink)",
                        background: i === answer.at && stage === "recall" ? `color-mix(in oklab, ${TONE} 18%, transparent)` : "var(--tq-raise)",
                        border: `1px solid ${i === answer.at && stage === "recall" ? TONE : "var(--tq-line2)"}`,
                      }}
                    >
                      {open ? ch : ""}
                    </span>
                  );
                })}
              </div>
              <div className="flex items-center justify-center gap-2 mt-5 min-h-[28px]">
                {stage === "recall" ? (
                  <>
                    {Array.from({ length: SLIPS }, (_, i) => (
                      <i key={i} className="h-2 w-8 rounded-full" style={{ background: i < SLIPS - answer.slips ? TONE : "var(--tq-line2)" }} />
                    ))}
                    <span className="text-xs tq-dim ml-2">Type the answer from memory · {SLIPS - answer.slips} slip{SLIPS - answer.slips === 1 ? "" : "s"} left</span>
                  </>
                ) : correct ? (
                  <Chip tone="var(--tq-ok)" icon={<Check size={13} />}>Remembered</Chip>
                ) : (
                  <Chip tone="var(--tq-gold)" icon={<X size={13} />}>The answer is shown. It will come back another day.</Chip>
                )}
              </div>
              {stage === "answer" && (
                <>
                  <p className="text-[13.5px] mt-4" style={{ color: "var(--tq-ink2)" }}>{fact.takeaway}</p>
                  <p className="text-xs tq-dim mt-4">
                    <span className="tq-kbd">Space</span> {index + 1 < setup.quiz.length ? "for the next question" : "to finish"}
                  </p>
                </>
              )}
            </Panel>
          </div>
        )}
      </div>

      {round.phase === "paused" && <PauseMenu title={specLabel(spec)} onResume={round.resume} onRestart={onRestart} onQuit={onQuit} onEnd={() => finish(false)} endText="Stop here. The facts you typed are kept." />}
    </div>
  );
}
