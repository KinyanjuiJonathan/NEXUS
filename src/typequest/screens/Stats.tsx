import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArrowDownRight, ArrowUpRight, Check, Minus, X } from "lucide-react";
import { fingerReport, groupMastery, hardPairs, heatmap, keyMastery, keyboardMastery, letterMastery, punctuationMastery, topConfusions } from "../core/keystats";
import { FINGER_COLOR, FINGER_NAME, FINGER_SHORT, KEY_ROWS, LETTERS, charInfo } from "../core/layout";
import { ladder } from "../core/plans";
import { addDays } from "../core/progression";
import { bestSpeed, change, fillDays, modeTotals, signed, spanOf, SPEED_SECONDS } from "../select";
import { game, useGame, useRankReport, useToday, type StatsTab } from "../store";
import { dayLabel, durationLabel, timeLabel } from "../time";
import { MODE_NAME, type ModeId, type Session } from "../types";
import { BarChart, LineChart } from "../ui/charts";
import { Icon, MODE_COLOR, MODE_ICON } from "../ui/icons";
import { Bar, Btn, Chip, Choice, Empty, Panel, SectionTitle, cx } from "../ui/kit";

/**
 * Analytics: how the typing is going over time, key by key and finger by
 * finger, every round that was played, and where the player stands.
 */

const TABS: { value: StatsTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "keys", label: "Keys and fingers" },
  { value: "history", label: "Rounds" },
  { value: "ladder", label: "Records and rivals" },
];

function Tile({ label, value, unit, sub, tone }: { label: string; value: string; unit?: string; sub?: string; tone?: string }) {
  return (
    <div className="tq-well px-4 py-3 min-w-0">
      <div className="tq-label truncate">{label}</div>
      <div className="tq-num text-[24px] font-semibold leading-none mt-2" style={{ color: tone }}>
        {value}
        {unit && <span className="text-[11.5px] tq-dim font-medium ml-1">{unit}</span>}
      </div>
      {sub && <div className="text-[11px] tq-dim mt-1.5 truncate" title={sub}>{sub}</div>}
    </div>
  );
}

function Delta({ label, speed, accuracy, note }: { label: string; speed: number | null; accuracy: number | null; note: string }) {
  const icon = speed == null ? <Minus size={16} /> : speed >= 0.05 ? <ArrowUpRight size={16} /> : speed <= -0.05 ? <ArrowDownRight size={16} /> : <Minus size={16} />;
  const tone = speed == null ? "var(--tq-dim)" : speed >= 0.05 ? "var(--tq-ok)" : speed <= -0.05 ? "var(--tq-gold)" : "var(--tq-dim)";
  return (
    <div className="tq-well px-4 py-3">
      <div className="tq-label">{label}</div>
      <div className="flex items-center gap-2 mt-2" style={{ color: tone }}>
        {icon}
        <span className="tq-num text-[22px] font-semibold leading-none">{signed(speed)}</span>
        <span className="text-[11.5px] tq-dim">WPM</span>
        <span className="tq-num text-[13px] font-semibold ml-2" style={{ color: accuracy == null ? "var(--tq-dim)" : accuracy >= 0 ? "var(--tq-ok)" : "var(--tq-gold)" }}>{signed(accuracy)}%</span>
      </div>
      <div className="text-[11px] tq-dim mt-1.5">{note}</div>
    </div>
  );
}

// ------------------------------------------------------------------ overview

function Overview() {
  const state = useGame((s) => s.state);
  const sessions = useGame((s) => s.sessions);
  const days = useGame((s) => s.days);
  const today = useToday();
  const report = useRankReport();
  const [range, setRange] = useState(30);
  const { totals } = state.profile;
  const counters = state.records.counters;

  const from = addDays(today.day, -(range - 1));
  const filled = useMemo(() => fillDays(days, from, today.day), [days, from, today.day]);
  const span = useMemo(() => spanOf(days, from, today.day), [days, from, today.day]);
  const modes = useMemo(() => modeTotals(sessions.filter((s) => s.day >= from)), [sessions, from]);
  const d1 = spanOf(days, today.day, today.day);
  const d0 = spanOf(days, addDays(today.day, -1), addDays(today.day, -1));
  const w1 = spanOf(days, addDays(today.day, -6), today.day);
  const w0 = spanOf(days, addDays(today.day, -13), addDays(today.day, -7));
  const m1 = spanOf(days, addDays(today.day, -29), today.day);
  const m0 = spanOf(days, addDays(today.day, -59), addDays(today.day, -30));
  const labels = filled.map((d) => dayLabel(d.day).replace(/^\w+ /, ""));

  if (!totals.sessions) return <Empty icon="Activity" title="Nothing to chart yet" text="Play a round and this page starts filling in: speed, accuracy, every key and every finger." action={<Btn variant="primary" onClick={() => game().go({ name: "modes" })}>Choose a game</Btn>} />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Tile label="Current speed" value={report.form.rounds ? `${Math.round(report.form.wpm)}` : "–"} unit="WPM" sub={report.form.rounds ? `Recent form, ${report.form.rounds} rounds` : "After a few measured rounds"} tone="var(--tq-a)" />
        <Tile label={`Average, ${range} days`} value={span.wpm ? span.wpm.toFixed(1) : "–"} unit="WPM" sub="Everything typed in that time" />
        <Tile label="Highest speed" value={counters["wpm.best"] ? `${Math.round(counters["wpm.best"])}` : "–"} unit="WPM" sub={span.bestWpm ? `Best in ${range} days: ${Math.round(span.bestWpm)}` : undefined} tone="var(--tq-gold)" />
        <Tile label={`Accuracy, ${range} days`} value={span.accuracy ? span.accuracy.toFixed(1) : "–"} unit="%" sub={totals.keystrokes ? `All time: ${(((totals.keystrokes - totals.errors) / totals.keystrokes) * 100).toFixed(1)}%` : undefined} tone={span.accuracy >= 96 ? "var(--tq-ok)" : undefined} />
        <Tile label="Practice time" value={durationLabel(totals.timeMs)} sub={`${Math.round(span.minutes)} min in ${range} days, on ${span.days} day${span.days === 1 ? "" : "s"}`} />
        <Tile label="Rounds played" value={totals.sessions.toLocaleString("en")} sub={`${totals.words.toLocaleString("en")} words typed`} />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Correct keystrokes" value={(totals.keystrokes - totals.errors).toLocaleString("en")} tone="var(--tq-ok)" />
        <Tile label="Incorrect keystrokes" value={totals.errors.toLocaleString("en")} sub="Every wrong key, corrected or not" tone="var(--tq-bad)" />
        <Tile label="Longest correct streak" value={(counters["clean.best"] ?? 0).toLocaleString("en")} unit="keys" />
        <Tile label="Even rhythm" value={report.form.consistency ? `${report.form.consistency}` : "–"} unit="/ 100" sub="How steady the gaps between keys are" />
      </div>

      <Panel className="p-5">
        <SectionTitle icon="Activity" title="Speed and accuracy by day" sub="Hover for the figures" right={<Choice size="sm" value={range} onChange={setRange} options={[{ value: 7, label: "Week" }, { value: 30, label: "Month" }, { value: 90, label: "3 months" }]} />} />
        <LineChart
          labels={labels}
          series={[
            { name: "Best speed", color: "var(--tq-a)", values: filled.map((d) => (d.sessions ? Math.round(d.bestWpm) : null)), unit: " WPM" },
            { name: "Average speed", color: "var(--tq-b)", values: filled.map((d) => (d.sessions && d.durationMs ? Math.round((d.chars / 5 / (d.durationMs / 60_000)) * 10) / 10 : null)), unit: " WPM" },
            { name: "Accuracy", color: "var(--tq-ok)", values: filled.map((d) => (d.keystrokes ? Math.round(d.accuracy * 10) / 10 : null)), unit: "%", percent: true },
          ]}
          height={230}
          empty="No rounds in this period."
        />
        <div className="flex flex-wrap gap-4 mt-2 text-[11.5px] tq-dim">
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: "var(--tq-a)" }} /> Best speed of the day</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: "var(--tq-b)" }} /> Average speed</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: "var(--tq-ok)" }} /> Accuracy (dashed, 0 to 100%)</span>
        </div>
      </Panel>

      <div className="grid grid-cols-12 gap-4">
        <Panel className="col-span-12 lg:col-span-7 p-5">
          <SectionTitle icon="Timer" title="Minutes practised" sub={`The line is your daily goal of ${today.goal} minutes`} />
          <BarChart values={filled.map((d) => Math.round((d.durationMs / 60_000) * 10) / 10)} labels={labels} unit=" min" goal={today.goal} height={170} empty="No practice in this period." />
        </Panel>
        <div className="col-span-12 lg:col-span-5 grid gap-3 content-start">
          <Delta label="Today against yesterday" speed={change(d1.wpm, d0.wpm)} accuracy={change(d1.accuracy, d0.accuracy)} note={d1.days && d0.days ? "Average speed and accuracy" : "Needs practice on both days"} />
          <Delta label="This week against last" speed={change(w1.wpm, w0.wpm)} accuracy={change(w1.accuracy, w0.accuracy)} note={w1.days && w0.days ? `${w1.days} and ${w0.days} practice days` : "Needs practice in both weeks"} />
          <Delta label="This month against last" speed={change(m1.wpm, m0.wpm)} accuracy={change(m1.accuracy, m0.accuracy)} note={m1.days && m0.days ? `${m1.days} and ${m0.days} practice days` : "Needs practice in both months"} />
        </div>
      </div>

      <Panel className="p-5">
        <SectionTitle icon="Gamepad2" title="By game mode" sub={`Counted rounds in the last ${range} days`} />
        {modes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="tq-label text-left">
                  <th className="py-2 pr-3 font-semibold">Mode</th>
                  <th className="py-2 px-3 font-semibold text-right">Rounds</th>
                  <th className="py-2 px-3 font-semibold text-right">Time</th>
                  <th className="py-2 px-3 font-semibold text-right">Average</th>
                  <th className="py-2 px-3 font-semibold text-right">Best</th>
                  <th className="py-2 pl-3 font-semibold text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {modes.map((m) => (
                  <tr key={m.mode} style={{ borderTop: "1px solid var(--tq-line)" }}>
                    <td className="py-2 pr-3">
                      <span className="inline-flex items-center gap-2">
                        <span style={{ color: MODE_COLOR[m.mode] }}><Icon name={MODE_ICON[m.mode]} size={15} /></span>
                        {MODE_NAME[m.mode]}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right tq-num">{m.rounds}</td>
                    <td className="py-2 px-3 text-right tq-num">{durationLabel(m.timeMs)}</td>
                    <td className="py-2 px-3 text-right tq-num">{m.avgWpm.toFixed(1)}</td>
                    <td className="py-2 px-3 text-right tq-num font-semibold" style={{ color: "var(--tq-gold)" }}>{m.bestWpm ? Math.round(m.bestWpm) : "–"}</td>
                    <td className="py-2 pl-3 text-right tq-num">{m.accuracy.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm tq-dim">No counted rounds in this period.</p>
        )}
      </Panel>
    </div>
  );
}

// ------------------------------------------------------------------ keys and fingers

type Metric = "mastery" | "accuracy" | "speed";

/** Red through amber to green, for a value from 0 (bad) to 1 (good). */
const heat = (v: number) => `hsl(${Math.round(Math.max(0, Math.min(1, v)) * 140)} 78% 52%)`;

function Keys() {
  const keys = useGame((s) => s.state.keys);
  const [metric, setMetric] = useState<Metric>("mastery");
  const map = useMemo(() => heatmap(keys), [keys]);
  const fingers = useMemo(() => fingerReport(keys), [keys]);
  const pairs = useMemo(() => hardPairs(keys, 8), [keys]);
  const confusions = useMemo(() => topConfusions(keys, 6), [keys]);
  const seen = Object.keys(map).length;
  const good = (k: { accuracy: number; mastery: number; ms: number }) => (metric === "mastery" ? k.mastery / 100 : metric === "accuracy" ? (k.accuracy - 80) / 20 : k.ms ? 1 - (k.ms - 160) / 500 : 0.5);

  if (!seen) return <Empty icon="Keyboard" title="No keys measured yet" text="After your first rounds, every key shows here in the colour of how well you know it." />;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Tile label="Letters" value={`${Math.round(letterMastery(keys))}`} unit="/ 100" sub="Mastery of the 26 letters" tone="var(--tq-a)" />
        <Tile label="Whole keyboard" value={`${Math.round(keyboardMastery(keys))}`} unit="/ 100" sub="Letters, numbers and symbols" />
        <Tile label="Punctuation and capitals" value={`${Math.round(punctuationMastery(keys))}`} unit="/ 100" sub="Marks and the Shift key" />
      </div>

      <Panel className="p-5">
        <SectionTitle icon="Keyboard" title="Keyboard heat map" sub="Hover a key for its figures" right={<Choice size="sm" value={metric} onChange={setMetric} options={[{ value: "mastery", label: "Mastery" }, { value: "accuracy", label: "Accuracy" }, { value: "speed", label: "Speed" }]} />} />
        <div className="tq-kb" style={{ ["--u" as string]: "clamp(24px, 3.6vw, 46px)" }}>
          {KEY_ROWS.map((row, r) => (
            <div key={r} className="tq-kb-row" style={r === 4 ? { justifyContent: "center" } : undefined}>
              {row.map((k) => {
                const m = map[k.code];
                const c = m ? heat(good(m)) : "var(--tq-faint)";
                return (
                  <div
                    key={k.code}
                    className={cx("tq-key", k.label && "wide")}
                    style={{ "--w": k.w, "--f": c, ...(m ? { background: `color-mix(in oklab, ${c} 34%, var(--tq-bg2))`, color: "#fff", borderColor: c } : {}) } as CSSProperties}
                    title={m ? `${(k.label || k.base).toUpperCase()} · ${FINGER_NAME[k.finger]}\nMastery ${Math.round(m.mastery)} of 100 · ${m.accuracy.toFixed(1)}% right${m.ms ? ` · ${Math.round(m.ms)} ms to reach` : ""} · typed ${m.seen.toLocaleString("en")} times` : k.label ? k.label : `${k.base.toUpperCase()} · not typed yet`}
                  >
                    {k.label ? (k.label === "Space" ? "" : k.label) : k.base.toUpperCase()}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-center gap-3 mt-4 text-[11.5px] tq-dim">
          <span>{metric === "speed" ? "Slow" : "Weak"}</span>
          <span className="h-2 w-44 rounded-full" style={{ background: `linear-gradient(90deg, ${heat(0)}, ${heat(0.5)}, ${heat(1)})` }} />
          <span>{metric === "speed" ? "Fast" : "Strong"}</span>
          <span className="ml-4 inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded" style={{ background: "var(--tq-faint)" }} /> Not typed yet</span>
        </div>
      </Panel>

      <div className="grid grid-cols-12 gap-4">
        <Panel className="col-span-12 lg:col-span-7 p-5">
          <SectionTitle icon="Hand" title="Finger by finger" sub="Estimated from the keys each finger should type" />
          <div className="flex items-end justify-center gap-2.5 h-[170px]">
            {fingers.map((f, i) => (
              <div key={f.finger} className={cx("flex flex-col items-center justify-end h-full w-12", i === 4 && "ml-6")} title={`${FINGER_NAME[f.finger]}\n${f.seen ? `Mastery ${Math.round(f.mastery)} of 100 · ${f.accuracy.toFixed(1)}% right${f.ms ? ` · ${Math.round(f.ms)} ms` : ""}${f.weakest ? ` · weakest key: ${f.weakest.toUpperCase()}` : ""}` : "No keys typed yet"}`}>
                <span className="tq-num text-[12px] font-semibold mb-1" style={{ color: f.seen ? FINGER_COLOR[f.finger] : "var(--tq-faint)" }}>{f.seen ? Math.round(f.mastery) : "–"}</span>
                <span className="w-9 rounded-t-full" style={{ height: `${Math.max(6, f.seen ? f.mastery : 6)}%`, background: f.seen ? `linear-gradient(180deg, ${FINGER_COLOR[f.finger]}, color-mix(in oklab, ${FINGER_COLOR[f.finger]} 35%, transparent))` : "var(--tq-raise)", transition: "height 0.6s" }} />
                <span className="text-[10px] tq-dim mt-1.5 text-center leading-tight">{FINGER_SHORT[f.finger]}</span>
              </div>
            ))}
          </div>
          <p className="text-[11.5px] tq-dim mt-3">The game cannot see which finger really pressed a key. A finger that looks weak may be one that is not being used for its own keys: the on-screen keyboard shows which finger each key belongs to.</p>
        </Panel>

        <Panel className="col-span-12 lg:col-span-5 p-5">
          <SectionTitle icon="CaseSensitive" title="Capitals, marks and numbers" />
          <ul className="space-y-3">
            {(
              [
                ["Capital letters", keys.caps],
                ["Punctuation", keys.punct],
                ["Numbers", keys.digits],
                ["Symbols", keys.symbols],
              ] as const
            ).map(([label, g]) => {
              const total = g.h + g.m;
              return (
                <li key={label}>
                  <div className="flex justify-between text-[12.5px]">
                    <span>{label}</span>
                    <span className="tq-num tq-dim">{total ? `${Math.round(groupMastery(g))} / 100 · ${((g.h / total) * 100).toFixed(1)}% right` : "not typed yet"}</span>
                  </div>
                  <Bar value={total ? groupMastery(g) / 100 : 0} height={6} className="mt-1.5" />
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Panel className="p-5">
        <SectionTitle icon="Type" title="Letter mastery" sub="Each letter, 0 to 100" />
        <div className="flex items-end gap-[5px] h-[130px]">
          {Array.from(LETTERS).map((ch) => {
            const m = keyMastery(keys.keys[ch]);
            const k = keys.keys[ch];
            const finger = charInfo(ch)?.finger;
            return (
              <div key={ch} className="flex-1 flex flex-col items-center justify-end h-full min-w-0" title={k ? `${ch.toUpperCase()}: mastery ${Math.round(m)} · ${((k.h / Math.max(1, k.h + k.m)) * 100).toFixed(1)}% right · typed ${k.h + k.m} times` : `${ch.toUpperCase()}: not typed yet`}>
                <span className="w-full rounded-t-md" style={{ height: `${Math.max(3, m)}%`, background: k ? heat(m / 100) : "var(--tq-raise)", opacity: 0.9 }} />
                <span className="text-[11px] font-semibold mt-1.5" style={{ fontFamily: "var(--tq-mono)", color: finger ? FINGER_COLOR[finger] : undefined }}>{ch.toUpperCase()}</span>
              </div>
            );
          })}
        </div>
      </Panel>

      <div className="grid grid-cols-12 gap-4">
        <Panel className="col-span-12 md:col-span-6 p-5">
          <SectionTitle icon="Shuffle" title="Hard letter pairs" sub="Slow, or often wrong" />
          {pairs.length ? (
            <ul className="space-y-2">
              {pairs.map((p) => (
                <li key={p.pair} className="flex items-center gap-3 text-[12.5px]">
                  <span className="h-8 px-2.5 rounded-lg inline-flex items-center text-[14px] font-semibold tracking-widest" style={{ fontFamily: "var(--tq-mono)", background: "var(--tq-raise)" }}>{p.pair.toUpperCase()}</span>
                  <span className="tq-dim flex-1">{p.ms ? `${p.ms} ms between them` : "rarely right"}</span>
                  {p.errorRate > 0.02 && <Chip tone="var(--tq-bad)">{Math.round(p.errorRate * 100)}% wrong</Chip>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm tq-dim">No pair stands out yet.</p>
          )}
        </Panel>
        <Panel className="col-span-12 md:col-span-6 p-5">
          <SectionTitle icon="Crosshair" title="Keys you mix up" sub="What was pressed in place of what" />
          {confusions.length ? (
            <ul className="space-y-2">
              {confusions.map((c) => (
                <li key={`${c.expected}${c.typed}`} className="flex items-center gap-2.5 text-[12.5px]">
                  <span className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[14px] font-semibold" style={{ fontFamily: "var(--tq-mono)", color: "var(--tq-bad)", background: "color-mix(in oklab, var(--tq-bad) 15%, transparent)" }}>{c.typed === " " ? "␣" : c.typed.toUpperCase()}</span>
                  <span className="tq-dim">instead of</span>
                  <span className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[14px] font-semibold" style={{ fontFamily: "var(--tq-mono)", color: "var(--tq-ok)", background: "color-mix(in oklab, var(--tq-ok) 15%, transparent)" }}>{c.expected === " " ? "␣" : c.expected.toUpperCase()}</span>
                  <span className="tq-num tq-dim ml-auto">{c.count} times</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm tq-dim">No two keys are being confused.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ rounds

function Review({ id, onClose }: { id: string; onClose: () => void }) {
  const zone = useGame((s) => s.nexus.homeZone);
  const hour12 = useGame((s) => s.nexus.hour12);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    let gone = false;
    setSession(undefined);
    void (game().backend()?.session(id) ?? Promise.resolve(null)).then((s) => !gone && setSession(s)).catch(() => !gone && setSession(null));
    return () => {
      gone = true;
    };
  }, [id]);
  if (session === undefined) return <Panel className="p-5 text-sm tq-dim">Loading the round…</Panel>;
  if (!session) return <Panel className="p-5 text-sm tq-dim">This round is no longer stored.</Panel>;
  const d = session.detail;
  const slips = d ? Object.entries(d.stats.keys).filter(([, k]) => k.m > 0).sort((a, b) => b[1].m - a[1].m).slice(0, 8) : [];
  return (
    <Panel className="p-5" lit>
      <div className="flex items-start gap-3">
        <span className="h-10 w-10 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: MODE_COLOR[session.mode], background: `color-mix(in oklab, ${MODE_COLOR[session.mode]} 15%, transparent)` }}><Icon name={MODE_ICON[session.mode]} size={19} /></span>
        <div className="min-w-0 flex-1">
          <p className="tq-label">{dayLabel(session.day, "long")} · {timeLabel(session.startedAt, zone, hour12)}</p>
          <h3 className="tq-display text-[17px] font-semibold truncate">{d?.title ?? MODE_NAME[session.mode]}</h3>
        </div>
        <button type="button" className="tq-icon-btn" aria-label="Close" onClick={onClose}><X size={16} /></button>
      </div>
      <div className="grid grid-cols-4 gap-3 mt-4">
        <Tile label="Speed" value={session.wpm.toFixed(1)} unit="WPM" tone="var(--tq-a)" />
        <Tile label="Accuracy" value={session.accuracy.toFixed(1)} unit="%" />
        <Tile label="Time" value={durationLabel(session.durationMs)} />
        <Tile label="Earned" value={`+${session.xp}`} unit="XP" />
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        <Chip>Raw {Math.round(session.rawWpm)} WPM</Chip>
        <Chip>Rhythm {Math.round(session.consistency) || "–"}</Chip>
        <Chip>{session.chars.toLocaleString("en")} characters</Chip>
        <Chip tone={session.errors ? "var(--tq-bad)" : "var(--tq-ok)"}>{session.errors} mistake{session.errors === 1 ? "" : "s"}</Chip>
        <Chip>Combo {session.maxCombo}</Chip>
        {session.score > 0 && <Chip tone="var(--tq-gold)">{session.score.toLocaleString("en")} points</Chip>}
        {!session.completed && <Chip tone="var(--tq-gold)">Not finished</Chip>}
        {!session.counted && <Chip tone="var(--tq-gold)" title={d?.note}>Not counted</Chip>}
      </div>
      {d && d.stats.timeline.length >= 4 && (
        <div className="mt-4">
          <div className="tq-label mb-1">Speed through the round</div>
          <LineChart height={140} labels={d.stats.timeline.map((_, i) => durationLabel((i + 1) * d.stats.bucketMs))} series={[{ name: "Speed", color: "var(--tq-a)", values: d.stats.timeline, unit: " WPM" }]} />
        </div>
      )}
      {slips.length > 0 && (
        <div className="mt-4">
          <div className="tq-label mb-2">Keys that slipped</div>
          <div className="flex flex-wrap gap-2">
            {slips.map(([ch, k]) => (
              <span key={ch} className="inline-flex items-center gap-1.5 h-8 pl-1 pr-2.5 rounded-lg" style={{ background: "var(--tq-raise)" }}>
                <span className="h-6 min-w-6 px-1 rounded-md inline-flex items-center justify-center text-[12px] font-semibold" style={{ fontFamily: "var(--tq-mono)", color: "var(--tq-bad)", background: "color-mix(in oklab, var(--tq-bad) 15%, transparent)" }}>{ch === " " ? "Space" : ch === "\n" ? "Enter" : ch.toUpperCase()}</span>
                <span className="tq-num text-[11px] tq-dim">×{k.m}</span>
              </span>
            ))}
          </div>
        </div>
      )}
      {d && d.stats.missed.length > 0 && (
        <div className="mt-4">
          <div className="tq-label mb-2">Words with a mistake</div>
          <p className="text-[12.5px]" style={{ fontFamily: "var(--tq-mono)", color: "var(--tq-ink2)" }}>{d.stats.missed.join("  ")}</p>
        </div>
      )}
      {d?.sample && (
        <div className="mt-4">
          <div className="tq-label mb-2">What was typed</div>
          <p className="text-[12.5px] leading-relaxed whitespace-pre-wrap max-h-28 overflow-hidden tq-dim" style={{ fontFamily: "var(--tq-mono)" }}>{d.sample}{d.sample.length >= 400 ? "…" : ""}</p>
        </div>
      )}
    </Panel>
  );
}

function History({ sessionId }: { sessionId?: string }) {
  const sessions = useGame((s) => s.sessions);
  const total = useGame((s) => s.totalSessions);
  const zone = useGame((s) => s.nexus.homeZone);
  const hour12 = useGame((s) => s.nexus.hour12);
  const [mode, setMode] = useState<ModeId | "all">("all");
  const [open, setOpen] = useState<string | null>(sessionId ?? null);
  const [limit, setLimit] = useState(60);
  const modes = useMemo(() => [...new Set(sessions.map((s) => s.mode))], [sessions]);
  const list = useMemo(() => sessions.filter((s) => mode === "all" || s.mode === mode), [sessions, mode]);

  if (!sessions.length) return <Empty icon="ScrollText" title="No rounds yet" text="Every round you play is kept here and can be opened again." />;

  return (
    <div className="grid grid-cols-12 gap-4 items-start">
      <Panel className={cx("p-5", open ? "col-span-12 lg:col-span-6" : "col-span-12")}>
        <SectionTitle icon="ScrollText" title="Rounds" sub={`${total.toLocaleString("en")} played in all · the last six months are listed`} />
        <div className="mb-3">
          <Choice size="sm" value={mode} onChange={setMode} options={[{ value: "all" as const, label: "All" }, ...modes.map((m) => ({ value: m, label: MODE_NAME[m] }))]} />
        </div>
        <ul>
          {list.slice(0, limit).map((s, i) => {
            const newDay = i === 0 || list[i - 1].day !== s.day;
            return (
              <li key={s.id}>
                {newDay && <div className="tq-label pt-3 pb-1.5">{dayLabel(s.day, "long")}</div>}
                <button type="button" className={cx("w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors hover:bg-[var(--tq-raise)]", open === s.id && "bg-[var(--tq-raise)]")} onClick={() => setOpen(open === s.id ? null : s.id)}>
                  <span style={{ color: MODE_COLOR[s.mode] }}><Icon name={MODE_ICON[s.mode]} size={16} /></span>
                  <span className="tq-num text-[11.5px] tq-dim w-[62px]">{timeLabel(s.startedAt, zone, hour12)}</span>
                  <span className="flex-1 min-w-0 text-[13px] truncate">{MODE_NAME[s.mode]}{!s.completed ? <span className="tq-dim"> · not finished</span> : null}{!s.counted ? <span className="tq-dim"> · not counted</span> : null}</span>
                  <span className="tq-num text-[13px] font-semibold w-[70px] text-right" style={{ color: "var(--tq-a)" }}>{s.wpm.toFixed(0)} <span className="text-[10.5px] tq-dim font-medium">WPM</span></span>
                  <span className="tq-num text-[12.5px] w-[54px] text-right" style={{ color: s.accuracy >= 96 ? "var(--tq-ok)" : s.accuracy >= 90 ? "var(--tq-ink2)" : "var(--tq-gold)" }}>{s.accuracy.toFixed(1)}%</span>
                  <span className="tq-num text-[11.5px] tq-dim w-[56px] text-right tq-hide-narrow">{durationLabel(s.durationMs)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {list.length > limit && (
          <Btn size="sm" variant="ghost" className="mt-3" onClick={() => setLimit(limit + 100)}>
            Show more ({list.length - limit} left)
          </Btn>
        )}
      </Panel>
      {open && (
        <div className="col-span-12 lg:col-span-6 lg:sticky lg:top-2">
          <Review id={open} onClose={() => setOpen(null)} />
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ records and rivals

function Ladder() {
  const state = useGame((s) => s.state);
  const report = useRankReport();
  const { records } = state;
  const c = records.counters;
  const best = Math.max(bestSpeed(records, 60)?.wpm ?? 0, c["wpm.best60"] ?? 0);
  const rivals = useMemo(() => ladder(best), [best]);
  const rows = useMemo(() => {
    const list: ({ you: true; wpm: number } | { you: false; rival: (typeof rivals)[number]["rival"]; beaten: boolean })[] = rivals.map((r) => ({ you: false as const, ...r }));
    const at = list.findIndex((r) => !r.you && !r.beaten);
    list.splice(at < 0 ? list.length : at, 0, { you: true, wpm: best });
    return list.reverse();
  }, [rivals, best]);

  return (
    <div className="grid grid-cols-12 gap-4 items-start">
      <div className="col-span-12 lg:col-span-7 space-y-4">
        <Panel className="p-5">
          <SectionTitle icon="Trophy" title="Speed test records" sub="Your best counted test of each length" />
          <div className="grid grid-cols-5 gap-2.5">
            {SPEED_SECONDS.map((sec) => {
              const b = bestSpeed(records, sec);
              return (
                <div key={sec} className="tq-well py-3 text-center">
                  <div className="tq-num text-[24px] font-bold" style={{ color: b ? "var(--tq-gold)" : "var(--tq-faint)" }}>{b ? Math.round(b.wpm) : "–"}</div>
                  <div className="text-[11px] tq-dim">{b ? `${b.accuracy.toFixed(1)}%` : "not yet"}</div>
                  <div className="tq-label mt-1.5">{sec >= 60 ? `${sec / 60} min` : `${sec} s`}</div>
                </div>
              );
            })}
          </div>
        </Panel>
        <Panel className="p-5">
          <SectionTitle icon="Medal" title="Personal bests" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <Tile label="Fastest round" value={c["wpm.best"] ? `${Math.round(c["wpm.best"])}` : "–"} unit="WPM" sub="30 seconds or longer, 90%+" tone="var(--tq-gold)" />
            <Tile label="Fastest full minute" value={c["wpm.best60"] ? `${Math.round(c["wpm.best60"])}` : "–"} unit="WPM" sub="At 95% accuracy or better" />
            <Tile label="Longest combo" value={`${c["combo.best"] ?? 0}`} unit="keys" />
            <Tile label="Longest clean run" value={`${c["clean.best"] ?? 0}`} unit="keys" />
            <Tile label="Flawless rounds" value={`${c["flawless"] ?? 0}`} sub="100 characters or more, no mistake" />
            <Tile label="Steadiest rhythm" value={c["steady.best"] ? `${Math.round(c["steady.best"])}` : "–"} unit="/ 100" />
            <Tile label="Race wins" value={`${c["race.wins"] ?? 0}`} sub={`${c["race.races"] ?? 0} races · ${c["race.nitro"] ?? 0} nitros`} />
            <Tile label="Best defence" value={c["defender.bestWave"] ? `Wave ${c["defender.bestWave"]}` : "–"} sub={`${(c["defender.kills"] ?? 0).toLocaleString("en")} destroyed`} />
            <Tile label="Ghost runs" value={`${c["hack.stealth"] ?? 0}`} sub="Code Hacker at 98% or better" />
          </div>
        </Panel>
        <Panel className="p-5">
          <SectionTitle icon="Shield" title="Shown across exercises" sub="Ranks ask for skill in several kinds of typing" />
          <div className="flex flex-wrap gap-2">
            {(["words", "sentences", "symbols", "programming", "endurance", "racing", "defence"] as const).map((d) => {
              const on = report.disciplines.includes(d);
              return <Chip key={d} tone={on ? "var(--tq-ok)" : undefined} icon={on ? <Check size={12} /> : undefined}>{d[0].toUpperCase() + d.slice(1)}</Chip>;
            })}
          </div>
          <p className="text-[11.5px] tq-dim mt-3">Lit: you have shown the speed and accuracy of your next rank in that kind of exercise.</p>
        </Panel>
      </div>

      <Panel className="col-span-12 lg:col-span-5 p-5">
        <SectionTitle icon="Swords" title="Rival ladder" sub="Computer typists, each with a speed of their own" />
        <ul className="space-y-1.5">
          {rows.map((r, i) =>
            r.you ? (
              <li key="you" className="flex items-center gap-3 px-3 py-2.5 rounded-xl tq-glow" style={{ background: "color-mix(in oklab, var(--tq-a) 12%, transparent)" }}>
                <span className="tq-num text-[12px] font-bold w-6" style={{ color: "var(--tq-a)" }}>{rows.length - i}</span>
                <span className="flex-1 tq-display font-bold" style={{ color: "var(--tq-a)" }}>You</span>
                <span className="tq-num font-semibold">{r.wpm ? Math.round(r.wpm) : "–"} <span className="text-[10.5px] tq-dim">WPM</span></span>
              </li>
            ) : (
              <li key={r.rival.id} className="flex items-center gap-3 px-3 py-2 rounded-xl" style={{ opacity: r.beaten ? 0.6 : 1 }} title={r.rival.line}>
                <span className="tq-num text-[12px] tq-dim w-6">{rows.length - i}</span>
                <i className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: r.rival.color }} />
                <span className="flex-1 min-w-0">
                  <span className="block tq-display font-semibold text-[13.5px]">{r.rival.name}</span>
                  <span className="block text-[11px] tq-dim truncate">{r.rival.line}</span>
                </span>
                {r.beaten && <Check size={14} style={{ color: "var(--tq-ok)" }} />}
                <span className="tq-num text-[13px] w-[70px] text-right">{r.rival.wpm} <span className="text-[10.5px] tq-dim">WPM</span></span>
              </li>
            ),
          )}
        </ul>
        <p className="text-[11.5px] tq-dim mt-3">You pass a rival by holding their speed for a full minute at 95% accuracy or better, in any measured mode. They also turn up as opponents on the Speed Highway.</p>
      </Panel>
    </div>
  );
}

export function Stats({ tab, sessionId }: { tab?: StatsTab; sessionId?: string }) {
  const [at, setAt] = useState<StatsTab>(sessionId ? "history" : (tab ?? "overview"));
  useEffect(() => {
    if (tab) setAt(tab);
  }, [tab]);
  return (
    <div className="tq-page tq-enter">
      <div className="mb-4">
        <Choice value={at} onChange={setAt} options={TABS} />
      </div>
      {at === "overview" ? <Overview /> : at === "keys" ? <Keys /> : at === "history" ? <History sessionId={sessionId} /> : <Ladder />}
    </div>
  );
}
