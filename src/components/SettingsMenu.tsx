import { useState } from "react";
import { Bell, Brain, ChevronDown, ChevronRight, Clock, Database, Keyboard, LayoutGrid, PanelTop, Search, SlidersHorizontal } from "lucide-react";
import type { Settings } from "@/data/types";
import { SETTINGS_GROUPS, findTopics, type SettingsTopic } from "@/lib/settingsTopics";
import { Card, Input, cx } from "./ui";

const ICONS: Record<string, typeof Bell> = { general: SlidersHorizontal, time: Clock, alerts: Bell, overlay: PanelTop, typing: Keyboard, ai: Brain, data: Database };

/** The menu beside a topic: groups, each opening into its topics. */
export function SettingsMenu({ topic, onOpen }: { topic: SettingsTopic | null; onOpen: (t: SettingsTopic | null) => void }) {
  const current = SETTINGS_GROUPS.find((g) => g.topics.some((t) => t.id === topic))?.id ?? null;
  // the group of the open topic is always open; others open on request
  const [extra, setExtra] = useState<string | null>(null);
  return (
    <nav aria-label="Settings menu" className="lg:w-[220px] shrink-0 flex flex-col gap-0.5 lg:sticky lg:top-0 lg:self-start">
      <button type="button" aria-current={topic === null ? "page" : undefined} onClick={() => onOpen(null)} className={cx("flex items-center gap-2.5 h-9 px-3 rounded-xl text-sm", topic === null ? "bg-hover text-fg border border-line" : "text-muted hover:text-fg hover:bg-hover")}>
        <LayoutGrid size={15} /> All settings
      </button>
      {SETTINGS_GROUPS.map((g) => {
        const Icon = ICONS[g.id];
        const open = g.id === current || g.id === extra;
        return (
          <div key={g.id}>
            <button type="button" aria-expanded={open} onClick={() => setExtra(extra === g.id ? null : g.id)} className={cx("w-full flex items-center gap-2.5 h-9 px-3 rounded-xl text-sm hover:bg-hover", g.id === current ? "text-fg font-medium" : "text-muted hover:text-fg")}>
              <Icon size={15} className={cx(g.id === current && "text-accent")} /> {g.label}
              <ChevronDown size={14} className={cx("ml-auto transition-transform", !open && "-rotate-90")} />
            </button>
            {open && (
              <div className="ml-[18px] pl-3 border-l border-line flex flex-col gap-0.5 my-0.5">
                {g.topics.map((t) => (
                  <button key={t.id} type="button" aria-current={t.id === topic ? "page" : undefined} onClick={() => onOpen(t.id)} className={cx("text-left h-8 px-2.5 rounded-lg text-[13px]", t.id === topic ? "bg-[color-mix(in_oklab,var(--accent)_12%,transparent)] text-accent font-medium" : "text-muted hover:text-fg hover:bg-hover")}>{t.label}</button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

/** The first page of Settings: every topic at a glance, with how it is set now. */
export function SettingsOverview({ settings, onOpen }: { settings: Settings; onOpen: (t: SettingsTopic) => void }) {
  const [q, setQ] = useState("");
  const groups = findTopics(q);
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="font-display text-2xl font-semibold">Settings</h1>
          <p className="text-sm text-muted">Choose a topic. Changes save automatically.</p>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input className="!w-64 !pl-9" placeholder="Find a setting" aria-label="Find a setting" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && groups[0] && onOpen(groups[0].topics[0].id)} />
        </div>
      </div>
      {groups.length === 0 && <p className="text-sm text-muted">Nothing matches “{q}”.</p>}
      <div className="grid md:grid-cols-2 gap-4 items-start">
        {groups.map((g) => {
          const Icon = ICONS[g.id];
          return (
            <Card key={g.id}>
              <div className="flex items-center gap-2 px-4 pt-4 pb-1 text-sm font-semibold"><Icon size={15} className="text-accent" /> {g.label}</div>
              <div className="px-2 pb-2">
                {g.topics.map((t) => (
                  <button key={t.id} type="button" onClick={() => onOpen(t.id)} className="w-full flex items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-hover">
                    <span className="min-w-0 flex-1"><span className="block text-sm">{t.label}</span><span className="block text-xs text-muted truncate">{t.now(settings)}</span></span>
                    <ChevronRight size={15} className="text-muted shrink-0" />
                  </button>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
