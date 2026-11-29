import type { CodeLanguage, KnowledgeCategory } from "./content/types";
import { levelById, worldOf } from "./core/campaign";
import { CATEGORY_NAME, DRILLS, LANGUAGE_NAME, type DrillId, type TextKind } from "./core/texts";
import { MODE_NAME, type ModeId, type RaceLevel } from "./types";

/** What to play: everything a mode needs to start a round (and to start the same round again). */
export type RoundSpec =
  | { mode: "speed"; seconds: number; text: TextKind; punctuation: boolean; numbers: boolean; placement?: boolean }
  | { mode: "trainer"; drill: DrillId; words: number; keys?: string }
  | { mode: "campaign"; levelId: string }
  | { mode: "race"; trackId: string; level: RaceLevel; rivals: number; ghost: boolean }
  | { mode: "defender"; minutes?: number }
  | { mode: "adventure"; storyId: string; chapterId: string }
  | { mode: "code"; language: CodeLanguage | "mixed"; difficulty: number; snippets: number; hack: boolean }
  | { mode: "knowledge"; category: KnowledgeCategory | "any"; count: number }
  | { mode: "zen"; text: "passages" | "words" | "custom" }
  | { mode: "cert"; certId: string };

export const secondsLabel = (s: number) => (s >= 60 ? `${s / 60} minute${s === 60 ? "" : "s"}` : `${s} seconds`);

/** A short name for a round: on the results screen, in the history, on the "carry on" card. */
export function specLabel(spec: RoundSpec): string {
  switch (spec.mode) {
    case "speed":
      return spec.placement ? "Placement trial" : `Speed Challenge · ${secondsLabel(spec.seconds)}`;
    case "trainer":
      return `Training Lab · ${DRILLS.find((d) => d.id === spec.drill)?.name ?? "Drill"}`;
    case "campaign": {
      const level = levelById(spec.levelId);
      return level ? `${worldOf(level).name} · ${level.title}` : "Campaign";
    }
    case "race":
      return "Speed Highway";
    case "defender":
      return "Keyboard Defender";
    case "adventure":
      return "Adventure";
    case "code":
      return `${spec.hack ? "Code Hacker" : "Programming"} · ${spec.language === "mixed" ? "Mixed" : LANGUAGE_NAME[spec.language]}`;
    case "knowledge":
      return `Knowledge · ${spec.category === "any" ? "All subjects" : CATEGORY_NAME[spec.category]}`;
    case "zen":
      return "Zen";
    case "cert":
      return "Certification";
  }
}

export const modeOf = (spec: RoundSpec): ModeId => spec.mode;
export const modeName = (spec: RoundSpec) => MODE_NAME[spec.mode];

/** A session's stored variant for a speed test: "60:words". */
export const speedVariant = (seconds: number, text: TextKind) => `${seconds}:${text}`;

/** How long a round of this kind usually takes, in seconds: used to fit a round into a break. */
export function estimateSeconds(spec: RoundSpec, wpm: number): number {
  const pace = Math.max(15, wpm || 30);
  switch (spec.mode) {
    case "speed":
      return spec.seconds;
    case "trainer":
      return Math.round((spec.words / pace) * 60);
    case "campaign": {
      const level = levelById(spec.levelId);
      if (!level) return 180;
      const s = level.source;
      if (s.type === "timed") return s.seconds;
      if (s.type === "race") return Math.round((s.distance / 5 / pace) * 60);
      if (s.type === "defender") return s.wave * 35;
      return level.boss ? 240 : 150;
    }
    case "race":
      return 100;
    case "defender":
      return (spec.minutes ?? 4) * 60;
    case "adventure":
      return Math.round((220 / pace) * 60);
    case "code":
      return 60 + spec.snippets * spec.difficulty * 45;
    case "knowledge":
      return Math.round(((spec.count * 34) / pace) * 60) + 30;
    case "zen":
      return 300;
    case "cert":
      return 180;
  }
}
