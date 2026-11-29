/**
 * Achievement badges.
 *
 * Each one measures something about the typing itself or about using the
 * whole game: a speed held for a full minute, accuracy, clean runs, mastery
 * of keys, bosses, waves survived, facts learned. None is earned by time
 * alone without the typing being good.
 */

export type Tier = "bronze" | "silver" | "gold" | "platinum";
export type AchievementGroup = "speed" | "accuracy" | "mastery" | "campaign" | "racing" | "defence" | "explorer" | "habit" | "progress";

export const TIER_COINS: Record<Tier, number> = { bronze: 40, silver: 90, gold: 180, platinum: 400 };
export const TIER_COLOR: Record<Tier, string> = { bronze: "#d97706", silver: "#cbd5e1", gold: "#fbbf24", platinum: "#67e8f9" };

export const GROUP_NAME: Record<AchievementGroup, string> = {
  speed: "Speed",
  accuracy: "Accuracy",
  mastery: "Keyboard mastery",
  campaign: "Campaign",
  racing: "Speed Highway",
  defence: "Keyboard Defender",
  explorer: "Explorer",
  habit: "Habit",
  progress: "Progress",
};

/** What the achievements are judged on. */
export interface AchievementContext {
  /** Running totals and maxima kept in the records ("race.wins", "wpm.best60" …). */
  counters: Record<string, number>;
  level: number;
  rank: number;
  streakBest: number;
  /** Mastery figures, 0 to 100. */
  letters: number;
  keyboard: number;
  punctuation: number;
  digits: number;
  symbols: number;
  homeRow: number;
  /** Mastery of the weakest finger. */
  weakestFinger: number;
  stars: number;
  bosses: number;
  /** Stars per world, world 1 first. */
  worldStars: number[];
  facts: number;
  factsTotal: number;
  factCategories: number;
  chapters: number;
  stories: number;
  storiesTotal: number;
  snippets: number;
  languages: number;
  certificates: number;
  perfectDays: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  text: string;
  /** Icon name (see ui/icons). */
  icon: string;
  tier: Tier;
  group: AchievementGroup;
  need: number;
  have: (c: AchievementContext) => number;
  /** Shown as "???" until it is earned. */
  secret?: boolean;
}

const n = (c: AchievementContext, key: string) => c.counters[key] ?? 0;
const a = (id: string, name: string, text: string, icon: string, tier: Tier, group: AchievementGroup, need: number, have: AchievementDef["have"], secret = false): AchievementDef => ({ id, name, text, icon, tier, group, need, have, ...(secret ? { secret } : {}) });

const SPEEDS: [number, string, Tier][] = [
  [20, "Getting Going", "bronze"],
  [30, "Cruising", "bronze"],
  [40, "Quick Fingers", "silver"],
  [50, "Above Average", "silver"],
  [60, "Professional Pace", "gold"],
  [70, "Blazing", "gold"],
  [80, "Lightning", "platinum"],
  [100, "Triple Digits", "platinum"],
];

export const ACHIEVEMENTS: AchievementDef[] = [
  // ---------------------------------------------------------------- speed: held for a whole minute, at 95% accuracy or better
  ...SPEEDS.map(([wpm, name, tier]) => a(`wpm-${wpm}`, name, `Hold ${wpm} WPM for a full minute at 95% accuracy or better.`, "Gauge", tier, "speed", wpm, (c) => n(c, "wpm.best60"))),
  a("steady-80", "In the Groove", "Reach 80 for even rhythm in a round of 45 seconds or more.", "Activity", "silver", "speed", 80, (c) => n(c, "steady.best")),
  a("steady-90", "Metronome", "Reach 90 for even rhythm in a round of 45 seconds or more.", "Activity", "gold", "speed", 90, (c) => n(c, "steady.best")),
  a("endurance-5", "Marathon", "Finish a five-minute round at 95% accuracy or better.", "Timer", "gold", "speed", 1, (c) => n(c, "endurance5")),

  // ---------------------------------------------------------------- accuracy
  a("flawless-1", "Clean Sheet", "Finish a round of 100 characters or more without a single mistake.", "CircleCheck", "bronze", "accuracy", 1, (c) => n(c, "flawless")),
  a("flawless-25", "Spotless", "Finish 25 rounds without a single mistake.", "Gem", "gold", "accuracy", 25, (c) => n(c, "flawless")),
  a("acc98-20", "Sharpshooter", "Finish 20 rounds at 98% accuracy or better.", "Crosshair", "silver", "accuracy", 20, (c) => n(c, "acc98")),
  a("acc98-100", "Surgeon", "Finish 100 rounds at 98% accuracy or better.", "Crosshair", "platinum", "accuracy", 100, (c) => n(c, "acc98")),
  a("clean-250", "Unbroken", "Type 250 characters in a row without a mistake.", "Infinity", "silver", "accuracy", 250, (c) => n(c, "clean.best")),
  a("clean-1000", "Untouchable", "Type 1,000 characters in a row without a mistake.", "Infinity", "platinum", "accuracy", 1000, (c) => n(c, "clean.best")),
  a("combo-100", "Combo Starter", "Reach a combo of 100.", "Flame", "bronze", "accuracy", 100, (c) => n(c, "combo.best")),
  a("combo-350", "Combo King", "Reach a combo of 350: the highest multiplier.", "Flame", "gold", "accuracy", 350, (c) => n(c, "combo.best")),

  // ---------------------------------------------------------------- keyboard mastery
  a("home-row", "At Home", "Master the home row: A S D F J K L.", "Keyboard", "bronze", "mastery", 70, (c) => c.homeRow),
  a("alphabet-55", "A to Z", "Bring every letter to a solid level (average mastery 55).", "CaseSensitive", "silver", "mastery", 55, (c) => c.letters),
  a("alphabet-85", "Alphabet Master", "Master the whole alphabet (average mastery 85).", "CaseSensitive", "gold", "mastery", 85, (c) => c.letters),
  a("ten-fingers", "All Ten", "Bring even your weakest finger to mastery 60.", "Hand", "gold", "mastery", 60, (c) => c.weakestFinger),
  a("digits", "Number Cruncher", "Master the number row (mastery 60).", "Hash", "silver", "mastery", 60, (c) => c.digits),
  a("punctuation", "Well Punctuated", "Master punctuation and capitals (mastery 70).", "Type", "silver", "mastery", 70, (c) => c.punctuation),
  a("symbols", "Symbol Sage", "Master the programmer's symbols (mastery 60).", "Braces", "gold", "mastery", 60, (c) => c.symbols),
  a("keyboard-80", "Whole Keyboard", "Reach mastery 80 across letters, numbers, punctuation and symbols.", "Keyboard", "platinum", "mastery", 80, (c) => c.keyboard),

  // ---------------------------------------------------------------- campaign
  a("boss-1", "Gate Opened", "Beat the Gatekeeper.", "Castle", "bronze", "campaign", 1, (c) => c.bosses),
  a("boss-4", "Halfway There", "Beat the bosses of four worlds.", "Swords", "silver", "campaign", 4, (c) => c.bosses),
  a("boss-8", "Campaign Complete", "Beat the Grandmaster.", "Crown", "platinum", "campaign", 8, (c) => c.bosses),
  a("stars-40", "Star Collector", "Collect 40 campaign stars.", "Star", "bronze", "campaign", 40, (c) => c.stars),
  a("stars-100", "Constellation", "Collect 100 campaign stars.", "Star", "gold", "campaign", 100, (c) => c.stars),
  a("stars-168", "Every Last Star", "Collect all 168 campaign stars.", "Sparkles", "platinum", "campaign", 168, (c) => c.stars),
  a("highway-stars", "Road Royalty", "Collect all 21 stars of the Speed Highway.", "Route", "gold", "campaign", 21, (c) => c.worldStars[4] ?? 0),

  // ---------------------------------------------------------------- racing
  a("race-win-1", "First Place", "Win a race.", "Flag", "bronze", "racing", 1, (c) => n(c, "race.wins")),
  a("race-wins-10", "Regular Winner", "Win 10 races.", "Flag", "silver", "racing", 10, (c) => n(c, "race.wins")),
  a("race-wins-50", "Champion of the Road", "Win 50 races.", "Trophy", "platinum", "racing", 50, (c) => n(c, "race.wins")),
  a("race-hard", "No Easy Wins", "Win a race against hard rivals.", "Car", "gold", "racing", 1, (c) => n(c, "race.hardWins")),
  a("ghost-5", "Better Than Yesterday", "Beat your own ghost 5 times.", "Ghost", "silver", "racing", 5, (c) => n(c, "race.ghost")),
  a("nitro-100", "Afterburner", "Fire the nitro 100 times.", "Zap", "gold", "racing", 100, (c) => n(c, "race.nitro")),

  // ---------------------------------------------------------------- defence
  a("wave-5", "Holding the Line", "Reach wave 5 in Keyboard Defender.", "Shield", "bronze", "defence", 5, (c) => n(c, "defender.bestWave")),
  a("wave-10", "Base Commander", "Reach wave 10.", "ShieldCheck", "silver", "defence", 10, (c) => n(c, "defender.bestWave")),
  a("wave-20", "Last Bastion", "Reach wave 20.", "ShieldCheck", "gold", "defence", 20, (c) => n(c, "defender.bestWave")),
  a("wave-30", "Immovable", "Reach wave 30.", "ShieldCheck", "platinum", "defence", 30, (c) => n(c, "defender.bestWave")),
  a("defender-boss", "Mothership Down", "Destroy a boss ship.", "Bomb", "silver", "defence", 1, (c) => n(c, "defender.bosses")),
  a("kills-1000", "Thousand Words", "Destroy 1,000 enemies.", "Crosshair", "gold", "defence", 1000, (c) => n(c, "defender.kills")),

  // ---------------------------------------------------------------- explorer: the other modes
  a("chapter-1", "Once Upon a Time", "Finish a chapter in Adventure mode.", "BookOpen", "bronze", "explorer", 1, (c) => c.chapters),
  a("story-1", "The End", "Finish a whole story.", "BookOpen", "silver", "explorer", 1, (c) => c.stories),
  a("stories-all", "Storyteller", "Finish every story.", "Library", "platinum", "explorer", 1, (c) => (c.storiesTotal > 0 && c.stories >= c.storiesTotal ? 1 : 0)),
  a("facts-25", "Curious", "Learn 25 facts in Knowledge mode.", "Lightbulb", "bronze", "explorer", 25, (c) => c.facts),
  a("facts-100", "Well Read", "Learn 100 facts.", "Brain", "gold", "explorer", 100, (c) => c.facts),
  a("facts-all", "Walking Encyclopedia", "Learn every fact.", "GraduationCap", "platinum", "explorer", 1, (c) => (c.factsTotal > 0 && c.facts >= c.factsTotal ? 1 : 0)),
  a("categories-7", "Renaissance Mind", "Learn facts from all seven subjects.", "Globe", "silver", "explorer", 7, (c) => c.factCategories),
  a("recall-50", "Good Memory", "Answer 50 recall questions correctly.", "Brain", "silver", "explorer", 50, (c) => n(c, "recall.right")),
  a("snippets-10", "Hello, World", "Type 10 different code snippets.", "CodeXml", "bronze", "explorer", 10, (c) => c.snippets),
  a("snippets-100", "Ten Thousand Lines", "Type 100 different code snippets.", "Terminal", "gold", "explorer", 100, (c) => c.snippets),
  a("langs-8", "Polyglot", "Type code in all eight languages.", "Braces", "gold", "explorer", 8, (c) => c.languages),
  a("stealth-5", "Ghost in the Wire", "Finish 5 Code Hacker runs without raising the alarm.", "Fingerprint", "gold", "explorer", 5, (c) => n(c, "hack.stealth")),
  a("zen-30", "Stillness", "Spend 30 minutes typing in Zen mode.", "Leaf", "silver", "explorer", 30, (c) => Math.floor(n(c, "zen.ms") / 60_000)),
  a("certificate-1", "Certified", "Earn a mastery certificate.", "Award", "silver", "explorer", 1, (c) => c.certificates),
  a("certificate-5", "Wall of Certificates", "Earn five mastery certificates.", "Award", "platinum", "explorer", 5, (c) => c.certificates),

  // ---------------------------------------------------------------- habit (never punished: these only ever go up)
  a("streak-3", "Three in a Row", "Practise on three practice days in a row.", "Flame", "bronze", "habit", 3, (c) => c.streakBest),
  a("streak-7", "A Full Week", "Reach a streak of 7.", "Flame", "silver", "habit", 7, (c) => c.streakBest),
  a("streak-30", "A Month Strong", "Reach a streak of 30.", "Flame", "gold", "habit", 30, (c) => c.streakBest),
  a("streak-100", "Unbreakable", "Reach a streak of 100.", "Flame", "platinum", "habit", 100, (c) => c.streakBest),
  a("missions-10", "Mission Ready", "Complete 10 daily missions.", "Target", "bronze", "habit", 10, (c) => n(c, "missions.daily")),
  a("missions-100", "Mission Veteran", "Complete 100 daily missions.", "Target", "gold", "habit", 100, (c) => n(c, "missions.daily")),
  a("perfect-7", "Seven Perfect Days", "Finish all of a day's missions on 7 days.", "CalendarDays", "silver", "habit", 7, (c) => c.perfectDays),
  a("weekly-4", "Four Good Weeks", "Complete every weekly quest in 4 weeks.", "CalendarDays", "gold", "habit", 4, (c) => n(c, "missions.weeks")),
  a("night-owl", "Night Owl", "Finish 10 rounds after ten in the evening.", "Moon", "bronze", "habit", 10, (c) => n(c, "night"), true),
  a("early-bird", "Early Bird", "Finish 10 rounds before seven in the morning.", "Sunrise", "bronze", "habit", 10, (c) => n(c, "early"), true),

  // ---------------------------------------------------------------- progress
  a("words-1k", "First Thousand", "Type 1,000 words.", "Type", "bronze", "progress", 1000, (c) => n(c, "words")),
  a("words-10k", "Ten Thousand Words", "Type 10,000 words.", "Type", "silver", "progress", 10_000, (c) => n(c, "words")),
  a("words-100k", "A Novel's Worth", "Type 100,000 words.", "ScrollText", "platinum", "progress", 100_000, (c) => n(c, "words")),
  a("hours-1", "First Hour", "Practise for an hour in total.", "Hourglass", "bronze", "progress", 60, (c) => Math.floor(n(c, "ms") / 60_000)),
  a("hours-10", "Ten Hours In", "Practise for ten hours in total.", "Hourglass", "gold", "progress", 600, (c) => Math.floor(n(c, "ms") / 60_000)),
  a("level-10", "Double Digits", "Reach level 10.", "Medal", "bronze", "progress", 10, (c) => c.level),
  a("level-25", "Seasoned", "Reach level 25.", "Medal", "silver", "progress", 25, (c) => c.level),
  a("level-50", "Veteran", "Reach level 50.", "Medal", "platinum", "progress", 50, (c) => c.level),
  a("rank-3", "Apprentice", "Reach the rank of Typing Apprentice.", "BadgeCheck", "bronze", "progress", 3, (c) => c.rank),
  a("rank-5", "Challenger", "Reach the rank of Speed Challenger.", "BadgeCheck", "silver", "progress", 5, (c) => c.rank),
  a("rank-8", "Master", "Reach the rank of Typing Master.", "BadgeCheck", "gold", "progress", 8, (c) => c.rank),
  a("rank-10", "Legend", "Reach the rank of Typing Legend.", "Crown", "platinum", "progress", 10, (c) => c.rank),
  a("all-modes", "Tried Everything", "Finish a round in every game mode.", "Gamepad2", "silver", "progress", 9, (c) => ["campaign", "race", "defender", "adventure", "speed", "code", "knowledge", "zen", "trainer"].filter((m) => n(c, `rounds.${m}`) > 0).length),
];

const BY_ID = new Map(ACHIEVEMENTS.map((x) => [x.id, x]));
export const achievementById = (id: string) => BY_ID.get(id);

export interface AchievementProgress {
  def: AchievementDef;
  have: number;
  /** 0 to 1. */
  progress: number;
  earnedAt: number | null;
}

/** Achievements whose requirement is now met and that are not yet recorded as earned. */
export function newlyEarned(earned: Record<string, number>, ctx: AchievementContext): AchievementDef[] {
  return ACHIEVEMENTS.filter((d) => !(d.id in earned) && d.have(ctx) >= d.need);
}

export function achievementProgress(earned: Record<string, number>, ctx: AchievementContext): AchievementProgress[] {
  return ACHIEVEMENTS.map((def) => {
    const have = def.have(ctx);
    const at = earned[def.id] ?? null;
    return { def, have, progress: at != null ? 1 : Math.max(0, Math.min(1, have / def.need)), earnedAt: at };
  });
}
