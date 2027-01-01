import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { Flame, Gamepad2, Keyboard, Map as MapIcon, Play, Timer } from "lucide-react";
import { Button, Card, CardHeader, ProgressRing } from "@/components/ui";
import { useNexus } from "@/store";
import { nextLevel, worldOf } from "./core/campaign";
import { levelInfo, streakView } from "./core/progression";
import { rankDef } from "./core/ranks";
import { launchTypeQuest, useTypeQuest } from "./nexus";
import { momentAt } from "./time";

/**
 * TypeQuest on the NEXUS dashboard: today's practice, where the player
 * stands, and the buttons that open the game. The game runs in its own
 * window; this card only reads what it saved.
 */

export function TypeQuestCard() {
  const { loaded, state, days, window: win } = useTypeQuest(useShallow((s) => ({ loaded: s.loaded, state: s.state, days: s.days, window: s.window })));
  const { homeZone, shortcut } = useNexus((s) => ({ homeZone: s.settings.homeZone, shortcut: s.settings.shortcuts.toggleTypeQuest }));
  const view = useMemo(() => {
    if (!state || !state.profile.onboarded) return null;
    const day = momentAt(Date.now(), homeZone).day;
    const today = days.find((d) => d.day === day);
    const minutes = (today?.durationMs ?? 0) / 60_000;
    const goal = state.settings.dailyGoalMin;
    const next = nextLevel(state.campaign);
    return {
      level: levelInfo(state.profile.xp).level,
      rank: rankDef(state.profile.rank),
      name: state.profile.name,
      minutes,
      goal,
      best: today?.bestWpm ?? 0,
      accuracy: today?.keystrokes ? today.accuracy : null,
      streak: streakView(state.profile.streak, day, state.settings.practiceDays),
      missions: { done: state.missions.day === day ? state.missions.daily.filter((m) => m.doneAt != null).length : 0, total: state.missions.day === day ? state.missions.daily.length : 0 },
      next: next ? `${worldOf(next).name} · ${next.boss ? `Boss: ${next.boss.name}` : next.title}` : null,
      resume: state.resume?.label ?? null,
    };
  }, [state, days, homeZone]);
  const keys = shortcut.replace("CommandOrControl", "Ctrl").replace(/\+/g, " + ");

  if (!loaded) return null;

  if (!view) {
    return (
      <Card>
        <CardHeader title="TypeQuest" subtitle="Touch typing, as a game" icon={<Gamepad2 size={16} />} />
        <div className="px-5 flex flex-wrap items-center gap-4">
          <p className="text-sm text-muted flex-1 min-w-[240px]">
            Learn to type quickly and accurately without looking at the keyboard: races, a space defence, stories, code hacking and a campaign of eight worlds. It opens in its own window and never gets in the way of your work.
          </p>
          <Button variant="primary" icon={<Play size={15} />} onClick={() => launchTypeQuest()}>
            Play TypeQuest
          </Button>
        </div>
        <p className="px-5 pb-4 text-xs text-muted mt-3">Shortcut: {keys}. Time in the game counts as a break, not as work.</p>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title="TypeQuest"
        subtitle={`${view.name || "Typist"} · Level ${view.level} · ${view.rank.name}`}
        icon={<Keyboard size={16} />}
        right={
          <Button size="sm" variant="primary" icon={<Play size={14} />} onClick={() => launchTypeQuest()}>
            {win.open ? "Show" : "Play"}
          </Button>
        }
      />
      <div className="px-5 flex flex-wrap items-center gap-x-6 gap-y-4">
        <ProgressRing value={Math.min(1, view.minutes / Math.max(1, view.goal))} size={72} stroke={7} gradientId="tq-goal">
          <div className="text-center leading-none">
            <div className="text-lg font-semibold tabular">{Math.floor(view.minutes)}</div>
            <div className="text-[10px] text-muted mt-0.5">of {view.goal} min</div>
          </div>
        </ProgressRing>
        <div className="grid grid-cols-4 gap-x-6 gap-y-1 flex-1 min-w-[280px]">
          {(
            [
              ["Best today", view.best ? `${Math.round(view.best)}` : "–", "WPM"],
              ["Accuracy", view.accuracy != null ? view.accuracy.toFixed(1) : "–", "%"],
              ["Missions", `${view.missions.done}/${view.missions.total || 3}`, "today"],
              ["Streak", `${view.streak.count}`, view.streak.count === 1 ? "day" : "days"],
            ] as const
          ).map(([label, value, unit]) => (
            <div key={label}>
              <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
              <div className="text-xl font-semibold tabular mt-0.5 flex items-baseline gap-1">
                {label === "Streak" && view.streak.count > 0 && <Flame size={14} className="text-warning self-center" />}
                {value}
                <span className="text-[11px] font-normal text-muted">{unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="px-5 pb-4 flex flex-wrap items-center gap-2 mt-4">
        {view.resume && (
          <Button size="sm" variant="soft" icon={<Play size={14} />} onClick={() => launchTypeQuest("resume")} title={view.resume}>
            Carry on where you stopped
          </Button>
        )}
        <Button size="sm" variant="soft" icon={<MapIcon size={14} />} onClick={() => launchTypeQuest("continue")} title={view.next ?? undefined}>
          Continue campaign
        </Button>
        <Button size="sm" variant="soft" icon={<Timer size={14} />} onClick={() => launchTypeQuest("break:auto:5")}>
          5-minute break
        </Button>
        <Button size="sm" variant="ghost" onClick={() => launchTypeQuest("break:auto:1")}>
          1 minute
        </Button>
        <span className="text-xs text-muted ml-auto truncate">{view.next ? `Next: ${view.next}` : "Every mission has a star"} · {keys}</span>
      </div>
    </Card>
  );
}
