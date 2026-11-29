import { useMemo } from "react";
import { MAX_STARS, totalStars } from "../core/campaign";
import { CERTS } from "../core/plans";
import { STORIES } from "../content/stories";
import { FACTS } from "../content/knowledge";
import { bestSpeed, modeTotals } from "../select";
import { game, useGame } from "../store";
import { MODE_NAME, type ModeId } from "../types";
import { MODE_BLURB, MODE_COLOR } from "../ui/icons";
import { SectionTitle } from "../ui/kit";
import { ModeArt } from "../ui/ModeArt";

/** Every way to play, each with the one figure that says how far you have got in it. */

const GAMES: ModeId[] = ["campaign", "race", "defender", "adventure", "speed", "code", "knowledge", "zen"];
const PRACTICE: ModeId[] = ["trainer", "cert"];

export function Modes() {
  const state = useGame((s) => s.state);
  const sessions = useGame((s) => s.sessions);
  const totals = useMemo(() => new Map(modeTotals(sessions).map((m) => [m.mode, m])), [sessions]);
  const { records, inventory, campaign } = state;

  const note = (m: ModeId): string => {
    switch (m) {
      case "campaign":
        return `${totalStars(campaign)} of ${MAX_STARS} stars`;
      case "race":
        return records.counters["race.wins"] ? `${records.counters["race.wins"]} win${records.counters["race.wins"] === 1 ? "" : "s"}` : "No wins yet";
      case "defender":
        return records.counters["defender.bestWave"] ? `Best: wave ${records.counters["defender.bestWave"]}` : "Not played yet";
      case "adventure":
        return `${Object.keys(inventory.chapters).length} of ${STORIES.reduce((n, s) => n + s.chapters.length, 0)} chapters`;
      case "speed": {
        const b = bestSpeed(records, 60);
        return b ? `Best minute: ${Math.round(b.wpm)} WPM` : "No test yet";
      }
      case "code":
        return `${Object.keys(inventory.snippets).length} snippets typed`;
      case "knowledge":
        return `${Object.keys(inventory.facts).length} of ${FACTS.length} facts`;
      case "zen":
        return records.counters["zen.ms"] ? `${Math.round(records.counters["zen.ms"] / 60_000)} calm minutes` : "No clock, no score";
      case "trainer":
        return totals.get("trainer") ? `${totals.get("trainer")!.rounds} drills done` : "Built from your weak keys";
      case "cert":
        return `${inventory.certificates.length} of ${CERTS.length} certificates`;
    }
  };

  const card = (m: ModeId, tall: boolean) => (
    <button key={m} type="button" className="tq-card overflow-hidden flex flex-col" style={{ ["--tone" as string]: MODE_COLOR[m] }} onClick={() => (m === "campaign" ? game().go({ name: "campaign" }) : game().go({ name: "setup", mode: m }))}>
      <ModeArt mode={m} className={tall ? "w-full h-[118px]" : "w-full h-[84px]"} />
      <span className="p-4 block">
        <span className="block tq-display font-bold text-[16px]" style={{ color: MODE_COLOR[m] }}>{MODE_NAME[m]}</span>
        <span className="block text-[12.5px] tq-dim leading-snug mt-1 min-h-[34px]">{MODE_BLURB[m]}</span>
        <span className="block tq-label mt-3" style={{ color: "var(--tq-ink2)" }}>{note(m)}</span>
      </span>
    </button>
  );

  return (
    <div className="tq-page tq-enter">
      <SectionTitle icon="Gamepad2" title="Games" sub="Eight ways to practise, each with its own rules" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{GAMES.map((m) => card(m, true))}</div>
      <div className="mt-7">
        <SectionTitle icon="Dumbbell" title="Training and tests" sub="Work on what is weak, then prove what you can do" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{PRACTICE.map((m) => card(m, false))}</div>
      </div>
    </div>
  );
}
