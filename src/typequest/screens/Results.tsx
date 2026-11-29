import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Award, CalendarCheck, ChevronsUp, Coins, Flame, Home, Lightbulb, RotateCcw, Sparkles, Trophy, Unlock } from "lucide-react";
import { sfx } from "../audio/sfx";
import { TIER_COLOR } from "../core/achievements";
import { levelById, nextLevel, starRules, worldOf } from "../core/campaign";
import { charInfo, FINGER_NAME } from "../core/layout";
import { rankDef } from "../core/ranks";
import { KIND_NAME, RARITY_COLOR } from "../core/rewards";
import type { RoundResult, Summary } from "../core/round";
import { STORIES } from "../content/stories";
import { specLabel, type RoundSpec } from "../spec";
import { game, useGame } from "../store";
import { durationLabel } from "../time";
import { MODE_NAME } from "../types";
import { Confetti } from "../ui/Confetti";
import { CountUp, LineChart } from "../ui/charts";
import { Icon, MODE_COLOR, MODE_ICON } from "../ui/icons";
import { Bar, Btn, Chip, CoinCount, Panel, RankBadge, Stars, cx } from "../ui/kit";

/**
 * After a round: how it went, what it earned and what to do next. Everything
 * that is celebrated here was earned by the typing itself.
 */

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

/** The headline: what happened, in a few words. */
function verdict(r: RoundResult, s: Summary): { title: string; text?: string; tone: string; good: boolean } {
  if (!r.counted) return { title: "Practice round", text: r.note ?? "This round was not counted.", tone: "var(--tq-dim)", good: false };
  if (s.bossDefeated) return { title: `${s.bossDefeated.boss?.name ?? "The boss"} is beaten`, text: s.bossDefeated.boss?.defeat, tone: "var(--tq-gold)", good: true };
  if (r.level) {
    const level = levelById(r.level.id);
    if (level?.boss && !r.level.run.bossDefeated) return { title: `${level.boss.name} still stands`, text: "It feeds on mistakes. Slow down a little, keep the combo alive and try again.", tone: "var(--tq-bad)", good: false };
    if (s.stars && s.stars.earned > 0) return { title: s.stars.firstClear ? "Mission complete" : s.stars.gained > 0 ? "A better run" : "Mission complete", text: s.stars.earned === 3 ? "Three stars. Nothing left to prove here." : undefined, tone: "var(--tq-ok)", good: true };
    if (level) {
      const [one] = starRules(level);
      return { title: "Not passed yet", text: r.completed ? `One star takes ${one.wpm} WPM at ${one.accuracy}% accuracy. You are close.` : "The mission ended before its last word.", tone: "var(--tq-gold)", good: false };
    }
  }
  if (r.race) return { title: r.race.place === 1 ? "You won the race" : `${ordinal(r.race.place)} of ${r.race.racers}`, text: r.race.beatGhost ? "And you beat your own ghost." : undefined, tone: r.race.place === 1 ? "var(--tq-gold)" : "var(--tq-a)", good: r.race.place <= 3 };
  if (r.defender) return { title: `Wave ${r.defender.wave} reached`, text: `${r.defender.kills} destroyed${r.defender.bosses ? `, ${r.defender.bosses} boss${r.defender.bosses === 1 ? "" : "es"} among them` : ""}.`, tone: "var(--tq-b)", good: r.defender.wave >= 3 };
  if (r.cert) return r.cert.passed ? { title: "Certificate earned", text: r.cert.title, tone: "var(--tq-gold)", good: true } : { title: "Not this time", text: "The certificate takes the speed and the accuracy for the whole test. Nothing is lost by trying again.", tone: "var(--tq-gold)", good: false };
  if (r.hack) return !r.completed ? { title: "Traced", text: "The trace completed first. Fewer mistakes buy more time than more speed does.", tone: "var(--tq-bad)", good: false } : r.hack.stealth ? { title: "Ghost run", text: "In and out without a footprint.", tone: "#4ade80", good: true } : { title: "Access granted", text: "You are in. 98% accuracy or better makes it a ghost run.", tone: "#4ade80", good: true };
  if (s.placedWorld != null) return { title: "Placement complete", text: s.placedWorld > 1 ? `The campaign opens for you up to world ${s.placedWorld}. Earlier worlds stay open too.` : "You start in world 1, where every letter gets its turn.", tone: "var(--tq-a)", good: true };
  if (!r.completed) return { title: "Stopped early", text: "What you typed still counts towards your key statistics.", tone: "var(--tq-dim)", good: false };
  if (s.records.length) return { title: "New personal best", tone: "var(--tq-gold)", good: true };
  if (r.mode === "zen") return { title: "A quiet session", tone: "#2dd4bf", good: true };
  return { title: r.stats.accuracy >= 97 ? "Clean work" : r.stats.accuracy >= 92 ? "Round complete" : "Round complete", text: r.stats.accuracy < 92 ? "Accuracy first: slower and clean beats fast and wrong, and the speed follows by itself." : undefined, tone: "var(--tq-a)", good: r.stats.accuracy >= 92 };
}

/** The keys that went wrong most in this round, with the finger that owns them. */
function slips(r: RoundResult) {
  return Object.entries(r.stats.keys)
    .filter(([, k]) => k.m > 0)
    .sort((a, b) => b[1].m - a[1].m)
    .slice(0, 6)
    .map(([ch, k]) => ({ ch, misses: k.m, finger: charInfo(ch)?.finger }));
}

const keyName = (ch: string) => (ch === " " ? "Space" : ch === "\n" ? "Enter" : ch === "\t" ? "Tab" : ch.toUpperCase());

export function Results() {
  const result = useGame((s) => s.result);
  const outcome = useGame((s) => s.outcome);
  const queue = useGame((s) => s.queue);
  const plan = useGame((s) => s.plan);
  const campaign = useGame((s) => s.state.campaign);
  const inventory = useGame((s) => s.state.inventory);
  const [fire, setFire] = useState(0);
  const shownAt = useRef(performance.now());

  const s = outcome?.summary;
  const v = useMemo(() => (result && s ? verdict(result, s) : null), [result, s]);

  const celebrate = !!s && !!result && result.counted && (!!s.stars?.gained || !!s.bossDefeated || s.records.length > 0 || s.levelAfter.level > s.levelBefore.level || s.rankAfter > s.rankBefore || s.achievements.length > 0 || !!s.certificate || (result.race?.place === 1));

  useEffect(() => {
    if (!s || !result) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stars = s.stars?.earned ?? 0;
    for (let i = 0; i < stars; i++) timers.push(setTimeout(() => sfx.star(i), 350 + i * 320));
    let at = 400 + stars * 320;
    if (s.levelAfter.level > s.levelBefore.level) timers.push(setTimeout(() => sfx.level(), (at += 300)));
    if (s.achievements.length || s.certificate) timers.push(setTimeout(() => sfx.achievement(), (at += 450)));
    else if (s.coins > 0) timers.push(setTimeout(() => sfx.coin(), (at += 250)));
    if (celebrate) timers.push(setTimeout(() => setFire((n) => n + 1), 250));
    return () => timers.forEach(clearTimeout);
    // once, when the screen appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // what comes next
  const next = useMemo(() => {
    if (!result || !s) return null;
    const g = game();
    if (queue.length) return { label: `Next: ${specLabel(queue[0])}`, run: () => g.next() };
    if (s.placedWorld != null) return { label: "Open the campaign", run: () => g.go({ name: "campaign" }) };
    if (result.level && s.stars && s.stars.earned > 0) {
      const level = nextLevel(campaign);
      if (level && level.id !== result.level.id) return { label: level.index === 1 ? `Enter ${worldOf(level).name}` : `Next mission: ${level.title}`, run: () => g.play({ mode: "campaign", levelId: level.id }) };
      return { label: "Back to the map", run: () => g.go({ name: "campaign" }) };
    }
    if (result.chapter && result.completed) {
      const story = STORIES.find((x) => x.id === result.chapter!.story);
      const i = story?.chapters.findIndex((c) => c.id === result.chapter!.chapter) ?? -1;
      const ch = story && i >= 0 ? story.chapters[i + 1] : undefined;
      if (story && ch) return { label: `Next chapter: ${ch.title}`, run: () => g.play({ mode: "adventure", storyId: story.id, chapterId: ch.id }) };
    }
    return null;
  }, [result, s, queue, campaign]);

  const again = () => game().again();
  const home = () => game().go({ name: "home" });
  const failed = !!v && !v.good;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // keys still coming from the round that just ended must not press buttons here
      if (performance.now() - shownAt.current < 1500 || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (next && !failed) next.run();
        else again();
      } else if (e.key === "Escape") {
        e.preventDefault();
        home();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, failed]);

  if (!result || !outcome || !s || !v) return null;
  const st = result.stats;
  const color = MODE_COLOR[result.mode];
  const leveled = s.levelAfter.level > s.levelBefore.level;
  const missed = slips(result);
  const timeline = st.timeline.length >= 4 ? st.timeline : [];
  const cert = s.certificate;
  const level = result.level ? levelById(result.level.id) : undefined;
  const newFacts = s.newFacts;
  const planLeft = plan && queue.length ? `${queue.length} more in this ${plan.kind === "extended" ? "training session" : "break"}` : null;

  return (
    <div className="tq-page tq-enter relative">
      <Confetti fire={fire} power={s.bossDefeated || cert ? 1.6 : 1} />

      <div className="flex items-center gap-3 mb-4">
        <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center" style={{ color, background: `color-mix(in oklab, ${color} 16%, transparent)` }}>
          <Icon name={MODE_ICON[result.mode]} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="tq-label">{MODE_NAME[result.mode]}</p>
          <p className="tq-display font-semibold truncate">{result.title}</p>
        </div>
        {planLeft && <Chip tone="var(--tq-a)">{planLeft}</Chip>}
        {!result.counted && <Chip tone="var(--tq-gold)" title={result.note}>Not counted</Chip>}
      </div>

      <div className="grid grid-cols-12 gap-4">
        {/* ---------------------------------------------------------------- the headline */}
        <Panel className="col-span-12 lg:col-span-8 p-6" lit>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="tq-display text-[30px] font-bold leading-tight" style={{ color: v.tone }}>{v.title}</h1>
              {v.text && <p className="text-sm mt-1.5 max-w-xl" style={{ color: "var(--tq-ink2)" }}>{v.text}</p>}
            </div>
            {s.stars && (
              <div className="flex items-center gap-1.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className={cx(i < s.stars!.earned && "tq-bounce")} style={{ animationDelay: `${0.3 + i * 0.32}s` }}>
                    <Stars n={i < s.stars!.earned ? 1 : 0} of={1} size={38} />
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-x-10 gap-y-5 mt-6">
            <div>
              <div className="tq-label">Speed</div>
              <div className="tq-num font-bold leading-none mt-1 text-[68px] tq-grad">
                <CountUp value={st.wpm} decimals={st.wpm < 100 ? 1 : 0} />
                <span className="text-[18px] font-semibold tq-dim ml-2" style={{ WebkitTextFillColor: "var(--tq-dim)" }}>WPM</span>
              </div>
            </div>
            <div>
              <div className="tq-label">Accuracy</div>
              <div className="tq-num font-bold leading-none mt-1 text-[44px]" style={{ color: st.accuracy >= 97 ? "var(--tq-ok)" : st.accuracy >= 92 ? "var(--tq-gold)" : "var(--tq-bad)" }}>
                <CountUp value={st.accuracy} decimals={1} />
                <span className="text-[16px] font-semibold tq-dim ml-1">%</span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-x-8 gap-y-3 flex-1 min-w-[300px] max-w-[460px]">
              {(
                [
                  ["Raw speed", `${Math.round(st.rawWpm)}`, "Every key pressed, right or wrong, per minute, as words."],
                  ["Rhythm", st.consistency ? `${Math.round(st.consistency)}` : "–", "How even the gaps between your keys were, 0 to 100."],
                  ["Time", durationLabel(st.durationMs), "Time spent typing. Pauses are not counted."],
                  ["Characters", st.chars.toLocaleString("en"), "Correct characters standing at the end."],
                  ["Mistakes", `${st.errors}`, "Every wrong key, also the ones you corrected."],
                  ["Best combo", `${st.maxCombo}`, "Most correct keys in a row."],
                ] as const
              ).map(([label, value, title]) => (
                <div key={label} title={title}>
                  <div className="tq-label">{label}</div>
                  <div className="tq-num text-[19px] font-semibold mt-1">{value}</div>
                </div>
              ))}
            </div>
          </div>

          {level && !level.boss && level.source.type !== "race" && level.source.type !== "defender" && (
            <div className="flex flex-wrap gap-2 mt-5">
              {starRules(level).map((rule, i) => {
                const met = result.completed && st.wpm >= rule.wpm && st.accuracy >= rule.accuracy;
                return (
                  <Chip key={i} tone={met ? "var(--tq-gold)" : undefined} icon={<Stars n={met ? i + 1 : 0} of={i + 1} size={11} />}>
                    {rule.wpm} WPM at {rule.accuracy}%
                  </Chip>
                );
              })}
            </div>
          )}

          {timeline.length > 0 && (
            <div className="mt-5">
              <div className="tq-label mb-1">Speed through the round</div>
              <LineChart height={130} labels={timeline.map((_, i) => durationLabel((i + 1) * st.bucketMs))} series={[{ name: "Speed", color: "var(--tq-a)", values: timeline.map((x) => Math.round(x)), unit: " wpm" }]} />
            </div>
          )}
        </Panel>

        {/* ---------------------------------------------------------------- what it earned */}
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-4">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <span className="tq-label">Experience</span>
              <span className="tq-num text-[22px] font-bold" style={{ color: "var(--tq-a)" }}>+{s.xp}</span>
            </div>
            <div className="flex items-center gap-3 mt-3">
              <span className={cx("tq-num font-bold text-[15px] h-9 min-w-9 px-2 inline-flex items-center justify-center rounded-xl", leveled && "tq-bounce")} style={{ color: "#04121a", background: "linear-gradient(135deg, var(--tq-a), var(--tq-b))" }}>
                {s.levelAfter.level}
              </span>
              <div className="flex-1">
                <Bar value={s.levelAfter.progress} height={10} />
                <div className="flex justify-between text-[11px] tq-dim mt-1">
                  <span>{leveled ? `Level ${s.levelAfter.level} reached` : `Level ${s.levelAfter.level}`}</span>
                  <span className="tq-num">{s.levelAfter.into} / {s.levelAfter.need}</span>
                </div>
              </div>
            </div>
            {s.xpParts.length > 0 ? (
              <ul className="mt-3 space-y-1">
                {s.xpParts.map((p) => (
                  <li key={p.label} className="flex justify-between text-[12.5px]">
                    <span className="tq-dim">{p.label}</span>
                    <span className="tq-num font-semibold" style={{ color: p.xp < 0 ? "var(--tq-bad)" : "var(--tq-ink2)" }}>{p.xp > 0 ? "+" : ""}{p.xp}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs tq-dim mt-3">{!result.counted ? "Rounds that are not counted earn nothing, and cost nothing." : st.chars < 10 ? "Too short to earn experience. Rounds earn by what was typed well, not by time spent." : "Experience comes from what is typed well, and this round had too many mistakes to earn any. Slower and clean is the way: the speed follows."}</p>
            )}
            {s.coins > 0 && (
              <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--tq-line)" }}>
                <div className="flex items-center justify-between">
                  <span className="tq-label">Coins</span>
                  <CoinCount n={s.coins} size={16} className="text-[18px]" />
                </div>
                <ul className="mt-2 space-y-1">
                  {s.coinParts.map((p, i) => (
                    <li key={i} className="flex justify-between text-[12.5px]">
                      <span className="tq-dim">{p.label}</span>
                      <span className="tq-num font-semibold" style={{ color: "var(--tq-ink2)" }}>+{p.coins}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>

          {(s.streak.event === "started" || s.streak.event === "continued" || s.streak.event === "rested" || s.streak.event === "eased") && (
            <Panel className="p-4 flex items-center gap-3">
              <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center" style={{ color: "#04121a", background: "linear-gradient(135deg, var(--tq-gold), #fb923c)" }}>
                <Flame size={20} />
              </span>
              <div className="min-w-0">
                <p className="tq-display font-semibold">{s.streak.count}-day streak</p>
                <p className="text-xs tq-dim">
                  {s.streak.event === "started" ? "A new streak starts today." : s.streak.event === "continued" ? "Practised again. Nicely kept." : s.streak.event === "rested" ? `${s.streak.restUsed} rest day${s.streak.restUsed === 1 ? "" : "s"} covered the gap. Nothing was lost.` : "You were away a while, so the streak eased back a little. It was not reset."}
                </p>
              </div>
            </Panel>
          )}
        </div>

        {/* ---------------------------------------------------------------- what there is to celebrate */}
        {(s.rankAfter > s.rankBefore || s.records.length > 0 || s.achievements.length > 0 || s.missions.length > 0 || s.items.length > 0 || cert || newFacts > 0 || s.newChapter || s.dailyBonus || s.weeklyBonus) && (
          <Panel className="col-span-12 p-5">
            <div className="tq-label mb-3 flex items-center gap-2"><Sparkles size={13} style={{ color: "var(--tq-gold)" }} /> Earned in this round</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {s.rankAfter > s.rankBefore && (
                <div className="tq-card p-3.5 tq-glow flex items-center gap-3" style={{ ["--tone" as string]: rankDef(s.rankAfter).color }}>
                  <RankBadge rank={s.rankAfter} size={46} />
                  <div className="min-w-0">
                    <p className="tq-label flex items-center gap-1" style={{ color: rankDef(s.rankAfter).color }}><ChevronsUp size={12} /> New rank</p>
                    <p className="tq-display font-semibold truncate">{rankDef(s.rankAfter).name}</p>
                    <p className="text-xs tq-dim truncate">{rankDef(s.rankAfter).blurb}</p>
                  </div>
                </div>
              )}
              {cert && (
                <button type="button" className="tq-card p-3.5 flex items-center gap-3" style={{ ["--tone" as string]: "var(--tq-gold)" }} onClick={() => game().go({ name: "rewards", tab: "certificates" })}>
                  <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: "#04121a", background: "linear-gradient(135deg, #fde68a, #f59e0b)" }}><Award size={22} /></span>
                  <div className="min-w-0">
                    <p className="tq-label" style={{ color: "var(--tq-gold)" }}>Certificate</p>
                    <p className="tq-display font-semibold truncate">{cert.title}</p>
                    <p className="text-xs tq-dim">{Math.round(cert.wpm)} WPM at {cert.accuracy.toFixed(1)}% · open it to save a copy</p>
                  </div>
                </button>
              )}
              {s.records.map((rec) => (
                <div key={rec} className="tq-card p-3.5 flex items-center gap-3">
                  <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: "var(--tq-gold)", background: "color-mix(in oklab, var(--tq-gold) 16%, transparent)" }}><Trophy size={20} /></span>
                  <div className="min-w-0">
                    <p className="tq-label" style={{ color: "var(--tq-gold)" }}>Personal best</p>
                    <p className="text-sm">{rec}</p>
                  </div>
                </div>
              ))}
              {s.achievements.map((a) => (
                <div key={a.id} className="tq-card p-3.5 flex items-center gap-3">
                  <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: TIER_COLOR[a.tier], background: `color-mix(in oklab, ${TIER_COLOR[a.tier]} 16%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${TIER_COLOR[a.tier]} 45%, transparent)` }}><Icon name={a.icon} size={20} /></span>
                  <div className="min-w-0">
                    <p className="tq-label" style={{ color: TIER_COLOR[a.tier] }}>Achievement · {a.tier}</p>
                    <p className="tq-display font-semibold truncate">{a.name}</p>
                    <p className="text-xs tq-dim truncate" title={a.text}>{a.text}</p>
                  </div>
                </div>
              ))}
              {s.missions.map((m) => (
                <div key={m.id} className="tq-card p-3.5 flex items-center gap-3">
                  <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: "var(--tq-ok)", background: "color-mix(in oklab, var(--tq-ok) 16%, transparent)" }}><CalendarCheck size={20} /></span>
                  <div className="min-w-0">
                    <p className="tq-label" style={{ color: "var(--tq-ok)" }}>Mission done</p>
                    <p className="tq-display font-semibold truncate">{m.title}</p>
                    <p className="text-xs tq-dim">+{m.xp} XP · +{m.coins} coins</p>
                  </div>
                </div>
              ))}
              {(s.dailyBonus || s.weeklyBonus) && (
                <div className="tq-card p-3.5 flex items-center gap-3">
                  <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: "var(--tq-gold)", background: "color-mix(in oklab, var(--tq-gold) 16%, transparent)" }}><Coins size={20} /></span>
                  <div className="min-w-0">
                    <p className="tq-label" style={{ color: "var(--tq-gold)" }}>{s.weeklyBonus ? "Week complete" : "Day complete"}</p>
                    <p className="text-sm">Every {s.weeklyBonus ? "weekly" : "daily"} mission is done. The bonus is yours.</p>
                  </div>
                </div>
              )}
              {s.items.map((it) => (
                <button type="button" key={it.id} className="tq-card p-3.5 flex items-center gap-3" style={{ ["--tone" as string]: RARITY_COLOR[it.rarity] }} onClick={() => game().go({ name: "rewards", tab: "shop" })}>
                  <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: RARITY_COLOR[it.rarity], background: `color-mix(in oklab, ${RARITY_COLOR[it.rarity]} 16%, transparent)` }}><Unlock size={20} /></span>
                  <div className="min-w-0">
                    <p className="tq-label" style={{ color: RARITY_COLOR[it.rarity] }}>Unlocked · {KIND_NAME[it.kind]}</p>
                    <p className="tq-display font-semibold truncate">{it.name}</p>
                    <p className="text-xs tq-dim truncate">{it.text}</p>
                  </div>
                </button>
              ))}
              {newFacts > 0 && (
                <div className="tq-card p-3.5 flex items-center gap-3">
                  <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: "#38bdf8", background: "color-mix(in oklab, #38bdf8 16%, transparent)" }}><Lightbulb size={20} /></span>
                  <div className="min-w-0">
                    <p className="tq-label" style={{ color: "#38bdf8" }}>Knowledge</p>
                    <p className="text-sm">{newFacts} new fact{newFacts === 1 ? "" : "s"} in your collection ({Object.keys(inventory.facts).length} in all){result.recall ? ` · ${result.recall.right} of ${result.recall.asked} recalled` : ""}.</p>
                  </div>
                </div>
              )}
              {s.newChapter && (
                <div className="tq-card p-3.5 flex items-center gap-3">
                  <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: "#fb923c", background: "color-mix(in oklab, #fb923c 16%, transparent)" }}><Icon name="BookOpen" size={20} /></span>
                  <div className="min-w-0">
                    <p className="tq-label" style={{ color: "#fb923c" }}>Adventure</p>
                    <p className="text-sm">Chapter finished. The next one is open.</p>
                  </div>
                </div>
              )}
            </div>
          </Panel>
        )}

        {/* ---------------------------------------------------------------- what to work on */}
        {(missed.length > 0 || st.missed.length > 0) && (
          <Panel className="col-span-12 p-5">
            <div className="grid md:grid-cols-2 gap-5">
              {missed.length > 0 && (
                <div>
                  <div className="tq-label mb-2">Keys that slipped</div>
                  <div className="flex flex-wrap gap-2">
                    {missed.map((k) => (
                      <span key={k.ch} className="inline-flex items-center gap-2 h-9 pl-1 pr-3 rounded-xl" style={{ background: "var(--tq-raise)", border: "1px solid var(--tq-line)" }} title={k.finger ? FINGER_NAME[k.finger] : undefined}>
                        <span className="h-7 min-w-7 px-1.5 rounded-lg inline-flex items-center justify-center text-[13px] font-semibold" style={{ fontFamily: "var(--tq-mono)", color: "var(--tq-bad)", background: "color-mix(in oklab, var(--tq-bad) 16%, transparent)" }}>{keyName(k.ch)}</span>
                        <span className="tq-num text-xs tq-dim">×{k.misses}</span>
                      </span>
                    ))}
                  </div>
                  <p className="text-xs tq-dim mt-2">The Training Lab builds its next drill around these.</p>
                </div>
              )}
              {st.missed.length > 0 && (
                <div>
                  <div className="tq-label mb-2">Words with a mistake</div>
                  <div className="flex flex-wrap gap-1.5">
                    {st.missed.slice(0, 16).map((w, i) => (
                      <span key={`${w}${i}`} className="px-2 h-6 inline-flex items-center rounded-md text-[12px]" style={{ fontFamily: "var(--tq-mono)", background: "var(--tq-raise)", color: "var(--tq-ink2)" }}>{w}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Panel>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
        {next && !failed && (
          <Btn variant="primary" size="lg" icon={<ArrowRight size={18} />} onClick={next.run}>
            {next.label}
            <span className="tq-kbd ml-1" style={{ color: "#04121a", borderColor: "rgba(4,18,26,0.35)", background: "rgba(255,255,255,0.25)" }}>Enter</span>
          </Btn>
        )}
        <Btn variant={next && !failed ? "default" : "primary"} size="lg" icon={<RotateCcw size={17} />} onClick={again}>
          {failed ? "Try again" : "Play again"}
          {!(next && !failed) && <span className="tq-kbd ml-1" style={{ color: "#04121a", borderColor: "rgba(4,18,26,0.35)", background: "rgba(255,255,255,0.25)" }}>Enter</span>}
        </Btn>
        {next && failed && (
          <Btn size="lg" icon={<ArrowRight size={17} />} onClick={next.run}>
            {next.label}
          </Btn>
        )}
        {missed.length >= 2 && result.mode !== "trainer" && (
          <Btn size="lg" icon={<Icon name="Dumbbell" size={17} />} onClick={() => game().play({ mode: "trainer", drill: "weak", words: 40, keys: missed.slice(0, 4).map((k) => k.ch).filter((c) => /[a-z]/i.test(c)).join("") || undefined } as RoundSpec)}>
            Drill these keys
          </Btn>
        )}
        <Btn variant="ghost" size="lg" icon={<Home size={17} />} onClick={home}>
          Dashboard
        </Btn>
      </div>
    </div>
  );
}
