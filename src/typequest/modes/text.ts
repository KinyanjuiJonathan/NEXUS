import { CODE_LANGUAGES, type CodeLanguage } from "../content/types";
import { numberDrill, symbolDrill } from "../core/adaptive";
import { levelById, starRules, worldOf, type BossDef, type Par } from "../core/campaign";
import type { EngineRules, TextSnapshot } from "../core/engine";
import { letterMastery } from "../core/keystats";
import { certById, certPassed } from "../core/plans";
import type { Rng } from "../core/rng";
import type { RoundResult } from "../core/round";
import type { RoundStats } from "../core/stats";
import { BANK, DRILLS, LANGUAGE_INDENT, LANGUAGE_NAME, charsFor, codePassage, drillPassage, levelPassage, levelSeconds, runningText, snippetsFor, zenPassages, type Passage } from "../core/texts";
import { secondsLabel, specLabel, speedVariant, type RoundSpec } from "../spec";
import type { KeyStats, Session, TqSettings, TqState } from "../types";

/**
 * What a text round is made of, for every mode that is typed from start to
 * end: the text, the clock, the rules, how much the on-screen keyboard helps,
 * and how the outcome becomes a result for the progression.
 */

/** How much the on-screen keyboard helps: everything, the next key only, only after a mistake, or nothing. */
export type GuideLevel = "full" | "plain" | "errors" | "none";

/**
 * The help fades as the keyboard is learned: full guidance for a beginner,
 * then only the next key, then only a reminder after a mistake, then none.
 */
export function guideFor(settings: TqSettings, keys: KeyStats, forced = false): GuideLevel {
  if (settings.guide === "off") return "none";
  if (forced || settings.guide === "always") return "full";
  if (settings.guide === "errors") return "errors";
  const m = letterMastery(keys);
  return m < 35 ? "full" : m < 60 ? "plain" : m < 82 ? "errors" : "none";
}

export interface TextOutcome {
  stats: RoundStats;
  /** The text was typed to its end, or the clock ran out. */
  completed: boolean;
  startedAt: number;
  endedAt: number;
  /** Why the round does not count, when it does not. */
  taint: string | null;
  /** How it ended early, if it did. */
  failed: "errors" | "hearts" | "trace" | null;
  bossDefeated: boolean;
  /** What was typed (its beginning is kept with the round). */
  text: string;
}

/** What is saved when a round is left, to carry it on later. */
export interface TextSave {
  spec: RoundSpec;
  engine: TextSnapshot;
  passage: Passage;
  boss?: { hp: number; hearts: number };
  trace?: number;
}

export interface TextPlan {
  title: string;
  subtitle: string;
  tip?: string;
  /** What to aim for, shown before the first key. */
  goals: string[];
  passage: Passage;
  /** More text when a timed or endless round is about to run out. */
  more?: () => string;
  /** Seconds on the clock, or null when the round ends with its text. */
  seconds: number | null;
  rules: Partial<EngineRules>;
  /** The round ends when this many mistakes have been made. */
  maxErrors?: number;
  guide: GuideLevel;
  skin: "default" | "terminal" | "zen";
  boss?: BossDef;
  par?: Par;
  /** Code Hacker: seconds before the trace completes, and what each mistake costs. */
  trace?: { seconds: number; errorCost: number };
  /** The round goes on until the player ends it. */
  endless?: boolean;
  /** Carrying on after leaving makes sense (not for a test against the clock). */
  resumable: boolean;
  toResult(o: TextOutcome): RoundResult;
}

export interface PlanContext {
  state: TqState;
  sessions: Session[];
  rng: Rng;
}

const base = (spec: RoundSpec, o: TextOutcome, variant: string): RoundResult => ({
  mode: spec.mode,
  variant,
  title: specLabel(spec),
  startedAt: o.startedAt,
  endedAt: o.endedAt,
  stats: o.stats,
  completed: o.completed && !o.failed,
  counted: !o.taint,
  ...(o.taint ? { note: o.taint } : {}),
  sample: o.text.slice(0, 400),
});

/** Text someone pasted in as their own practice material, made typeable: plain ASCII, single spaces. */
export function typeable(text: string): string {
  return (
    text
      // accented letters become their plain letter: the keyboard in the game has no accents
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[‘’‚′]/g, "'")
      .replace(/[“”„″]/g, '"')
      .replace(/[–—−]/g, "-")
      .replace(/…/g, "...")
      // whatever is left that cannot be typed is dropped, and only then are the gaps closed
      .replace(/[^\x20-\x7e\s]/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function codeLanguages(language: CodeLanguage | "mixed"): CodeLanguage[] {
  return language === "mixed" ? CODE_LANGUAGES : [language];
}

/** The plan for a round that is typed from start to end. Null for the modes that have their own screen. */
export function planText(spec: RoundSpec, { state, rng }: PlanContext, saved?: TextSave): TextPlan | null {
  const { settings, keys, inventory } = state;
  const rules: Partial<EngineRules> = { errorMode: settings.errorMode, backspace: settings.backspace, indent: settings.indent, tabSize: 2 };
  const used = new Set<string>();

  switch (spec.mode) {
    case "speed": {
      const kind = spec.text;
      const gen = () => runningText({ rng, stats: keys, chars: charsFor(spec.seconds), kind, punctuation: spec.punctuation || kind !== "words", numbers: spec.numbers, used, strength: 0.25 });
      return {
        title: spec.placement ? "Placement trial" : "Speed Challenge",
        subtitle: spec.placement ? "One minute, so the campaign can start at your level." : `${secondsLabel(spec.seconds)} · ${kind === "words" ? "words" : kind === "sentences" ? "sentences" : "words and sentences"}`,
        tip: spec.placement ? "Type at the pace where you make almost no mistakes. Accuracy counts as much as speed here." : undefined,
        goals: [],
        passage: saved?.passage ?? { text: gen(), code: false, snippets: [], facts: [] },
        more: gen,
        seconds: spec.seconds,
        rules,
        guide: guideFor(settings, keys),
        skin: "default",
        resumable: false,
        toResult: (o) => ({ ...base(spec, o, speedVariant(spec.seconds, kind)), placement: !!spec.placement, extra: { seconds: spec.seconds, text: kind } }),
      };
    }

    case "trainer": {
      const drill = DRILLS.find((d) => d.id === spec.drill);
      return {
        title: "Training Lab",
        subtitle: drill?.name ?? "Drill",
        tip: drill?.text,
        goals: ["Accuracy first: aim for 97% or better, at whatever speed that takes."],
        passage: saved?.passage ?? drillPassage({ rng, stats: keys, drill: spec.drill, words: spec.words, keys: spec.keys }),
        seconds: null,
        rules: { ...rules, errorMode: "stop" },
        guide: guideFor(settings, keys),
        skin: "default",
        resumable: true,
        toResult: (o) => ({ ...base(spec, o, spec.drill), extra: { drill: spec.drill } }),
      };
    }

    case "campaign": {
      const level = levelById(spec.levelId);
      if (!level || level.source.type === "race" || level.source.type === "defender") return null;
      const seconds = levelSeconds(level);
      const passage = saved?.passage ?? levelPassage(level, rng, keys, inventory.snippets);
      const [one, two, three] = starRules(level);
      const more = seconds != null ? () => runningText({ rng, stats: keys, chars: 500, kind: level.source.type === "timed" ? level.source.text : "words", punctuation: true, used }) : level.boss ? () => levelPassage(level, rng, keys, inventory.snippets).text : undefined;
      return {
        title: level.title,
        subtitle: `${worldOf(level).name} · ${level.boss ? "Boss" : `Mission ${level.index}`}`,
        tip: level.tip ?? level.brief,
        goals: level.boss
          ? [`Beat ${level.boss.name}: about ${two.wpm} WPM keeps its attacks away, and every mistake feeds it.`]
          : [`1 star: ${one.wpm} WPM at ${one.accuracy}%`, `2 stars: ${two.wpm} WPM at ${two.accuracy}%`, `3 stars: ${three.wpm} WPM at ${three.accuracy}%`].concat(level.maxErrors ? [`The mission ends on mistake number ${level.maxErrors}.`] : []),
        passage,
        more,
        seconds,
        rules: { ...rules, errorMode: level.errorMode ?? settings.errorMode, ...(level.errorMode === "flow" ? { backspace: "off" as const } : {}) },
        maxErrors: level.maxErrors,
        guide: guideFor(settings, keys, level.guide),
        skin: passage.code && !level.boss ? "terminal" : "default",
        boss: level.boss,
        par: level.par,
        resumable: seconds == null && !level.boss,
        toResult: (o) => ({
          ...base(spec, o, level.id),
          contentKey: `campaign:${level.id}`,
          level: { id: level.id, run: { wpm: o.stats.wpm, accuracy: o.stats.accuracy, finished: o.completed && !o.failed, bossDefeated: o.bossDefeated } },
          snippets: passage.snippets.map((s) => ({ id: s.id, language: s.language })),
          extra: { level: level.id, world: level.world },
        }),
      };
    }

    case "code": {
      const d = Math.max(1, Math.min(4, Math.round(spec.difficulty)));
      const pickSnippets = () => snippetsFor({ rng, languages: codeLanguages(spec.language), difficulty: [Math.max(1, d - 1), d], count: spec.snippets, seen: inventory.snippets });
      const passage = saved?.passage ?? codePassage(pickSnippets());
      const typed = passage.text.replace(/\n +/g, "\n").length;
      return {
        title: spec.hack ? "Code Hacker" : "Programming",
        subtitle: `${spec.language === "mixed" ? "Mixed languages" : LANGUAGE_NAME[spec.language]} · ${passage.snippets.length} snippet${passage.snippets.length === 1 ? "" : "s"}`,
        tip: spec.hack ? "Every line you type exactly keeps you hidden. Mistakes speed up the trace." : "Line breaks are typed with Enter. Indentation is filled in for you unless you switched that off.",
        goals: spec.hack ? ["Finish before the trace completes.", "98% accuracy or better leaves no footprint: a ghost run."] : ["Brackets, quotes and operators count just like letters."],
        passage,
        seconds: null,
        rules: { ...rules, tabSize: spec.language === "mixed" ? 2 : LANGUAGE_INDENT[spec.language] },
        guide: guideFor(settings, keys),
        skin: "terminal",
        // generous: the pace of a careful beginner, so the pressure comes from mistakes
        ...(spec.hack ? { trace: { seconds: Math.round(typed / 1.1) + 25, errorCost: 2.5 } } : {}),
        resumable: !spec.hack,
        toResult: (o) => ({
          ...base(spec, o, spec.language),
          snippets: o.completed && !o.failed ? passage.snippets.map((s) => ({ id: s.id, language: s.language })) : [],
          ...(spec.hack ? { hack: { stealth: o.completed && !o.failed && o.stats.accuracy >= 98 } } : {}),
          extra: { language: spec.language, difficulty: d, hack: spec.hack },
        }),
      };
    }

    case "cert": {
      const cert = certById(spec.certId);
      if (!cert) return null;
      const seconds = cert.minutes * 60;
      const gen =
        cert.kind === "code"
          ? () => codePassage(snippetsFor({ rng, languages: ["python", "javascript", "typescript", "sql"], difficulty: [2, 3], count: 4, seen: inventory.snippets })).text
          : cert.kind === "numbers"
            ? () => `${numberDrill(rng, 24, BANK)} ${symbolDrill(rng, "()[]{}=+-*/%$#@&", 18)}`
            : () => runningText({ rng, stats: keys, chars: charsFor(seconds), kind: "sentences", punctuation: true, used, strength: 0 });
      return {
        title: cert.title,
        subtitle: `Certification · ${secondsLabel(seconds)}`,
        tip: cert.text,
        goals: [`To pass: ${cert.wpm} WPM at ${cert.accuracy}% accuracy over the whole ${secondsLabel(seconds)}.`],
        passage: saved?.passage ?? { text: gen(), code: cert.kind === "code", snippets: [], facts: [] },
        more: () => (cert.kind === "code" ? `\n\n${gen()}` : gen()),
        seconds,
        rules: { ...rules, indent: "auto" },
        guide: "none",
        skin: cert.kind === "code" ? "terminal" : "default",
        resumable: false,
        toResult: (o) => ({ ...base(spec, o, cert.id), cert: { id: cert.id, title: cert.title, passed: certPassed(cert, o.stats.wpm, o.stats.accuracy, o.completed), minutes: cert.minutes }, extra: { cert: cert.id } }),
      };
    }

    case "zen": {
      const custom = typeable(settings.zenCustom);
      const gen = (): string => {
        if (spec.text === "custom" && custom.length >= 20) return custom;
        if (spec.text === "words") return runningText({ rng, stats: keys, chars: 420, kind: "words", strength: 0.2 });
        return zenPassages(rng, 2).map((z) => z.text).join(" ") || runningText({ rng, stats: keys, chars: 420, kind: "sentences", used });
      };
      return {
        title: "Zen",
        subtitle: "No clock, no score. Stop whenever you like.",
        goals: [],
        passage: saved?.passage ?? { text: gen(), code: false, snippets: [], facts: [] },
        more: gen,
        seconds: null,
        rules: { ...rules, errorMode: "stop" },
        guide: "none",
        skin: "zen",
        endless: true,
        resumable: false,
        toResult: (o) => ({ ...base(spec, o, spec.text), completed: true }),
      };
    }

    default:
      return null;
  }
}
