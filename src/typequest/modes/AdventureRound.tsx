import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, CornerDownRight, Pause } from "lucide-react";
import { sfx } from "../audio/sfx";
import { STORIES } from "../content/stories";
import type { StoryBeat, StoryChapter, StoryGenre } from "../content/types";
import { TextEngine } from "../core/engine";
import type { RoundResult } from "../core/round";
import { Collector, type CollectorSnapshot } from "../core/stats";
import type { RoundSpec } from "../spec";
import { game, useGame } from "../store";
import { Hud } from "../ui/Hud";
import { Keyboard, type KeyboardHandle } from "../ui/Keyboard";
import { Bar, Btn, Empty, Panel, useShake } from "../ui/kit";
import { PauseMenu } from "../ui/PauseMenu";
import { TypingLane, type LaneHandle } from "../ui/TypingLane";
import { ZenBackdrop } from "../ui/ZenBackdrop";
import type { ModeProps } from "./Play";
import { guideFor } from "./text";
import { useRound } from "./useRound";

/**
 * Adventure: a story that moves on as it is typed. Each passage is typed to
 * continue; at a fork, typing one of the offered phrases chooses the path.
 */

export const GENRE_LOOK: Record<StoryGenre, { name: string; a: string; b: string; fx: string; tone: string }> = {
  mystery: { name: "Mystery", a: "#0b1220", b: "#134e4a", fx: "rain", tone: "#5eead4" },
  scifi: { name: "Science fiction", a: "#020617", b: "#1e1b4b", fx: "stars", tone: "#a5b4fc" },
  business: { name: "Business", a: "#1c1917", b: "#78350f", fx: "motes", tone: "#fbbf24" },
  adventure: { name: "Adventure", a: "#0c4a6e", b: "#7c2d12", fx: "snow", tone: "#fdba74" },
  fantasy: { name: "Fantasy", a: "#1e1b4b", b: "#14532d", fx: "fireflies", tone: "#d8b4fe" },
};

interface Saved {
  spec: RoundSpec;
  beat: string;
  log: string[];
  visited: number;
  collector: CollectorSnapshot;
}

/** Beats still to come from here on the shortest way to the end. */
function remaining(chapter: StoryChapter, from: string | undefined): number {
  const byId = new Map(chapter.beats.map((b) => [b.id, b]));
  let n = 0;
  let at = from;
  for (let guard = 0; at && guard < 200; guard++) {
    const b: StoryBeat | undefined = byId.get(at);
    if (!b) break;
    n++;
    at = b.choices?.[0]?.next ?? b.next;
  }
  return n;
}

export function AdventureRound({ spec, saved, onDone, onSave, onQuit, onRestart }: ModeProps) {
  const settings = useGame((s) => s.state.settings);
  const kbSkin = useGame((s) => String(s.state.profile.equipped.keyboard.split(":")[1] ?? "classic"));
  const s = spec as Extract<RoundSpec, { mode: "adventure" }>;
  const story = STORIES.find((x) => x.id === s.storyId);
  const chapter = story?.chapters.find((c) => c.id === s.chapterId);
  const keep = (saved as Saved | null)?.beat ? (saved as Saved) : null;

  const collector = useMemo(() => new Collector({ gapCapMs: 3000 }, keep?.collector), []); // eslint-disable-line react-hooks/exhaustive-deps
  const rules = useMemo(() => ({ errorMode: settings.errorMode, backspace: settings.backspace }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const guide = useMemo(() => guideFor(settings, game().state.keys), []); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map((chapter?.beats ?? []).map((b) => [b.id, b])), [chapter]);

  const [beatId, setBeatId] = useState(keep?.beat ?? chapter?.start ?? "");
  const [log, setLog] = useState<string[]>(keep?.log ?? []);
  const [stage, setStage] = useState<"text" | "choose" | "choice">("text");
  const [choice, setChoice] = useState(-1);
  const visited = useRef(keep?.visited ?? 0);
  const beat = byId.get(beatId);

  // what is being typed right now: the passage, or the phrase of the path that was chosen
  const text = stage === "choice" && beat?.choices?.[choice] ? beat.choices[choice].text : (beat?.text ?? "");
  const engine = useMemo(() => new TextEngine(text, rules, collector), [text, rules, collector]);
  const lane = useRef<LaneHandle>(null);
  const kb = useRef<KeyboardHandle>(null);
  const done = useRef(false);
  const boundary = useRef<{ beat: string; log: string[]; visited: number; collector: CollectorSnapshot } | null>(null);
  const [frame, shake] = useShake<HTMLDivElement>();

  const finish = (completed: boolean) => {
    if (done.current || !story || !chapter) return;
    done.current = true;
    const now = round.now();
    round.end();
    const stats = collector.finish(now);
    const taint = round.tainted();
    if (completed) sfx.finish();
    const result: RoundResult = {
      mode: "adventure",
      variant: `${story.id}/${chapter.id}`,
      title: `${story.title} · ${chapter.title}`,
      startedAt: round.startedAt() || Date.now(),
      endedAt: Date.now(),
      stats,
      completed,
      counted: !taint,
      ...(taint ? { note: taint } : {}),
      sample: [...log, text].join(" ").slice(0, 400),
      contentKey: `adventure:${story.id}/${chapter.id}`,
      ...(completed ? { chapter: { story: story.id, chapter: chapter.id } } : {}),
      extra: { story: story.id, chapter: chapter.id, genre: story.genre },
    };
    onDone(result);
  };

  const goTo = (next: string | undefined, typed: string) => {
    visited.current++;
    const nextLog = [...log, typed];
    if (!next) {
      setLog(nextLog);
      finish(true);
      return;
    }
    setLog(nextLog);
    setStage("text");
    setChoice(-1);
    setBeatId(next);
  };

  const round = useRound({
    onStart: () => sfx.start(),
    onPause: (now) => {
      collector.pause(now);
      // a chapter is kept from the start of the passage that was being typed
      if (boundary.current && !done.current) onSave({ spec, ...boundary.current } satisfies Saved, visited.current / Math.max(1, visited.current + remaining(chapter!, beatId)));
    },
    onResume: (now) => collector.resume(now),
    onKey: (key, now) => {
      if (done.current || !beat) return;
      if (stage === "choose") {
        // the first letter of a phrase picks its path; anything else is simply not a choice
        const i = beat.choices?.findIndex((c) => c.text[0] === key) ?? -1;
        if (i < 0) return;
        sfx.click();
        setChoice(i);
        setStage("choice");
        pending.current = { key, now };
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
      if (!engine.done) return;
      sfx.word();
      if (stage === "choice") goTo(beat.choices![choice].next, `${beat.text} ${beat.choices![choice].text}.`);
      else if (beat.choices?.length) setStage("choose");
      else goTo(beat.next, beat.text);
    },
  });

  // the key that chose a path is also the first letter of its phrase
  const pending = useRef<{ key: string; now: number } | null>(null);
  useEffect(() => {
    if (stage === "choice" && pending.current) {
      const { key, now } = pending.current;
      pending.current = null;
      engine.press(key, now);
      lane.current?.sync();
      sfx.key();
    }
    kb.current?.show(stage === "choose" ? null : engine.expected || null);
  }, [engine, stage]);

  // where a saved chapter carries on from: the start of each passage
  useEffect(() => {
    if (stage === "text" && beat) boundary.current = { beat: beat.id, log, visited: visited.current, collector: collector.freeze(round.now()) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beatId]);

  if (!story || !chapter || !beat) return <Empty icon="BookOpen" title="This chapter could not be found" action={<Btn onClick={onQuit}>Back</Btn>} />;

  const look = GENRE_LOOK[story.genre];
  const left = remaining(chapter, beatId);
  const progress = visited.current / Math.max(1, visited.current + left);
  const ready = round.phase === "ready";
  const compact = settings.windowMode !== "window";
  const index = story.chapters.indexOf(chapter) + 1;

  return (
    <div className="relative h-full flex flex-col">
      <ZenBackdrop fx={look.fx} a={look.a} b={look.b} active={round.phase !== "paused"} />

      <header className="relative flex items-center gap-4 px-6 pt-4">
        <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: look.tone, background: "rgba(0,0,0,0.35)", border: `1px solid ${look.tone}55` }}>
          <BookOpen size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="tq-label" style={{ color: look.tone }}>{look.name} · {story.title}</p>
          <h1 className="tq-display text-[19px] font-semibold truncate">Chapter {index}: {chapter.title}</h1>
        </div>
        <div className="w-40 tq-hide-compact">
          <Bar value={progress} tone={look.tone} tone2={look.tone} height={6} />
        </div>
        <button type="button" className="tq-icon-btn" aria-label="Pause" title="Pause (Esc)" onClick={() => (round.phase === "playing" ? round.pause() : round.resume())}>
          <Pause size={16} />
        </button>
      </header>

      <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center gap-4 px-6 py-4">
        <div className="w-full max-w-[900px] flex flex-col gap-3">
          {!compact && log.length > 0 && (
            <p className="text-[14px] leading-relaxed line-clamp-2" style={{ color: "rgba(226,232,240,0.5)", fontFamily: "var(--tq-mono)" }}>
              {log[log.length - 1]}
            </p>
          )}
          {beat.narration && stage === "text" && (
            <p key={beat.id} className="text-[14.5px] italic leading-relaxed pl-4 tq-enter" style={{ color: look.tone, borderLeft: `2px solid ${look.tone}` }}>
              {beat.narration}
            </p>
          )}

          <div ref={frame}>
            <Panel className="px-7 py-4" lit={round.phase === "playing"} style={{ background: "rgba(4,8,20,0.66)" }}>
              {stage === "choose" ? (
                <div className="py-2">
                  <p className="text-[17px] leading-relaxed" style={{ fontFamily: "var(--tq-mono)", color: "var(--tq-ink)" }}>{beat.text}</p>
                </div>
              ) : (
                <TypingLane key={`${beat.id}:${stage}`} ref={lane} engine={engine} lines={stage === "choice" ? 2 : compact ? 3 : 4} caret={settings.caret} pop={settings.animations !== "off"} />
              )}
            </Panel>
          </div>

          {stage === "choose" && beat.choices && (
            <div className="grid sm:grid-cols-2 gap-3 tq-rise">
              {beat.choices.map((c) => (
                <div key={c.text} className="tq-card p-4" style={{ ["--tone" as string]: look.tone, borderColor: `${look.tone}66` }}>
                  <p className="tq-label flex items-center gap-1.5" style={{ color: look.tone }}><CornerDownRight size={12} /> {c.label}</p>
                  <p className="mt-2 text-[16px]" style={{ fontFamily: "var(--tq-mono)" }}>
                    <span className="tq-kbd mr-0.5 !text-[15px] !h-7 !px-2" style={{ color: "#04121a", background: look.tone, borderColor: look.tone }}>{c.text[0]}</span>
                    {c.text.slice(1)}
                  </p>
                </div>
              ))}
              <p className="sm:col-span-2 text-center text-xs tq-dim">Type the phrase of the path you choose. Its first letter picks it.</p>
            </div>
          )}

          <div className="flex items-center justify-center min-h-[40px]">
            {ready ? (
              <p className="text-xs tq-dim">{keep ? "Carrying on where you left off. " : ""}Type the passage to move the story on · <span className="tq-kbd">Esc</span> pauses</p>
            ) : (
              <Hud collector={collector} active={round.phase === "playing"} className="scale-90 opacity-85" />
            )}
          </div>
        </div>

        {(guide === "full" || guide === "plain") && !compact && stage !== "choose" && <Keyboard ref={kb} mode={guide === "full" ? "full" : "plain"} skin={kbSkin} hands={settings.fingerHints} />}
      </div>

      {round.phase === "paused" && (
        <PauseMenu
          title={`${story.title} · Chapter ${index}`}
          onResume={round.resume}
          onRestart={onRestart}
          onLeave={onQuit}
          onEnd={() => finish(false)}
          endText="Stop here. The chapter stays unfinished."
        />
      )}
    </div>
  );
}
