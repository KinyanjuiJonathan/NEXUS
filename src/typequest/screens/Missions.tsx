import { useMemo } from "react";
import { ArrowRight, CalendarCheck, Check, Flame, Gift, Moon } from "lucide-react";
import { DAILY_BONUS, WEEKLY_BONUS, missionMode, missionModeName, missionProgressText } from "../core/missions";
import { seasonDue, seasonOf } from "../core/plans";
import { MAX_REST, REST_EVERY } from "../core/progression";
import { game, useGame, useToday } from "../store";
import { dayLabel } from "../time";
import type { Mission } from "../types";
import { Bar, Btn, Chip, Choice, CoinCount, Panel, Ring, SectionTitle, cx } from "../ui/kit";

/** Today's and this week's missions, the monthly season, and the goals they are sized by. */

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function MissionRow({ m }: { m: Mission }) {
  const done = m.doneAt != null;
  const mode = missionMode(m);
  return (
    <li className="tq-well px-4 py-3 flex items-center gap-3">
      <span className="h-9 w-9 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: done ? "#04121a" : "var(--tq-a)", background: done ? "var(--tq-ok)" : "color-mix(in oklab, var(--tq-a) 13%, transparent)" }}>
        {done ? <Check size={18} /> : <CalendarCheck size={17} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className={cx("tq-display font-semibold text-[14px] truncate", done && "tq-dim")}>{m.title}</span>
          <span className="tq-num text-[12px] whitespace-nowrap" style={{ color: done ? "var(--tq-ok)" : "var(--tq-dim)" }}>{missionProgressText(m)}</span>
        </div>
        <p className="text-[12.5px] tq-dim">{m.text}</p>
        <Bar value={m.progress / m.target} height={5} className="mt-2" tone={done ? "#34d399" : undefined} tone2={done ? "#34d399" : undefined} />
        <div className="flex items-center gap-3 mt-2 text-[11.5px]">
          <span className="tq-num font-semibold" style={{ color: "var(--tq-a)" }}>+{m.xp} XP</span>
          <CoinCount n={m.coins} size={12} className="text-[11.5px]" />
          <span className="tq-dim">{missionModeName(m)}</span>
        </div>
      </div>
      {!done && (
        <Btn size="sm" icon={<ArrowRight size={14} />} onClick={() => (mode === "campaign" ? game().go({ name: "campaign" }) : mode ? game().go({ name: "setup", mode }) : game().go({ name: "modes" }))}>
          Go
        </Btn>
      )}
    </li>
  );
}

export function Missions() {
  const state = useGame((s) => s.state);
  const days = useGame((s) => s.days);
  const today = useToday();
  const { missions, settings, inventory, profile } = state;
  const season = useMemo(() => seasonOf(today.day, days, inventory, settings.dailyGoalMin, settings.practiceDays.length), [today.day, days, inventory, settings.dailyGoalMin, settings.practiceDays.length]);
  const due = seasonDue(season);
  const g = game();
  const togglePractice = (d: number) => {
    const has = settings.practiceDays.includes(d);
    const next = has ? settings.practiceDays.filter((x) => x !== d) : [...settings.practiceDays, d].sort((a, b) => a - b);
    if (next.length) void g.setSettings({ practiceDays: next });
  };

  return (
    <div className="tq-page tq-enter">
      <div className="grid grid-cols-12 gap-4">
        <Panel className="col-span-12 lg:col-span-7 p-5">
          <SectionTitle icon="Target" title="Daily missions" sub={`${dayLabel(missions.day || today.day, "long")} · made from how you typed lately`} right={<Chip tone={missions.dailyBonus ? "var(--tq-ok)" : "var(--tq-gold)"} icon={<Gift size={12} />}>{missions.dailyBonus ? "Bonus collected" : `All three: +${DAILY_BONUS.xp} XP, +${DAILY_BONUS.coins} coins`}</Chip>} />
          <ul className="space-y-2.5">
            {missions.daily.map((m) => <MissionRow key={m.id} m={m} />)}
            {!missions.daily.length && <li className="text-sm tq-dim">Today's missions appear with your first round.</li>}
          </ul>
          <p className="text-[11.5px] tq-dim mt-3">Missions reward typing well: accuracy, clean streaks, new records. Unfinished missions simply expire. Nothing is ever taken away.</p>

          <div className="mt-6">
            <SectionTitle icon="CalendarDays" title="Weekly missions" sub={`Week ${missions.week.slice(-2)} · bigger goals, bigger rewards`} right={<Chip tone={missions.weeklyBonus ? "var(--tq-ok)" : "var(--tq-gold)"} icon={<Gift size={12} />}>{missions.weeklyBonus ? "Bonus collected" : `All of them: +${WEEKLY_BONUS.xp} XP, +${WEEKLY_BONUS.coins} coins`}</Chip>} />
            <ul className="space-y-2.5">
              {missions.weekly.map((m) => <MissionRow key={m.id} m={m} />)}
            </ul>
          </div>
        </Panel>

        <div className="col-span-12 lg:col-span-5 flex flex-col gap-4">
          <Panel className="p-5">
            <SectionTitle icon="Gauge" title="Your daily goal" sub="Set it around your working day" />
            <div className="flex items-center gap-5">
              <Ring id="missions-goal" value={today.goalProgress} size={92} stroke={8}>
                <div className="text-center leading-none">
                  <div className="tq-num text-[22px] font-bold">{Math.floor(today.minutes)}</div>
                  <div className="text-[10px] tq-dim mt-1">of {today.goal} min</div>
                </div>
              </Ring>
              <div className="flex-1 min-w-0">
                <div className="tq-label mb-1.5">Minutes a day</div>
                <Choice size="sm" value={settings.dailyGoalMin} onChange={(v) => void g.setSettings({ dailyGoalMin: v })} options={[5, 10, 15, 20, 30, 45].map((n) => ({ value: n, label: String(n) }))} />
              </div>
            </div>
            <div className="mt-4">
              <div className="tq-label mb-1.5">Practice days</div>
              <div className="flex gap-1.5">
                {DAYS.map((d, i) => {
                  const on = settings.practiceDays.includes(i + 1);
                  return (
                    <button key={d} type="button" aria-pressed={on} className="h-9 flex-1 rounded-lg tq-display text-[12px] font-semibold transition-colors" style={on ? { color: "#04121a", background: "linear-gradient(135deg, var(--tq-a), var(--tq-c))" } : { color: "var(--tq-dim)", background: "var(--tq-raise)", border: "1px solid var(--tq-line)" }} onClick={() => togglePractice(i + 1)}>
                      {d}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11.5px] tq-dim mt-1.5">Days that are off never count against your streak.</p>
            </div>
            <div className="mt-4">
              <div className="tq-label mb-1.5">How demanding the missions are</div>
              <Choice size="sm" value={settings.missionLevel} onChange={(v) => void g.setSettings({ missionLevel: v })} options={[{ value: "relaxed", label: "Relaxed" }, { value: "standard", label: "Standard" }, { value: "ambitious", label: "Ambitious" }]} />
              <p className="text-[11.5px] tq-dim mt-1.5">Changes apply to the next set of missions.</p>
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionTitle icon="Flame" title="Streak" sub="Kind by design" />
            <div className="flex items-center gap-4">
              <span className="h-14 w-14 rounded-2xl inline-flex items-center justify-center shrink-0" style={{ color: "#04121a", background: today.streak.count ? "linear-gradient(135deg, var(--tq-gold), #fb923c)" : "var(--tq-raise)" }}>
                <Flame size={26} style={{ color: today.streak.count ? "#04121a" : "var(--tq-dim)" }} />
              </span>
              <div>
                <div className="tq-num text-[26px] font-bold leading-none">{today.streak.count} <span className="text-[13px] tq-dim font-medium">day{today.streak.count === 1 ? "" : "s"}</span></div>
                <div className="text-[12px] tq-dim mt-1">Best: {profile.streak.best} · {today.streak.today ? "practised today" : today.streak.count ? "not yet today" : "starts with your next round"}</div>
              </div>
              <div className="ml-auto text-right">
                <div className="flex justify-end gap-1">
                  {Array.from({ length: MAX_REST }, (_, i) => (
                    <Moon key={i} size={16} fill={i < profile.streak.rest ? "#a5b4fc" : "transparent"} style={{ color: i < profile.streak.rest ? "#a5b4fc" : "var(--tq-faint)" }} />
                  ))}
                </div>
                <div className="text-[11px] tq-dim mt-1">Rest days in hand</div>
              </div>
            </div>
            <p className="text-[11.5px] tq-dim mt-3">Every {REST_EVERY} practice days earn a rest day (up to {MAX_REST}). A missed day uses one. With none left, the streak is halved once, never wiped.</p>
          </Panel>

          <Panel className="p-5">
            <SectionTitle icon="Sparkles" title={`Season · ${season.name}`} sub={`Made on this PC for this month · ends ${dayLabel(season.ends)}`} />
            <ul className="space-y-3">
              {season.tiers.map((t) => (
                <li key={t.n}>
                  <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span style={{ color: t.done ? "var(--tq-ok)" : "var(--tq-ink2)" }}>{t.text}</span>
                    <span className="whitespace-nowrap">
                      <span className="tq-num tq-dim mr-2">{t.have} / {t.need}</span>
                      {t.claimed ? <Check size={13} className="inline" style={{ color: "var(--tq-ok)" }} /> : <CoinCount n={t.coins} size={12} className="text-[12px]" />}
                    </span>
                  </div>
                  <Bar value={t.have / t.need} height={5} className="mt-1.5" tone={season.color} tone2={season.color} />
                </li>
              ))}
            </ul>
            {due.length > 0 && (
              <Btn variant="primary" className="mt-4 w-full" icon={<Gift size={15} />} onClick={() => void g.claimSeason().then((c) => c > 0 && g.notify({ kind: "good", title: `${c} coins collected`, text: "Season goal reached." }))}>
                Collect {due.reduce((n, t) => n + t.coins, 0)} coins
              </Btn>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
