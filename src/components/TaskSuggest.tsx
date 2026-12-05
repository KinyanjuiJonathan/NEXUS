import { useMemo, useState } from "react";
import { Clock, History, ListChecks, Sparkles, TrendingUp, X } from "lucide-react";
import type { Category } from "@/data/types";
import { useNexus } from "@/store";
import { clockOf, suggestTasks, type TaskSuggestion } from "@/lib/taskSuggest";
import { humanDuration } from "@/lib/countdown";
import { CategoryIcon, PRIORITY_META, categoryOf } from "./meta";
import { cx } from "./ui";

/**
 * Suggestions from history for a task title being typed. `onKeyDown` goes on the input:
 * ↑/↓ choose, Tab (or Enter while one is chosen) takes it, Esc hides the list.
 */
export function useTaskSuggestions(text: string, active: boolean) {
  const { tasks, events, zone } = useNexus((s) => ({ tasks: s.tasks, events: s.events, zone: s.settings.homeZone }));
  const [index, setIndex] = useState(-1);
  const [hidden, setHidden] = useState<string | null>(null);
  const items = useMemo(
    () => (active ? suggestTasks(text, tasks, events, { zone, now: Date.now() }) : []),
    [text, tasks, events, zone, active],
  );
  const shown = hidden === text ? [] : items;
  const [lastText, setLastText] = useState(text);
  if (lastText !== text) {
    setLastText(text);
    setIndex(-1);
  }
  const onKeyDown = (e: React.KeyboardEvent, pick: (s: TaskSuggestion) => void) => {
    if (!shown.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex((i) => (i + 1) % shown.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex((i) => (i <= 0 ? shown.length - 1 : i - 1));
    } else if ((e.key === "Tab" && !e.shiftKey && text.trim()) || (e.key === "Enter" && index >= 0)) {
      e.preventDefault();
      pick(shown[Math.max(0, index)]);
      setHidden(shown[Math.max(0, index)].title);
      setIndex(-1);
    } else if (e.key === "Escape" && shown.length) {
      e.preventDefault();
      e.stopPropagation();
      setHidden(text);
    }
  };
  const dismiss = () => setHidden(text);
  return { items: shown, index, setIndex, onKeyDown, dismiss, typed: text.trim().length > 0 };
}

const ago = (ms: number) => {
  const d = Math.floor((Date.now() - ms) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 7 ? `${d} days ago` : d < 30 ? `${Math.round(d / 7)} wk ago` : `${Math.round(d / 30)} mo ago`;
};

/** What the history says about one suggestion, as small chips. */
export function SuggestionFacts({ s, categories, hour12 }: { s: TaskSuggestion; categories: Category[]; hour12: boolean }) {
  const cat = categoryOf(categories, s.categoryId);
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted">
      <span className="inline-flex items-center gap-1" style={{ color: cat.color }}><CategoryIcon icon={cat.icon} size={10} />{cat.name}</span>
      <span style={{ color: PRIORITY_META[s.priority].color }}>{PRIORITY_META[s.priority].label}</span>
      {s.estimateMin != null && (
        <span title={s.measured ? "How long it really took, from your history" : "The estimate you used before"}>
          {s.measured ? "takes you ~" : "~"}{humanDuration(s.estimateMin * 60_000)}
        </span>
      )}
      {s.usualStart != null && <span className="inline-flex items-center gap-1"><Clock size={10} />usually {clockOf(s.usualStart, hour12)}</span>}
      {s.subtasks.length > 0 && <span className="inline-flex items-center gap-1"><ListChecks size={10} />{s.subtasks.length}-step checklist</span>}
      <span className="inline-flex items-center gap-1"><History size={10} />{s.count > 1 ? `${s.count}× · ` : ""}last {ago(s.lastAt)}</span>
    </span>
  );
}

export function SuggestionList({
  items,
  index,
  typed,
  onPick,
  onHover,
  onDismiss,
  className,
}: {
  items: TaskSuggestion[];
  index: number;
  typed: boolean;
  onPick: (s: TaskSuggestion) => void;
  onHover: (i: number) => void;
  onDismiss: () => void;
  className?: string;
}) {
  const { categories, hour12 } = useNexus((s) => ({ categories: s.categories, hour12: s.settings.hour12 }));
  if (!items.length) return null;
  return (
    <div className={cx("rounded-xl border border-line-strong bg-[var(--bg)] shadow-2xl overflow-hidden backdrop-blur-xl", className)} role="listbox" aria-label="Suggestions from your history">
      <div className="flex items-center gap-1.5 px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-muted font-semibold">
        <Sparkles size={11} className="text-accent" />
        {typed ? "From your history" : "Again? Your usual tasks"}
        <span className="ml-auto normal-case tracking-normal font-normal">{typed ? "Tab to use" : "↓ to choose"}</span>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onDismiss} aria-label="Hide suggestions" className="text-muted hover:text-fg"><X size={12} /></button>
      </div>
      {items.map((s, i) => (
        <button
          key={`${s.title}-${i}`}
          type="button"
          role="option"
          aria-selected={i === index}
          // keep the focus in the input
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={() => onHover(i)}
          onClick={() => onPick(s)}
          className={cx("w-full text-left px-3 py-2 flex flex-col gap-0.5 transition bg-surface-2", i === index ? "!bg-hover" : "hover:!bg-hover")}
        >
          <span className="flex items-center gap-2 text-sm text-fg">
            {s.previous && <TrendingUp size={13} className="text-accent shrink-0" aria-label="Next in the series" />}
            <span className="truncate font-medium">{s.title}</span>
            {s.previous && <span className="text-[11px] text-muted truncate">after “{s.previous}”</span>}
            {s.reason && !s.previous && <span className="ml-auto shrink-0 text-[10px] text-accent">{s.reason}</span>}
          </span>
          <SuggestionFacts s={s} categories={categories} hour12={hour12} />
        </button>
      ))}
    </div>
  );
}
