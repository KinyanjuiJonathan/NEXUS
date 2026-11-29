/**
 * Shapes of the built-in TypeQuest content packs.
 *
 * Everything the player types must be reachable on a US keyboard: printable
 * ASCII only (no curly quotes, long dashes or accented letters). The rules
 * are enforced by `validate.ts` and the tests next to each pack.
 */

// ------------------------------------------------------------------ knowledge

export type KnowledgeCategory = "technology" | "science" | "history" | "finance" | "geography" | "business" | "general";

export const KNOWLEDGE_CATEGORIES: KnowledgeCategory[] = ["technology", "science", "history", "finance", "geography", "business", "general"];

export interface Fact {
  /** Unique, e.g. "tech-001". */
  id: string;
  category: KnowledgeCategory;
  /** Short headline shown above the passage (2 to 6 words). Not typed. */
  title: string;
  /** The passage the player types: one to three sentences. */
  text: string;
  /** One line shown after typing: why it matters or how to remember it. Not typed. */
  takeaway: string;
  /** 1 = everyday words, little punctuation … 3 = numbers, names, denser punctuation. */
  difficulty: 1 | 2 | 3;
  /** A recall question about the passage with a short typed answer. */
  recall: { q: string; a: string };
}

// ------------------------------------------------------------------ programming

export type CodeLanguage = "python" | "javascript" | "typescript" | "htmlcss" | "sql" | "powershell" | "json" | "terminal";

export const CODE_LANGUAGES: CodeLanguage[] = ["python", "javascript", "typescript", "htmlcss", "sql", "powershell", "json", "terminal"];

export interface CodeSnippet {
  /** Unique, e.g. "py-01". */
  id: string;
  language: CodeLanguage;
  title: string;
  /** Lines separated by "\n"; spaces for indentation, never tabs; no trailing spaces. */
  code: string;
  /** 1 = a line or two, few symbols … 4 = dense, nested, many symbols. */
  difficulty: 1 | 2 | 3 | 4;
  /** One line saying what the code does. Shown after typing; not typed. */
  concept: string;
}

// ------------------------------------------------------------------ adventure

export type StoryGenre = "mystery" | "scifi" | "business" | "adventure" | "fantasy";

export const STORY_GENRES: StoryGenre[] = ["mystery", "scifi", "business", "adventure", "fantasy"];

export interface StoryChoice {
  /** What choosing this means, in a few words. Not typed. */
  label: string;
  /** The phrase the player types to choose it. Choices of one beat start with different letters. */
  text: string;
  /** Beat that follows. */
  next: string;
}

export interface StoryBeat {
  /** Unique within its story. */
  id: string;
  /** Scene-setting shown before the typed text. Not typed. */
  narration?: string;
  /** The sentence or two the player types to move the story on. */
  text: string;
  /** A decision: after `text`, the player types one of these to pick the path. */
  choices?: StoryChoice[];
  /** The beat that follows when there is no decision. Missing on the last beat of a chapter. */
  next?: string;
}

export interface StoryChapter {
  id: string;
  title: string;
  /** One-line teaser shown on the chapter card. */
  summary: string;
  /** Id of the first beat. */
  start: string;
  beats: StoryBeat[];
}

export interface Story {
  id: string;
  genre: StoryGenre;
  title: string;
  tagline: string;
  difficulty: 1 | 2 | 3;
  chapters: StoryChapter[];
}

// ------------------------------------------------------------------ words, sentences, zen

/** What a sentence exercises, worked out from its text; "plain" = letters, one capital and a full stop only. */
export type SentenceFeature = "plain" | "comma" | "question" | "exclaim" | "apostrophe" | "quotes" | "colon" | "semicolon" | "dash" | "numbers" | "parens" | "caps";

export type ZenMood = "calm" | "nature" | "night" | "focus" | "wisdom";

export interface ZenPassage {
  id: string;
  title: string;
  /** Several unhurried sentences. */
  text: string;
  mood: ZenMood;
}
