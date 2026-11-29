import { useMemo } from "react";
import { ArrowRight, BarChart3, ChevronRight, Flame, Gift, History, Play, Swords, Target, Timer, TrendingUp } from "lucide-react";
import { TIER_COLOR } from "../core/achievements";
import { nextLevel, totalStars, worldOf, MAX_STARS } from "../core/campaign";
import { keyMastery, weakKeys } from "../core/keystats";
import { FINGER_COLOR, charInfo } from "../core/layout";
import { missionProgressText } from "../core/missions";
import { BREAKS, ladder, seasonDue, seasonOf } from "../core/plans";
import { rankDef } from "../core/ranks";
import { itemById } from "../core/rewards";
import { recommendedDrill, DRILLS } from "../core/texts";
import { bestSpeed, recentAchievements, SPEED_SECONDS } from "../select";
import { game, useGame, useLevel, useRankReport, useToday } from "../store";
import { dayLabel } from "../time";
import { MODE_NAME, type ModeId } from "../types";
import { Sparkline } from "../ui/charts";
import { Icon, MODE_BLURB, MODE_COLOR } from "../ui/icons";
import { AvatarBadge, Bar, Btn, Chip, CoinCount, Panel, RankBadge, Ring, SectionTitle, cx } from "../ui/kit";
import { ModeArt } from "../ui/ModeArt";

/**
 * The dashboard: who you are, where you stand, and one click to the next
 * thing worth doing.
 */

const MAIN_MODES: ModeId[] = ["campaign", "race", "defender", "adventure", "speed", "code", "knowledge", "zen"];

export function Home() {
  const state = useGame((s) => s.state);
  const sessions = useGame((s) => s.sessions);
  const days = useGame((s) => s.days);
  const moment = useGame((s) => s.moment);
  const level = useLevel();
  const report = useRankReport();
  const today = useToday();
  const g = game();
  const { profile, campaign, missions, records, inventory, keys, settings, resume } = state;

  const next = useMemo(() => nextLevel(campaign), [campaign]);
  const stars = useMemo(() => totalStars(campaign), [campaign]);
  const weak = useMemo(() => weakKeys(keys, undefined, 5), [keys]);
  const rec = useMemo(() => recommendedDrill(keys), [keys]);
  const recent = useMemo(() => sessions.filter((s) => s.counted && s.durationMs >= 15_000).slice(0, 24).map((s) => s.wpm).reverse(), [sessions]);
  const achievements = useMemo(() => recentAchievements(inventory, 3), [inventory]);
  const season = useMemo(() => seasonOf(moment().day, days, inventory, settings.dailyGoalMin, settings.practiceDays.length), [moment, days, inventory, settings.dailyGoalMin, settings.practiceDays.length]);
  const due = seasonDue(season);
  const best60 = bestSpeed(records, 60);
  const rivals = useMemo(() => ladder(Math.max(best60?.wpm ?? 0, records.counters["wpm.best60"] ?? 0)), [best60, records.counters]);
  const rival = rivals.find((r) => !r.beaten);
  const beaten = rivals.filter((r) => r.beaten).length;
  const title = itemById(profile.equipped.title)?.name;
  const rank = rankDef(profile.rank);
  const dailyDone = missions.daily.filter((m) => m.doneAt != null).length;
  const hasPlayed = profile.totals.sessions > 0;
  const unmet = report.requirements.filter((r) => !r.met);
  const shownReqs = (unmet.length ? unmet : report.requirements).slice(0, 4);

  return (
    <div className="tq-page tq-enter">
      <div className="grid grid-cols-12 gap-4">
        {/* ---------------------------------------------------------------- profile and what to do next */}
        <Panel className="col-span-12 lg:col-span-8 p-5" lit>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => g.go({ name: "profile" })} title="Your profile" className="shrink-0">
              <AvatarBadge avatar={profile.avatar} size={76} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="tq-display text-[26px] font-bold leading-tight truncate">{profile.name || "Typist"}</h1>
                {title && <Chip tone="var(--tq-b)">{title}</Chip>}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-2">
                <RankBadge rank={profile.rank} size={34} />
                <div className="min-w-0">
                  <div className="tq-display font-semibold text-[14px]" style={{ color: rank.color }}>{rank.name}</div>
                  <div className="text-[11px] tq-dim">Rank {rank.n} of 10</div>
                </div>
                <span className="w-px h-8" style={{ background: "var(--tq-line)" }} />
                <CoinCount n={profile.coins} size={15} className="text-[15px]" />
                <span className="inline-flex items-center gap-1.5 tq-num font-semibold text-[15px]" style={{ color: today.streak.count > 0 ? "var(--tq-gold)" : "var(--tq-dim)" }} title={today.streak.count > 0 ? (today.streak.today ? "Practised today." : today.streak.covered ? "Practise today to keep it going. Missed days are covered by your rest days." : "You were away a while: the streak will ease back, it will not be reset.") : "Practise today to start a streak."}>
                  <Flame size={15} /> {today.streak.count} day{today.streak.count === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1.5 tq-num font-semibold text-[15px]" style={{ color: "var(--tq-gold)" }} title="Campaign stars">
                  <Icon name="Star" size={15} /> {stars}
                  <span className="tq-dim text-[12px] font-medium">/ {MAX_STARS}</span>
                </span>
              </div>
              <div className="flex items-center gap-3 mt-3 max-w-[520px]">
                <span className="tq-num font-bold text-[13px] h-7 min-w-7 px-1.5 inline-flex items-center justify-center rounded-lg" style={{ color: "#04121a", background: "linear-gradient(135deg, var(--tq-a), var(--tq-b))" }} title={`Level ${level.level}`}>
                  {level.level}
                </span>
                <div className="flex-1">
                  <Bar value={level.progress} />
                </div>
                <span className="tq-num text-[11.5px] tq-dim whitespace-nowrap">{level.into} / {level.need} XP</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-stretch gap-3 mt-5">
            {resume && (
              <button type="button" className="tq-card px-4 py-3 flex items-center gap-3 min-w-[220px] flex-1" style={{ ["--tone" as string]: "var(--tq-gold)" }} onClick={() => g.launch("resume")}>
                <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: "#04121a", background: "linear-gradient(135deg, var(--tq-gold), #fb923c)" }}><History size={19} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block tq-label" style={{ color: "var(--tq-gold)" }}>Carry on where you stopped</span>
                  <span className="block tq-display font-semibold truncate">{resume.label}</span>
                  <Bar value={resume.progress} tone="#fbbf24" tone2="#fb923c" height={4} className="mt-1.5" />
                </span>
              </button>
            )}
            <button type="button" className="tq-card px-4 py-3 flex items-center gap-3 min-w-[240px] flex-[1.3]" style={{ ["--tone" as string]: next ? worldOf(next).color : "var(--tq-gold)" }} onClick={() => g.launch("continue")}>
              <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: "#04121a", background: `linear-gradient(135deg, ${next ? worldOf(next).color : "#fbbf24"}, ${next ? worldOf(next).color2 : "#fb923c"})` }}><Play size={19} fill="currentColor" /></span>
              <span className="min-w-0 flex-1">
                <span className="block tq-label">{hasPlayed ? "Continue campaign" : "Start the campaign"}</span>
                <span className="block tq-display font-semibold truncate">{next ? `${worldOf(next).name} · ${next.boss ? `Boss: ${next.boss.name}` : next.title}` : "Every mission has a star. Go for three."}</span>
              </span>
              <ArrowRight size={18} className="tq-dim shrink-0" />
            </button>
            <button type="button" className="tq-card px-4 py-3 flex items-center gap-3 min-w-[190px] flex-1" onClick={() => g.play({ mode: "speed", seconds: settings.speedSeconds, text: settings.speedText, punctuation: settings.speedPunctuation, numbers: settings.speedNumbers })}>
              <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: "var(--tq-a)", background: "color-mix(in oklab, var(--tq-a) 16%, transparent)" }}><Timer size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block tq-label">Quick play</span>
                <span className="block tq-display font-semibold truncate">{settings.speedSeconds >= 60 ? `${settings.speedSeconds / 60}-minute` : `${settings.speedSeconds}-second`} speed test</span>
              </span>
            </button>
          </div>
        </Panel>

        {/* ---------------------------------------------------------------- today */}
        <Panel className="col-span-12 lg:col-span-4 p-5">
          <SectionTitle icon="CalendarDays" title="Today" sub={dayLabel(today.day, "long")} right={<button type="button" className="tq-icon-btn" title="Change your daily goal" onClick={() => g.go({ name: "missions" })}><Target size={15} /></button>} />
          <div className="flex items-center gap-5">
            <Ring id="home-goal" value={today.goalProgress} size={104} stroke={9}>
              <div className="text-center leading-none">
                <div className="tq-num text-[26px] font-bold">{Math.floor(today.minutes)}</div>
                <div className="text-[10.5px] tq-dim mt-1">of {today.goal} min</div>
              </div>
            </Ring>
            <div className="grid grid-cols-2 gap-x-5 gap-y-3 flex-1">
              <div>
                <div className="tq-label">Best today</div>
                <div className="tq-num text-[22px] font-semibold mt-1" style={{ color: "var(--tq-a)" }}>{today.totals.bestWpm ? Math.round(today.totals.bestWpm) : "–"}<span className="text-[11px] tq-dim ml-1">wpm</span></div>
              </div>
              <div>
                <div className="tq-label">Accuracy</div>
                <div className="tq-num text-[22px] font-semibold mt-1" style={{ color: today.totals.accuracy >= 96 ? "var(--tq-ok)" : today.totals.keystrokes ? "var(--tq-gold)" : undefined }}>{today.totals.keystrokes ? today.totals.accuracy.toFixed(1) : "–"}<span className="text-[11px] tq-dim ml-1">%</span></div>
              </div>
              <div>
                <div className="tq-label">Rounds</div>
                <div className="tq-num text-[18px] font-semibold mt-1">{today.totals.sessions}</div>
              </div>
              <div>
                <div className="tq-label">Words</div>
                <div className="tq-num text-[18px] font-semibold mt-1">{today.totals.words.toLocaleString("en")}</div>
              </div>
            </div>
          </div>
          <p className="text-xs tq-dim mt-3">{today.goalProgress >= 1 ? "Today's goal is done. Anything more is a bonus, not a duty." : today.minutes > 0 ? `${Math.max(1, Math.ceil(today.goal - today.minutes))} more minute${Math.ceil(today.goal - today.minutes) === 1 ? "" : "s"} reaches today's goal.` : "A few minutes is all it takes. Short and often beats long and rare."}</p>
        </Panel>

        {/* ---------------------------------------------------------------- how long have you got? */}
        <Panel className="col-span-12 p-4">
          <div className="flex items-baseline gap-3 mb-3">
            <div className="tq-label" style={{ color: "var(--tq-ink2)" }}>How long have you got?</div>
            <div className="text-xs tq-dim tq-hide-narrow">One click picks the practice that fits the time.</div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {BREAKS.map((b) => (
              <button key={b.kind} type="button" className="tq-card px-3 py-2.5 flex items-center gap-2.5 min-w-0" title={b.text} onClick={() => (b.kind === "free" ? g.go({ name: "modes" }) : g.startBreak(b.kind))}>
                <span className="shrink-0" style={{ color: "var(--tq-a)" }}><Icon name={b.icon} size={18} /></span>
                <span className="min-w-0">
                  <span className="block tq-display font-semibold text-[12.5px] leading-tight">{b.name}</span>
                  <span className="block text-[11px] tq-dim truncate">{b.length}</span>
                </span>
              </button>
            ))}
          </div>
        </Panel>

        {/* ---------------------------------------------------------------- modes */}
        <div className="col-span-12 lg:col-span-8">
          <SectionTitle icon="Gamepad2" title="Game modes" right={<Btn size="sm" variant="ghost" onClick={() => g.go({ name: "modes" })}>All modes <ChevronRight size={14} /></Btn>} />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {MAIN_MODES.map((m) => (
              <button key={m} type="button" className="tq-card overflow-hidden flex flex-col" style={{ ["--tone" as string]: MODE_COLOR[m] }} onClick={() => (m === "campaign" ? g.go({ name: "campaign" }) : g.go({ name: "setup", mode: m }))}>
                <ModeArt mode={m} className="w-full h-[76px]" />
                <span className="px-3 py-2.5 block">
                  <span className="block tq-display font-semibold text-[13.5px]" style={{ color: MODE_COLOR[m] }}>{MODE_NAME[m]}</span>
                  <span className="block text-[11.5px] tq-dim leading-snug mt-0.5 line-clamp-2">{MODE_BLURB[m]}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* ---------------------------------------------------------------- daily missions */}
        <Panel className="col-span-12 lg:col-span-4 p-5">
          <SectionTitle icon="Target" title="Daily missions" sub={`${dailyDone} of ${missions.daily.length} done`} right={<Btn size="sm" variant="ghost" onClick={() => g.go({ name: "missions" })}>All <ChevronRight size={14} /></Btn>} />
          <ul className="space-y-3">
            {missions.daily.map((m) => (
              <li key={m.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={cx("text-[13.5px] font-medium truncate", m.doneAt != null && "line-through tq-dim")} title={m.text}>{m.title}</span>
                  <span className="tq-num text-[11.5px] whitespace-nowrap" style={{ color: m.doneAt != null ? "var(--tq-ok)" : "var(--tq-dim)" }}>{missionProgressText(m)}</span>
                </div>
                <p className="text-[11.5px] tq-dim truncate" title={m.text}>{m.text}</p>
                <Bar value={m.progress / m.target} height={5} className="mt-1.5" tone={m.doneAt != null ? "#34d399" : undefined} tone2={m.doneAt != null ? "#34d399" : undefined} />
              </li>
            ))}
            {!missions.daily.length && <li className="text-sm tq-dim">Today's missions appear with your first round.</li>}
          </ul>
          {missions.daily.length > 0 && (
            <p className="text-[11.5px] tq-dim mt-3 flex items-center gap-1.5">
              <Gift size={12} style={{ color: "var(--tq-gold)" }} />
              {missions.dailyBonus ? "All done: today's bonus is collected." : "Finish all of them for a bonus. Unfinished ones simply expire."}
            </p>
          )}
        </Panel>

        {/* ---------------------------------------------------------------- current form */}
        <Panel className="col-span-12 md:col-span-6 lg:col-span-4 p-5">
          <SectionTitle icon="Gauge" title="Current form" sub={report.form.rounds ? `Over your last ${report.form.rounds} measured rounds` : "Play a few rounds to measure it"} right={<Btn size="sm" variant="ghost" icon={<BarChart3 size={13} />} onClick={() => g.go({ name: "stats" })}>Analytics</Btn>} />
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="tq-num text-[44px] font-bold leading-none tq-grad">{report.form.rounds ? Math.round(report.form.wpm) : "–"}</div>
              <div className="tq-label mt-1.5">Words per minute</div>
            </div>
            <Sparkline values={recent} width={150} height={48} />
          </div>
          <div className="grid grid-cols-3 gap-3 mt-4">
            <div>
              <div className="tq-label">Accuracy</div>
              <div className="tq-num text-[18px] font-semibold mt-1">{report.form.rounds ? `${report.form.accuracy.toFixed(1)}%` : "–"}</div>
            </div>
            <div>
              <div className="tq-label">Rhythm</div>
              <div className="tq-num text-[18px] font-semibold mt-1">{report.form.consistency || "–"}</div>
            </div>
            <div>
              <div className="tq-label">Best ever</div>
              <div className="tq-num text-[18px] font-semibold mt-1">{records.counters["wpm.best"] ? Math.round(records.counters["wpm.best"]) : "–"}</div>
            </div>
          </div>
        </Panel>

        {/* ---------------------------------------------------------------- weak keys and what to train */}
        <Panel className="col-span-12 md:col-span-6 lg:col-span-4 p-5">
          <SectionTitle icon="Crosshair" title="Weakest keys" sub="What the Training Lab works on" />
          {weak.length ? (
            <div className="flex flex-wrap gap-2">
              {weak.map((k) => {
                const finger = charInfo(k)?.finger;
                const mastery = keyMastery(keys.keys[k]);
                return (
                  <span key={k} className="inline-flex items-center gap-2 h-11 pl-1.5 pr-3 rounded-xl" style={{ background: "var(--tq-raise)", border: "1px solid var(--tq-line)" }} title={`Mastery ${Math.round(mastery)} of 100`}>
                    <span className="h-8 w-8 rounded-lg inline-flex items-center justify-center font-bold" style={{ fontFamily: "var(--tq-mono)", color: "#04121a", background: finger ? FINGER_COLOR[finger] : "var(--tq-a)" }}>{k.toUpperCase()}</span>
                    <span className="w-12">
                      <Bar value={mastery / 100} height={4} tone="#fb7185" tone2="#fbbf24" />
                    </span>
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="text-sm tq-dim">{hasPlayed ? "No key stands out as weak right now. Nicely balanced." : "Your weak keys show up here after a few rounds."}</p>
          )}
          <div className="mt-4 pt-4 flex items-center gap-3" style={{ borderTop: "1px solid var(--tq-line)" }}>
            <div className="min-w-0 flex-1">
              <div className="tq-label">Recommended training</div>
              <div className="tq-display font-semibold text-[14px] truncate">{DRILLS.find((d) => d.id === rec.drill)?.name}</div>
              <div className="text-[11.5px] tq-dim truncate" title={rec.reason}>{rec.reason}</div>
            </div>
            <Btn variant="primary" size="sm" icon={<Icon name="Dumbbell" size={14} />} onClick={() => g.play({ mode: "trainer", drill: rec.drill, words: 40 })}>Train</Btn>
          </div>
        </Panel>

        {/* ---------------------------------------------------------------- the next rank */}
        <Panel className="col-span-12 md:col-span-6 lg:col-span-4 p-5">
          <SectionTitle icon="Shield" title={report.next ? "Next rank" : "Rank"} sub={report.next ? "Speed alone does not earn it" : "The top of the ladder"} right={<Btn size="sm" variant="ghost" onClick={() => g.go({ name: "profile" })}>Ranks <ChevronRight size={14} /></Btn>} />
          {report.next ? (
            <>
              <RankBadge rank={report.next.n} size={40} showName />
              <ul className="mt-3 space-y-2">
                {shownReqs.map((r) => (
                  <li key={r.id} title={r.hint}>
                    <div className="flex justify-between text-[12px]">
                      <span style={{ color: r.met ? "var(--tq-ok)" : "var(--tq-ink2)" }}>{r.label}</span>
                      <span className="tq-num tq-dim">{Math.round(r.have * 10) / 10} / {r.need}{r.unit === "%" ? "%" : r.unit ? ` ${r.unit}` : ""}</span>
                    </div>
                    <Bar value={r.progress} height={4} className="mt-1" tone={r.met ? "#34d399" : undefined} tone2={r.met ? "#34d399" : undefined} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <RankBadge rank={10} size={48} showName />
          )}
        </Panel>

        {/* ---------------------------------------------------------------- records and rivals */}
        <Panel className="col-span-12 md:col-span-6 lg:col-span-4 p-5">
          <SectionTitle icon="Trophy" title="Personal records" right={<Btn size="sm" variant="ghost" onClick={() => g.go({ name: "stats", tab: "ladder" })}>Leaderboards <ChevronRight size={14} /></Btn>} />
          <div className="grid grid-cols-5 gap-2">
            {SPEED_SECONDS.map((sec) => {
              const b = bestSpeed(records, sec);
              return (
                <button key={sec} type="button" className="tq-card py-2 text-center" title={b ? `${b.accuracy.toFixed(1)}% accuracy` : "Not played yet"} onClick={() => g.play({ mode: "speed", seconds: sec, text: settings.speedText, punctuation: settings.speedPunctuation, numbers: settings.speedNumbers })}>
                  <span className="block tq-num text-[17px] font-bold" style={{ color: b ? "var(--tq-gold)" : "var(--tq-faint)" }}>{b ? Math.round(b.wpm) : "–"}</span>
                  <span className="block text-[10px] tq-dim mt-0.5">{sec >= 60 ? `${sec / 60} min` : `${sec} s`}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 pt-4 flex items-center gap-3" style={{ borderTop: "1px solid var(--tq-line)" }}>
            <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: rival?.rival.color ?? "var(--tq-gold)", background: `color-mix(in oklab, ${rival?.rival.color ?? "#fbbf24"} 16%, transparent)` }}><Swords size={19} /></span>
            <div className="min-w-0 flex-1">
              <div className="tq-label">Rival ladder · {beaten} of {rivals.length} beaten</div>
              {rival ? (
                <>
                  <div className="tq-display font-semibold text-[14px] truncate">Next: {rival.rival.name} <span className="tq-num tq-dim font-medium">· {rival.rival.wpm} WPM</span></div>
                  <div className="text-[11.5px] tq-dim truncate">Hold their speed for a minute at 95% accuracy to pass them.</div>
                </>
              ) : (
                <div className="tq-display font-semibold text-[14px]">Every rival is behind you.</div>
              )}
            </div>
          </div>
        </Panel>

        {/* ---------------------------------------------------------------- recent achievements */}
        <Panel className="col-span-12 md:col-span-6 lg:col-span-4 p-5">
          <SectionTitle icon="Medal" title="Recent achievements" sub={`${Object.keys(inventory.achievements).length} earned`} right={<Btn size="sm" variant="ghost" onClick={() => g.go({ name: "rewards", tab: "achievements" })}>All <ChevronRight size={14} /></Btn>} />
          {achievements.length ? (
            <ul className="space-y-2.5">
              {achievements.map(({ def }) => (
                <li key={def.id} className="flex items-center gap-3">
                  <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: TIER_COLOR[def.tier], background: `color-mix(in oklab, ${TIER_COLOR[def.tier]} 15%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${TIER_COLOR[def.tier]} 40%, transparent)` }}><Icon name={def.icon} size={18} /></span>
                  <span className="min-w-0">
                    <span className="block tq-display font-semibold text-[13.5px] truncate">{def.name}</span>
                    <span className="block text-[11.5px] tq-dim truncate" title={def.text}>{def.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm tq-dim">Achievements mark real milestones: a speed held for a minute, a flawless round, a boss beaten. Your first one is not far away.</p>
          )}
        </Panel>

        {/* ---------------------------------------------------------------- season and rewards */}
        <Panel className="col-span-12 md:col-span-6 lg:col-span-4 p-5">
          <SectionTitle icon="Sparkles" title={`Season · ${season.name}`} sub={`Ends ${dayLabel(season.ends)}`} right={<Btn size="sm" variant="ghost" icon={<Gift size={13} />} onClick={() => g.go({ name: "rewards" })}>Rewards</Btn>} />
          <ul className="space-y-2.5">
            {season.tiers.map((t) => (
              <li key={t.n}>
                <div className="flex justify-between gap-3 text-[12px]">
                  <span className="truncate" style={{ color: t.done ? "var(--tq-ok)" : "var(--tq-ink2)" }} title={t.text}>{t.text}</span>
                  <span className="tq-num tq-dim whitespace-nowrap">{t.have} / {t.need}</span>
                </div>
                <Bar value={t.have / t.need} height={4} className="mt-1" tone={season.color} tone2={season.color} />
              </li>
            ))}
          </ul>
          {due.length > 0 ? (
            <Btn variant="primary" size="sm" className="mt-3 w-full" icon={<Gift size={14} />} onClick={() => void g.claimSeason().then((c) => c > 0 && g.notify({ kind: "good", title: `${c} coins collected`, text: "Season goal reached." }))}>
              Collect {due.reduce((n, t) => n + t.coins, 0)} coins
            </Btn>
          ) : (
            <p className="text-[11.5px] tq-dim mt-3 flex items-center gap-1.5"><TrendingUp size={12} /> Goals are made from your own daily target. No purchases, ever.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
