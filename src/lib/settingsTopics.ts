import type { Settings } from "@/data/types";

/** The Settings topics, in groups: the menu, its sub-menus, and what each says about itself. 1.1.63. */
export type SettingsTopic =
  | "appearance" | "ambient" | "startup"
  | "zones" | "workclock" | "smart" | "planning"
  | "reminders" | "focus"
  | "overlay" | "shortcuts" | "keys"
  | "typer" | "voice" | "typequest"
  | "linkchat" | "ai"
  | "data" | "about";

export interface TopicInfo {
  id: SettingsTopic;
  label: string;
  /** Other words people look for it by. */
  words: string;
  /** How it is set now, in a few words. */
  now(s: Settings): string;
}
export interface TopicGroup {
  id: string;
  label: string;
  topics: TopicInfo[];
}

const on = (v: boolean) => (v ? "On" : "Off");
const city = (z: string) => (z.split("/").pop() ?? z).replace(/_/g, " ");
const keys = (k: string) => k.replace("CommandOrControl", "Ctrl") || "not set";

export const SETTINGS_GROUPS: TopicGroup[] = [
  {
    id: "general",
    label: "General",
    topics: [
      { id: "appearance", label: "Appearance", words: "theme dark light 12 24 hour full screen motion animation", now: (s) => `${{ dark: "Dark", light: "Light", system: "Follows Windows" }[s.theme] ?? s.theme}, ${s.hour12 ? "12" : "24"}-hour clock` },
      { id: "ambient", label: "Wallpaper effect", words: "ambient idle pages screensaver", now: (s) => (s.ambient.enabled ? `After ${s.ambient.idleMin} min` : "Off") },
      { id: "startup", label: "Startup, tray & sleep", words: "start with windows autostart minimise close tray sleep power save battery charge away", now: (s) => (s.sleepWhenAway.enabled ? `Sleeps after ${s.sleepWhenAway.minutes} min away` : "Starting with Windows, closing to the tray") },
    ],
  },
  {
    id: "time",
    label: "Time & planning",
    topics: [
      { id: "zones", label: "Time zones & hours", words: "kenya texas zone working hours days buffer", now: (s) => `${city(s.homeZone)}, with ${city(s.texasZone)}` },
      { id: "workclock", label: "Work clock", words: "computer idle time pause resume inactivity clock in away", now: () => "When the clock pauses and resumes" },
      { id: "smart", label: "Smart Scheduling", words: "reschedule archive postponed overdue fixed queue work order automatic stale", now: (s) => (s.smartEnabled ? `On, archives after ${s.archiveRules.enabled ? `${s.archiveRules.postponed} postponements` : "never"}` : "Off") },
      { id: "planning", label: "Auto-placement", words: "auto plan place new tasks free time buffer", now: () => "Fitting new tasks into free time" },
    ],
  },
  {
    id: "alerts",
    label: "Reminders & focus",
    topics: [
      { id: "reminders", label: "Reminders", words: "notification sound chime snooze alert", now: (s) => `Snooze ${s.snoozeMinutes} min` },
      { id: "focus", label: "Focus timer", words: "pomodoro break length session", now: (s) => `${s.pomodoroFocusMin} min sessions` },
    ],
  },
  {
    id: "overlay",
    label: "Overlay & shortcuts",
    topics: [
      { id: "overlay", label: "Floating overlay", words: "click-through click through opacity pin fps cpu performance graph", now: (s) => `${Math.round(s.overlayOpacity * 100)}% solid, click-through ${s.overlayAllowClickThrough ? "allowed" : "not allowed"}` },
      { id: "shortcuts", label: "Global shortcuts", words: "keyboard keys hotkey", now: (s) => `Overlay: ${keys(s.shortcuts.toggleOverlay)}` },
      { id: "keys", label: "Keyboard reference", words: "keys list help", now: () => "Every key inside NEXUS" },
    ],
  },
  {
    id: "typing",
    label: "Typing & voice",
    topics: [
      { id: "typer", label: "Auto Typer", words: "typing speed leave screen idle", now: () => "How its screen behaves" },
      { id: "voice", label: "Voice input", words: "microphone speech dictation language", now: () => "Microphone, engine and language" },
      { id: "typequest", label: "TypeQuest", words: "typing game suggest", now: () => "The typing game" },
    ],
  },
  {
    id: "ai",
    label: "AI & chats",
    topics: [
      { id: "linkchat", label: "Linked chats", words: "openai gpt chatgpt api key", now: () => "Your OpenAI key" },
      { id: "ai", label: "AI assistant", words: "claude anthropic key model consent", now: (s) => on(s.aiEnabled) },
    ],
  },
  {
    id: "data",
    label: "Data & about",
    topics: [
      { id: "data", label: "Backup & privacy", words: "export import restore database json delete", now: () => "Back up, restore, export" },
      { id: "about", label: "About & updates", words: "version release control test builds update users count feedback changelog approve", now: (s) => `Updates ${s.updateAuto ? "install by themselves" : "only when you ask"}` },
    ],
  },
];

export const TOPICS = SETTINGS_GROUPS.flatMap((g) => g.topics);

/** The groups with only the topics that match what was typed; everything when nothing was. */
export function findTopics(query: string): TopicGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return SETTINGS_GROUPS;
  return SETTINGS_GROUPS.map((g) => ({ ...g, topics: g.topics.filter((t) => words.every((w) => `${g.label} ${t.label} ${t.words}`.toLowerCase().includes(w))) })).filter((g) => g.topics.length);
}
