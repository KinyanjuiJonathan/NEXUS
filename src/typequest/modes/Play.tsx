import { useMemo } from "react";
import type { Mood } from "../audio/music";
import { levelById } from "../core/campaign";
import { seeded } from "../core/rng";
import type { RoundResult } from "../core/round";
import { specLabel, type RoundSpec } from "../spec";
import { game, useGame, type ActiveRound } from "../store";
import { Btn, Empty } from "../ui/kit";
import { AdventureRound } from "./AdventureRound";
import { DefenderRound } from "./DefenderRound";
import { KnowledgeRound } from "./KnowledgeRound";
import { RaceRound } from "./RaceRound";
import { TextRound } from "./TextRound";
import { planText, type TextSave } from "./text";

/**
 * Puts the right game on screen for the round that was asked for, and
 * carries its result (or what is needed to carry it on later) to the store.
 */

/** What every mode is given. */
export interface ModeProps<S extends RoundSpec = RoundSpec> {
  spec: S;
  /** What the mode saved when the round was left, when it is being carried on. */
  saved: unknown;
  onDone(result: RoundResult): void;
  onSave(data: unknown | null, progress: number): void;
  onQuit(): void;
  onRestart(): void;
}

/** The music that suits a round. */
export function moodOf(spec: RoundSpec): Mood {
  switch (spec.mode) {
    case "race":
      return "drive";
    case "defender":
      return "battle";
    case "code":
      return "hack";
    case "adventure":
    case "knowledge":
      return "story";
    case "zen":
      return "zen";
    case "campaign": {
      const level = levelById(spec.levelId);
      if (!level) return "menu";
      if (level.source.type === "race") return "drive";
      if (level.source.type === "defender" || level.boss) return "battle";
      if (level.source.type === "code") return "hack";
      return "story";
    }
    case "speed":
      return "drive";
    default:
      return "menu";
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function Play() {
  const round = useGame((s) => s.round);
  if (!round) return null;
  return <Host key={round.key} round={round} />;
}

function Host({ round }: { round: ActiveRound }) {
  const { spec } = round;
  const saved = round.resume as { spec?: RoundSpec } | null;

  const onDone = (result: RoundResult) => {
    const g = game();
    // the round that was being kept for later is over now
    const kept = g.state.resume?.data as { spec?: RoundSpec } | undefined;
    if (kept && same(kept.spec, spec)) void g.saveResume(null);
    void g.finish(result);
  };
  const onSave = (data: unknown | null, progress: number) => {
    void game().saveResume(data == null ? null : { v: 1, at: Date.now(), mode: spec.mode, label: specLabel(spec), progress, data });
  };
  const onQuit = () => game().leave();
  const onRestart = () => {
    const g = game();
    const kept = g.state.resume?.data as { spec?: RoundSpec } | undefined;
    if (kept && same(kept.spec, spec)) void g.saveResume(null);
    g.again();
  };

  const props = { saved, onDone, onSave, onQuit, onRestart };

  // a plan for the rounds that are typed from start to end; null for the games with their own screen
  const plan = useMemo(() => {
    const g = game();
    return planText(spec, { state: g.state, sessions: g.sessions, rng: seeded(`${Date.now()}:${round.key}`) }, (saved?.spec ? (saved as TextSave) : undefined));
    // one plan per round: the host is remounted for every new attempt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (plan) {
    return (
      <TextRound
        plan={plan}
        spec={spec}
        save={saved?.spec ? (saved as TextSave) : null}
        onDone={(o) => onDone(plan.toResult(o))}
        onSave={onSave}
        onQuit={onQuit}
        onRestart={onRestart}
      />
    );
  }

  if (spec.mode === "race") return <RaceRound {...props} spec={spec} />;
  if (spec.mode === "defender") return <DefenderRound {...props} spec={spec} />;
  if (spec.mode === "adventure") return <AdventureRound {...props} spec={spec} />;
  if (spec.mode === "knowledge") return <KnowledgeRound {...props} spec={spec} />;
  if (spec.mode === "campaign") {
    const level = levelById(spec.levelId);
    if (level?.source.type === "race") return <RaceRound {...props} spec={spec} />;
    if (level?.source.type === "defender") return <DefenderRound {...props} spec={spec} />;
  }
  return <Empty icon="Gamepad2" title="This round could not be started" text="Its content is missing from this version." action={<Btn onClick={onQuit}>Back to the dashboard</Btn>} />;
}
