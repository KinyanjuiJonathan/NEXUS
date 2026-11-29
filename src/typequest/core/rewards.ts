/**
 * Everything that can be unlocked: avatars, frames, titles, colour themes,
 * vehicles and their paint and trails, race tracks, Zen places and keyboard
 * skins.
 *
 * Items are cosmetic and are obtained in exactly two ways: bought with coins
 * earned by playing, or granted for an achievement in the game (a level, a
 * rank, a boss, a number of stars). Nothing is sold for money, nothing is
 * random, and no item makes typing easier.
 */

export type ItemKind = "avatar" | "color" | "frame" | "title" | "theme" | "vehicle" | "paint" | "trail" | "track" | "zen" | "keyboard";
export type Rarity = "common" | "rare" | "epic" | "legendary";

export interface Unlock {
  level?: number;
  rank?: number;
  /** Beat the boss of this world. */
  boss?: number;
  /** Campaign stars in total. */
  stars?: number;
  achievement?: string;
}

export interface ItemDef {
  id: string;
  kind: ItemKind;
  name: string;
  text: string;
  rarity: Rarity;
  /** Coins. Items without a price are granted by `unlock`, or owned from the start. */
  price?: number;
  unlock?: Unlock;
  /** Owned from the start. */
  starter?: boolean;
  /** What the renderers need: an icon name, colours, a shape. */
  data: Record<string, string | number>;
}

export const KIND_NAME: Record<ItemKind, string> = {
  avatar: "Avatars",
  color: "Avatar colours",
  frame: "Frames",
  title: "Titles",
  theme: "Themes",
  vehicle: "Vehicles",
  paint: "Paint",
  trail: "Nitro trails",
  track: "Race tracks",
  zen: "Zen places",
  keyboard: "Keyboard skins",
};

export const RARITY_COLOR: Record<Rarity, string> = { common: "#94a3b8", rare: "#38bdf8", epic: "#c084fc", legendary: "#fbbf24" };

const item = (kind: ItemKind, id: string, name: string, text: string, rarity: Rarity, how: number | Unlock | "starter", data: ItemDef["data"]): ItemDef => ({
  id: `${kind}:${id}`,
  kind,
  name,
  text,
  rarity,
  ...(how === "starter" ? { starter: true } : typeof how === "number" ? { price: how } : { unlock: how }),
  data,
});

export const ITEMS: ItemDef[] = [
  // ---------------------------------------------------------------- avatars (an emblem inside the frame)
  item("avatar", "user", "Typist", "Where everyone begins.", "common", "starter", { icon: "UserRound" }),
  item("avatar", "keyboard", "Keycap", "For those who love the tool.", "common", "starter", { icon: "Keyboard" }),
  item("avatar", "zap", "Spark", "Quick off the mark.", "common", 120, { icon: "Zap" }),
  item("avatar", "leaf", "Leaf", "Calm and steady.", "common", 120, { icon: "Leaf" }),
  item("avatar", "cat", "Cat", "Light on its feet.", "common", 160, { icon: "Cat" }),
  item("avatar", "bird", "Bird", "Never looks down.", "common", 160, { icon: "Bird" }),
  item("avatar", "rocket", "Rocket", "Only one direction.", "rare", 260, { icon: "Rocket" }),
  item("avatar", "ghost", "Ghost", "Leaves no mistakes behind.", "rare", 260, { icon: "Ghost" }),
  item("avatar", "bot", "Robot", "Types like a machine.", "rare", 300, { icon: "Bot" }),
  item("avatar", "compass", "Compass", "Finds every key.", "rare", { level: 5 }, { icon: "Compass" }),
  item("avatar", "flame", "Flame", "On a hot streak.", "rare", { achievement: "streak-7" }, { icon: "Flame" }),
  item("avatar", "feather", "Quill", "A way with words.", "rare", { boss: 3 }, { icon: "Feather" }),
  item("avatar", "brain", "Mind", "Knows a thing or two.", "epic", { achievement: "facts-100" }, { icon: "Brain" }),
  item("avatar", "atom", "Atom", "Small, exact, powerful.", "epic", { level: 20 }, { icon: "Atom" }),
  item("avatar", "swords", "Duelist", "Bosses beware.", "epic", { boss: 5 }, { icon: "Swords" }),
  item("avatar", "skull", "Phantom", "Precision that haunts.", "epic", { boss: 7 }, { icon: "Skull" }),
  item("avatar", "gem", "Gem", "Flawless.", "epic", { achievement: "flawless-25" }, { icon: "Gem" }),
  item("avatar", "telescope", "Stargazer", "Eyes on the screen, always.", "epic", 650, { icon: "Telescope" }),
  item("avatar", "crown", "Crown", "Rules the keyboard.", "legendary", { boss: 8 }, { icon: "Crown" }),
  item("avatar", "trophy", "Champion", "Top of every ladder.", "legendary", { rank: 9 }, { icon: "Trophy" }),

  // ---------------------------------------------------------------- avatar colours
  item("color", "nexus", "Nexus", "Cyan into violet.", "common", "starter", { a: "#22d3ee", b: "#8b5cf6" }),
  item("color", "ember", "Ember", "Orange into rose.", "common", 100, { a: "#fb923c", b: "#f43f5e" }),
  item("color", "lime", "Lime", "Green into teal.", "common", 100, { a: "#a3e635", b: "#14b8a6" }),
  item("color", "ice", "Ice", "White into sky.", "common", 100, { a: "#e0f2fe", b: "#38bdf8" }),
  item("color", "sunset", "Sunset", "Magenta into amber.", "rare", 220, { a: "#ec4899", b: "#fbbf24" }),
  item("color", "ocean", "Ocean", "Deep blue into aqua.", "rare", 220, { a: "#1d4ed8", b: "#2dd4bf" }),
  item("color", "phantom", "Phantom", "Violet into midnight.", "rare", { level: 10 }, { a: "#a855f7", b: "#1e1b4b" }),
  item("color", "ruby", "Ruby", "Crimson into wine.", "epic", { rank: 6 }, { a: "#ef4444", b: "#7f1d1d" }),
  item("color", "gold", "Gold", "For the very best.", "legendary", { rank: 8 }, { a: "#fde68a", b: "#d97706" }),

  // ---------------------------------------------------------------- frames
  item("frame", "ring", "Ring", "Simple and clean.", "common", "starter", { shape: "circle" }),
  item("frame", "hex", "Hexagon", "Six sides, no weak one.", "common", 150, { shape: "hex" }),
  item("frame", "shield", "Shield", "For those who defend the base.", "rare", { achievement: "wave-10" }, { shape: "shield" }),
  item("frame", "diamond", "Diamond", "Sharp at every corner.", "rare", 320, { shape: "diamond" }),
  item("frame", "circuit", "Circuit", "Etched in the Programming Universe.", "epic", { boss: 6 }, { shape: "circuit" }),
  item("frame", "laurel", "Laurel", "An old sign of mastery.", "epic", { rank: 7 }, { shape: "laurel" }),
  item("frame", "crown", "Crowned", "Only legends wear it.", "legendary", { rank: 10 }, { shape: "crown" }),

  // ---------------------------------------------------------------- titles
  item("title", "newcomer", "Newcomer", "Fresh fingers.", "common", "starter", {}),
  item("title", "home-row", "Home Row Hero", "Opened the first gate.", "common", { boss: 1 }, {}),
  item("title", "ten-fingers", "Ten Fingers", "Every finger pulls its weight.", "common", { boss: 2 }, {}),
  item("title", "wordsmith", "Wordsmith", "Out-typed the Lexicon.", "rare", { boss: 3 }, {}),
  item("title", "editor", "City Editor", "Not a comma out of place.", "rare", { boss: 4 }, {}),
  item("title", "road-captain", "Road Captain", "Left Vanta behind.", "rare", { boss: 5 }, {}),
  item("title", "root", "Root Access", "Cracked the Kernel.", "epic", { boss: 6 }, {}),
  item("title", "sharpshooter", "Sharpshooter", "Satisfied the Perfectionist.", "epic", { boss: 7 }, {}),
  item("title", "master", "Master Typist", "Finished the campaign.", "legendary", { boss: 8 }, {}),
  item("title", "night-owl", "Night Owl", "Practises when the world is quiet.", "rare", { achievement: "night-owl" }, {}),
  item("title", "early-bird", "Early Bird", "First keystrokes of the day.", "rare", { achievement: "early-bird" }, {}),
  item("title", "scholar", "Scholar", "Typed a library of facts.", "epic", { achievement: "facts-all" }, {}),
  item("title", "storyteller", "Storyteller", "Finished every adventure.", "epic", { achievement: "stories-all" }, {}),
  item("title", "polyglot", "Polyglot", "Fluent in eight languages of code.", "epic", { achievement: "langs-8" }, {}),
  item("title", "metronome", "Metronome", "A rhythm you could dance to.", "epic", { achievement: "steady-90" }, {}),
  item("title", "unbreakable", "Unbreakable", "A hundred days and counting.", "legendary", { achievement: "streak-100" }, {}),
  item("title", "legend", "Typing Legend", "The highest rank there is.", "legendary", { rank: 10 }, {}),

  // ---------------------------------------------------------------- themes (the whole game's colours)
  item("theme", "nexus", "Nexus", "The NEXUS colours: cyan and violet on deep blue.", "common", "starter", { a: "#22d3ee", b: "#a78bfa", c: "#38bdf8", bg: "#060812", bg2: "#0c1024" }),
  item("theme", "synthwave", "Synthwave", "Magenta and amber on midnight purple.", "rare", 300, { a: "#f472b6", b: "#fbbf24", c: "#c084fc", bg: "#0d0618", bg2: "#1a0b2e" }),
  item("theme", "phosphor", "Phosphor", "Terminal green with a magenta edge.", "rare", 350, { a: "#4ade80", b: "#e879f9", c: "#22d3ee", bg: "#030806", bg2: "#07130d" }),
  item("theme", "ember", "Ember", "Warm reds and oranges.", "rare", 300, { a: "#fb923c", b: "#f43f5e", c: "#fbbf24", bg: "#0e0606", bg2: "#1c0d0a" }),
  item("theme", "aurora", "Aurora", "Teal and green, like northern lights.", "rare", { level: 8 }, { a: "#2dd4bf", b: "#a3e635", c: "#38bdf8", bg: "#03100f", bg2: "#06201d" }),
  item("theme", "glacier", "Glacier", "Pale blue and white on slate.", "rare", { level: 15 }, { a: "#bae6fd", b: "#818cf8", c: "#f0f9ff", bg: "#080c14", bg2: "#111827" }),
  item("theme", "sakura", "Sakura", "Soft pinks.", "rare", 300, { a: "#f9a8d4", b: "#c4b5fd", c: "#fda4af", bg: "#100810", bg2: "#1d1020" }),
  item("theme", "mono", "Monochrome", "No colour to distract.", "epic", 450, { a: "#e5e7eb", b: "#9ca3af", c: "#f9fafb", bg: "#070707", bg2: "#141414" }),
  item("theme", "royal", "Royal", "Gold on imperial purple.", "epic", { rank: 6 }, { a: "#fbbf24", b: "#a855f7", c: "#fde68a", bg: "#0a0613", bg2: "#170d2b" }),
  item("theme", "void", "Void", "Deep violet, barely lit.", "legendary", { level: 30 }, { a: "#8b5cf6", b: "#ec4899", c: "#6366f1", bg: "#030208", bg2: "#0a0618" }),

  // ---------------------------------------------------------------- vehicles (how the car is drawn; none is faster than another)
  item("vehicle", "coupe", "Stock Coupe", "Reliable, honest, yours.", "common", "starter", { body: 1, wing: 0, width: 1, height: 1, lights: "bar" }),
  item("vehicle", "bolt", "Bolt", "Low and wide.", "rare", 400, { body: 2, wing: 1, width: 1.12, height: 0.86, lights: "twin" }),
  item("vehicle", "titan", "Titan", "A truck with opinions.", "rare", 500, { body: 3, wing: 0, width: 1.05, height: 1.3, lights: "stack" }),
  item("vehicle", "phantom", "Phantom", "You hear it before you see it.", "epic", { level: 12 }, { body: 2, wing: 2, width: 1.16, height: 0.82, lights: "line" }),
  item("vehicle", "comet", "Comet", "Awarded for real speed.", "epic", { achievement: "wpm-60" }, { body: 4, wing: 2, width: 1.08, height: 0.8, lights: "ring" }),
  item("vehicle", "arrow", "Arrow", "Vanta's old chassis.", "epic", { boss: 5 }, { body: 5, wing: 3, width: 1.2, height: 0.72, lights: "twin" }),
  item("vehicle", "specter", "Specter", "For the elite.", "legendary", { rank: 7 }, { body: 4, wing: 3, width: 1.22, height: 0.76, lights: "line" }),
  item("vehicle", "nova", "Nova", "Fifty wins made this.", "legendary", { achievement: "race-wins-50" }, { body: 5, wing: 2, width: 1.18, height: 0.74, lights: "ring" }),

  // ---------------------------------------------------------------- paint
  item("paint", "magenta", "Hot Magenta", "The classic.", "common", "starter", { a: "#f472b6", b: "#7c3aed" }),
  item("paint", "cyan", "Electric Cyan", "Cool and bright.", "common", 120, { a: "#22d3ee", b: "#1d4ed8" }),
  item("paint", "lime", "Acid Lime", "Impossible to miss.", "common", 120, { a: "#a3e635", b: "#15803d" }),
  item("paint", "amber", "Amber", "Sunset in a can.", "common", 120, { a: "#fbbf24", b: "#c2410c" }),
  item("paint", "white", "Pearl White", "Shows every speck. Worth it.", "rare", 240, { a: "#f8fafc", b: "#94a3b8" }),
  item("paint", "crimson", "Crimson", "Fast even when parked.", "rare", 240, { a: "#ef4444", b: "#7f1d1d" }),
  item("paint", "midnight", "Midnight", "Dark, with a violet flake.", "rare", { level: 9 }, { a: "#4c1d95", b: "#0f172a" }),
  item("paint", "chrome", "Chrome", "Reflects the whole road.", "epic", 700, { a: "#e2e8f0", b: "#475569" }),
  item("paint", "gold", "Gold Leaf", "Every star of the Speed Highway.", "legendary", { achievement: "highway-stars" }, { a: "#fde68a", b: "#b45309" }),

  // ---------------------------------------------------------------- nitro trails
  item("trail", "classic", "Classic Flame", "Orange and loud.", "common", "starter", { a: "#fb923c", b: "#fde047" }),
  item("trail", "ion", "Ion", "Cold blue plasma.", "rare", 260, { a: "#22d3ee", b: "#e0f2fe" }),
  item("trail", "toxic", "Toxic", "Green and slightly worrying.", "rare", 260, { a: "#84cc16", b: "#ecfccb" }),
  item("trail", "stardust", "Stardust", "Leaves the night behind it.", "epic", { level: 18 }, { a: "#c084fc", b: "#fdf4ff" }),
  item("trail", "prism", "Prism", "Every colour at once.", "legendary", { achievement: "nitro-100" }, { a: "#f472b6", b: "#22d3ee" }),

  // ---------------------------------------------------------------- race tracks
  item("track", "neon-coast", "Neon Coast", "Palms, a setting sun and an empty road.", "common", "starter", { sky1: "#1e1b4b", sky2: "#be185d", sun: "#fda4af", grid: "#f472b6", road: "#1e1b3a", rail: "#f0abfc", scenery: "palms" }),
  item("track", "midnight-city", "Midnight City", "Towers of light on both sides.", "rare", { level: 4 }, { sky1: "#020617", sky2: "#1e3a8a", sun: "#93c5fd", grid: "#38bdf8", road: "#0b1020", rail: "#7dd3fc", scenery: "towers" }),
  item("track", "crystal-canyon", "Crystal Canyon", "Glowing rock under a green sky.", "rare", 450, { sky1: "#022c22", sky2: "#0f766e", sun: "#99f6e4", grid: "#2dd4bf", road: "#06201d", rail: "#5eead4", scenery: "crystals" }),
  item("track", "solar-flats", "Solar Flats", "Salt, heat and a huge sun.", "epic", { level: 16 }, { sky1: "#451a03", sky2: "#ea580c", sun: "#fef08a", grid: "#fb923c", road: "#2a1206", rail: "#fdba74", scenery: "pylons" }),
  item("track", "aurora-ridge", "Aurora Ridge", "A mountain road under the lights.", "epic", { boss: 5 }, { sky1: "#020617", sky2: "#134e4a", sun: "#a7f3d0", grid: "#34d399", road: "#07141a", rail: "#6ee7b7", scenery: "pines" }),
  item("track", "deep-orbit", "Deep Orbit", "A ring road around a dead star.", "legendary", { rank: 6 }, { sky1: "#000000", sky2: "#3b0764", sun: "#e9d5ff", grid: "#a855f7", road: "#0a0514", rail: "#d8b4fe", scenery: "stars" }),

  // ---------------------------------------------------------------- Zen places
  item("zen", "dusk", "Dusk", "Slow light at the end of a day.", "common", "starter", { a: "#1e1b4b", b: "#9d174d", fx: "motes" }),
  item("zen", "rain", "Rain", "Rain on a window you are behind.", "common", 200, { a: "#0f172a", b: "#334155", fx: "rain" }),
  item("zen", "forest", "Forest", "Fireflies between the trees.", "rare", { level: 6 }, { a: "#052e16", b: "#14532d", fx: "fireflies" }),
  item("zen", "ocean", "Ocean", "A slow swell, far from land.", "rare", 300, { a: "#082f49", b: "#0e7490", fx: "waves" }),
  item("zen", "snow", "Snow", "First snow, no wind.", "rare", 300, { a: "#0f172a", b: "#475569", fx: "snow" }),
  item("zen", "stars", "Stars", "A clear sky, turning.", "epic", { level: 14 }, { a: "#020617", b: "#1e1b4b", fx: "stars" }),
  item("zen", "aurora", "Aurora", "Half an hour of calm earns it.", "epic", { achievement: "zen-30" }, { a: "#022c22", b: "#312e81", fx: "aurora" }),

  // ---------------------------------------------------------------- keyboard skins
  item("keyboard", "classic", "Classic", "Dark keys, finger colours.", "common", "starter", { style: "classic" }),
  item("keyboard", "neon", "Neon", "Outlined in light.", "common", 250, { style: "neon" }),
  item("keyboard", "paper", "Paper", "Light keys, dark legends.", "common", 250, { style: "paper" }),
  item("keyboard", "carbon", "Carbon", "Flat and matte.", "rare", { level: 10 }, { style: "carbon" }),
  item("keyboard", "ghost", "Ghost", "Outlines only: for those who hardly need it.", "epic", { rank: 5 }, { style: "ghost" }),
];

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

export const itemById = (id: string) => BY_ID.get(id);
export const itemsOf = (kind: ItemKind) => ITEMS.filter((i) => i.kind === kind);
export const STARTER_ITEMS = ITEMS.filter((i) => i.starter).map((i) => i.id);

/** What deciding an unlock needs to know. */
export interface UnlockContext {
  level: number;
  rank: number;
  /** Worlds whose boss is beaten. */
  bosses: number[];
  stars: number;
  achievements: string[];
}

export function unlockMet(u: Unlock, ctx: UnlockContext): boolean {
  if (u.level != null && ctx.level < u.level) return false;
  if (u.rank != null && ctx.rank < u.rank) return false;
  if (u.boss != null && !ctx.bosses.includes(u.boss)) return false;
  if (u.stars != null && ctx.stars < u.stars) return false;
  if (u.achievement != null && !ctx.achievements.includes(u.achievement)) return false;
  return true;
}

/** How an item is obtained, in words. */
export function unlockText(i: ItemDef): string {
  if (i.starter) return "Yours from the start";
  if (i.price != null) return `${i.price} coins`;
  const u = i.unlock ?? {};
  if (u.level != null) return `Reach level ${u.level}`;
  if (u.rank != null) return `Reach rank ${u.rank}`;
  if (u.boss != null) return `Beat the boss of world ${u.boss}`;
  if (u.stars != null) return `Collect ${u.stars} campaign stars`;
  if (u.achievement != null) return "Earn its achievement";
  return "";
}

/** Items whose condition is now met and that are not owned yet: they are handed over straight away. */
export function newlyUnlocked(owned: string[], ctx: UnlockContext): ItemDef[] {
  const have = new Set(owned);
  return ITEMS.filter((i) => i.unlock && !have.has(i.id) && unlockMet(i.unlock, ctx));
}
