import {
  Activity, Atom, Award, BadgeCheck, Bird, Bomb, BookOpen, Bot, Braces, Brain, CalendarDays, Car, CaseSensitive, Castle, Cat, CircleCheck, Circle, CodeXml, Coins, Compass, Crosshair, Crown,
  Dumbbell, Feather, Fingerprint, Flag, Flame, Gamepad2, Gauge, Gem, Ghost, Globe, GraduationCap, Hand, Hash, Hourglass, Infinity as InfinityIcon, Keyboard, Leaf, Library, Lightbulb, Map as MapIcon,
  Medal, Moon, Rocket, Route, ScrollText, Shield, ShieldCheck, Shuffle, Skull, Sparkles, Star, Sunrise, Swords, Target, Telescope, Terminal, Timer, Trophy, Type, UserRound, Zap,
  type LucideIcon,
} from "lucide-react";
import type { ModeId } from "../types";

/** Icons that are named in the game's data (achievements, items, drills, breaks). */
const ICONS: Record<string, LucideIcon> = {
  Activity, Atom, Award, BadgeCheck, Bird, Bomb, BookOpen, Bot, Braces, Brain, CalendarDays, Car, CaseSensitive, Castle, Cat, CircleCheck, CodeXml, Coins, Compass, Crosshair, Crown,
  Dumbbell, Feather, Fingerprint, Flag, Flame, Gamepad2, Gauge, Gem, Ghost, Globe, GraduationCap, Hand, Hash, Hourglass, Infinity: InfinityIcon, Keyboard, Leaf, Library, Lightbulb, Map: MapIcon,
  Medal, Moon, Rocket, Route, ScrollText, Shield, ShieldCheck, Shuffle, Skull, Sparkles, Star, Sunrise, Swords, Target, Telescope, Terminal, Timer, Trophy, Type, UserRound, Zap,
};

export function Icon({ name, size = 16, className, strokeWidth }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  const C = ICONS[name] ?? Circle;
  return <C size={size} className={className} strokeWidth={strokeWidth} aria-hidden />;
}

export const hasIcon = (name: string) => name in ICONS;

export const MODE_ICON: Record<ModeId, string> = { campaign: "Map", race: "Car", defender: "Shield", adventure: "BookOpen", speed: "Gauge", code: "Terminal", knowledge: "Lightbulb", zen: "Leaf", trainer: "Dumbbell", cert: "Award" };
export const MODE_COLOR: Record<ModeId, string> = { campaign: "#fbbf24", race: "#f472b6", defender: "#a78bfa", adventure: "#fb923c", speed: "#22d3ee", code: "#4ade80", knowledge: "#38bdf8", zen: "#2dd4bf", trainer: "#f87171", cert: "#e879f9" };
export const MODE_BLURB: Record<ModeId, string> = {
  campaign: "Eight worlds, fifty-six missions and a boss at the end of each.",
  race: "Type cleanly to accelerate. Chain clean words for nitro.",
  defender: "Words fall towards your base. Type them before they land.",
  adventure: "Stories that move on as you type, with choices to make.",
  speed: "Fifteen seconds to five minutes. How fast are you today?",
  code: "Break into fictional systems by typing real code exactly.",
  knowledge: "Type a fact, keep a fact. Then see what you remember.",
  zen: "No clock, no score. Calm text and quiet scenery.",
  trainer: "Drills built from your own weakest keys.",
  cert: "Timed tests that earn a certificate with your name on it.",
};
