import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Heart, Pause, Radar, ShieldAlert } from "lucide-react";
import { sfx } from "../audio/sfx";
import { TextEngine } from "../core/engine";
import { comboInfo } from "../core/progression";
import { itemById } from "../core/rewards";
import { Collector } from "../core/stats";
import type { RoundSpec } from "../spec";
import { useGame } from "../store";
import { clockLabel } from "../time";
import { Hud } from "../ui/Hud";
import { Keyboard, type KeyboardHandle } from "../ui/Keyboard";
import { PauseMenu } from "../ui/PauseMenu";
import { TypingLane, type LaneHandle } from "../ui/TypingLane";
import { ZenBackdrop } from "../ui/ZenBackdrop";
import { Bar, Chip, Panel, cx } from "../ui/kit";
import type { TextOutcome, TextPlan, TextSave } from "./text";
import { useRound } from "./useRound";

/**
 * A round that is typed from its first character to its last (or until the
 * clock runs out): speed tests, drills, campaign missions and their bosses,
 * code, certification tests and Zen all run through here.
 */

interface Props {
  plan: TextPlan;
  spec: RoundSpec;
  save?: TextSave | null;
  onDone(o: TextOutcome): void;
  /** Keep (or forget, with null) what is needed to carry this round on later. */
  onSave(save: TextSave | null, progress: number): void;
  onQuit(): void;
  onRestart(): void;
}

export function TextRound({ plan, spec, save, onDone, onSave, onQuit, onRestart }: Props) {
  const settings = useGame((s) => s.state.settings);
  const kbSkin = useGame((s) => String(itemById(s.state.profile.equipped.keyboard)?.data.style ?? "classic"));
  const zenPlace = useGame((s) => itemById(s.state.profile.equipped.zen)?.data);
  const compact = settings.windowMode !== "window";
  const timed = plan.seconds != null;

  const engine = useMemo(() => {
    const opts = { gapCapMs: timed || plan.trace || plan.boss ? Infinity : 5000 };
    return save ? TextEngine.restore(save.engine, opts) : new TextEngine(plan.passage.text, plan.rules, new Collector(opts));
    // one engine per round: the round is remounted for a new attempt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const collector = engine.collector;

  const lane = useRef<LaneHandle>(null);
  const kb = useRef<KeyboardHandle>(null);
  const finished = useRef(false);
  const boss = useRef({ hp: save?.boss?.hp ?? plan.boss?.hp ?? 0, hearts: save?.boss?.hearts ?? plan.boss?.hearts ?? 0, charge: 0 });
  const trace = useRef(save?.trace ?? plan.trace?.seconds ?? 0);
  const [left, setLeft] = useState(timed ? plan.seconds! * 1000 : 0);
  const [view, setView] = useState({ hp: boss.current.hp, hearts: boss.current.hearts, charge: 0, trace: trace.current, errors: collector.errors, progress: engine.progress });
  const [kbUp, setKbUp] = useState(plan.guide === "full" || plan.guide === "plain");
  const [flash, setFlash] = useState(0);
  const [shake, setShake] = useState(0);
  const kbTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTick = useRef(0);
  const lastSave = useRef(0);
  const lastSecond = useRef(-1);

  /** How much one correct key pushes the boss's attack back: typing at the mission's pace holds it off. */
  const pushBack = plan.boss && plan.par ? 1 / (((plan.par.wpm * 5) / 60) * (plan.boss.attackMs / 1000)) : 0;

  const snapshot = (now: number): TextSave => ({
    spec,
    engine: engine.snapshot(now),
    passage: { ...plan.passage, text: engine.chars.join("") },
    ...(plan.boss ? { boss: { hp: boss.current.hp, hearts: boss.current.hearts } } : {}),
    ...(plan.trace ? { trace: trace.current } : {}),
  });

  const finish = (completed: boolean, failed: TextOutcome["failed"] = null, bossDefeated = false) => {
    if (finished.current) return;
    finished.current = true;
    const now = round.now();
    round.end();
    const stats = collector.finish(now, timed && completed ? plan.seconds! * 1000 : undefined);
    if (completed && !failed) sfx.finish();
    else sfx.fail();
    onDone({ stats, completed, startedAt: round.startedAt() || Date.now(), endedAt: Date.now(), taint: round.tainted(), failed, bossDefeated, text: engine.chars.join("") });
  };

  const topUp = () => {
    if (plan.more && engine.length - engine.pos < 150 && (timed || plan.endless || plan.boss)) {
      engine.append((plan.passage.code ? "\n\n" : " ") + plan.more());
      lane.current?.sync();
    }
  };

  const round = useRound({
    onStart: () => sfx.start(),
    onPause: (now) => {
      collector.pause(now);
      if (plan.resumable) onSave(snapshot(now), engine.progress);
    },
    onResume: (now) => {
      collector.resume(now);
      lastTick.current = now;
    },
    onKey: (key, now) => {
      const comboBefore = collector.combo;
      const out = engine.press(key, now);
      if (out.kind === "none") return;
      lane.current?.sync();
      if (out.kind === "correct") {
        sfx.key();
        const tier = comboInfo(out.combo).tier;
        if (tier > comboInfo(comboBefore).tier) {
          sfx.combo(tier);
          setFlash((n) => n + 1);
        }
        if (plan.boss) {
          const b = boss.current;
          b.hp = Math.max(0, b.hp - comboInfo(out.combo).mult);
          b.charge = Math.max(0, b.charge - pushBack);
          if (b.hp <= 0) return finish(true, null, true);
        }
      } else if (out.kind === "wrong") {
        sfx.error();
        lane.current?.miss();
        kb.current?.wrong(out.typed);
        setShake((n) => n + 1);
        if (plan.guide === "errors") {
          setKbUp(true);
          if (kbTimer.current) clearTimeout(kbTimer.current);
          kbTimer.current = setTimeout(() => setKbUp(false), 2600);
        }
        if (plan.boss) boss.current.charge += plan.boss.errorCharge;
        if (plan.trace) trace.current -= plan.trace.errorCost;
        if (plan.maxErrors && collector.errors >= plan.maxErrors) return finish(true, "errors");
      }
      if (engine.done) {
        if ((timed || plan.endless || plan.boss) && plan.more) topUp();
        else return finish(true);
      } else topUp();
      kb.current?.show(engine.expected || null);
    },
  });

  // the clock, the boss and the trace move a few times a second while the round is on
  useEffect(() => {
    if (round.phase !== "playing") return;
    lastTick.current = round.now();
    const iv = setInterval(() => {
      if (finished.current) return;
      const now = round.now();
      const dt = Math.min(500, now - lastTick.current);
      lastTick.current = now;
      if (timed) {
        const remaining = plan.seconds! * 1000 - collector.elapsed(now);
        setLeft(Math.max(0, remaining));
        const sec = Math.ceil(remaining / 1000);
        if (sec <= 5 && sec > 0 && sec !== lastSecond.current) {
          lastSecond.current = sec;
          sfx.tick();
        }
        if (remaining <= 0) return finish(true);
      }
      if (plan.boss) {
        const b = boss.current;
        b.charge += (dt / plan.boss.attackMs) * (b.hp < plan.boss.hp / 2 ? 1.15 : 1);
        if (b.charge >= 1) {
          b.charge = 0;
          b.hearts -= 1;
          sfx.hurt();
          setShake((n) => n + 1);
          if (b.hearts <= 0) return finish(true, "hearts");
        }
      }
      if (plan.trace) {
        trace.current -= dt / 1000;
        if (trace.current <= 10 && Math.ceil(trace.current) !== lastSecond.current) {
          lastSecond.current = Math.ceil(trace.current);
          sfx.alarm();
        }
        if (trace.current <= 0) return finish(true, "trace");
      }
      setView({ hp: boss.current.hp, hearts: boss.current.hearts, charge: boss.current.charge, trace: trace.current, errors: collector.errors, progress: engine.progress });
      if (plan.resumable && now - lastSave.current > 5000) {
        lastSave.current = now;
        onSave(snapshot(now), engine.progress);
      }
    }, 100);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round.phase]);

  useEffect(() => {
    kb.current?.show(engine.expected || null);
  }, [engine, kbUp]);

  useEffect(
    () => () => {
      if (kbTimer.current) clearTimeout(kbTimer.current);
    },
    [],
  );

  const ready = round.phase === "ready";
  const terminal = plan.skin === "terminal";
  const zen = plan.skin === "zen";
  const lowTime = timed && left <= 5000 && round.phase === "playing";
  const skinVars = terminal ? ({ "--tq-ink": "#d1fae5", "--tq-a": "#4ade80", "--tq-pending": "color-mix(in oklab, #d1fae5 38%, transparent)" } as CSSProperties) : undefined;
  const endEarly = () => {
    // Zen has no end of its own: stopping is finishing. Anything else that is stopped early is recorded as unfinished.
    finish(!!plan.endless);
  };

  return (
    <div className="relative h-full flex flex-col" style={skinVars}>
      {zen && <ZenBackdrop fx={String(zenPlace?.fx ?? "motes")} a={String(zenPlace?.a ?? "#1e1b4b")} b={String(zenPlace?.b ?? "#9d174d")} active={round.phase !== "paused"} />}

      <header className="relative flex items-center gap-4 px-6 pt-4">
        <div className="min-w-0 flex-1">
          <h1 className="tq-display text-[20px] font-semibold truncate">{plan.title}</h1>
          <p className="text-xs tq-dim truncate">{plan.subtitle}</p>
        </div>
        {plan.maxErrors != null && (
          <Chip tone={plan.maxErrors - view.errors <= 1 ? "var(--tq-bad)" : "var(--tq-gold)"} icon={<ShieldAlert size={13} />}>
            {Math.max(0, plan.maxErrors - view.errors)} mistake{plan.maxErrors - view.errors === 1 ? "" : "s"} left
          </Chip>
        )}
        {timed ? (
          <div className={cx("tq-num text-[34px] font-semibold leading-none tabular-nums", lowTime && "tq-pulse")} style={{ color: lowTime ? "var(--tq-bad)" : "var(--tq-ink)" }} aria-label="Time left">
            {clockLabel(left)}
          </div>
        ) : !plan.boss && !plan.endless ? (
          <div className="w-44 tq-hide-compact">
            <div className="flex justify-between tq-label mb-1">
              <span>Progress</span>
              <span>{Math.round(view.progress * 100)}%</span>
            </div>
            <Bar value={view.progress} />
          </div>
        ) : null}
        <button type="button" className="tq-icon-btn" aria-label="Pause" title="Pause (Esc)" onClick={() => (round.phase === "playing" ? round.pause() : round.resume())}>
          <Pause size={16} />
        </button>
      </header>

      {plan.boss && (
        <div className="relative px-6 pt-3">
          <div className="tq-panel flat px-4 py-3 flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="tq-display font-semibold truncate" style={{ color: "var(--tq-bad)" }}>{plan.boss.name}</span>
                <span className="tq-num text-xs tq-dim">{Math.ceil(view.hp)} / {plan.boss.hp}</span>
              </div>
              <Bar value={view.hp / plan.boss.hp} tone="#fb7185" tone2="#e879f9" className="mt-1.5" height={10} />
              <div className="flex items-center gap-2 mt-2">
                <span className="tq-label" style={{ color: view.charge > 0.7 ? "var(--tq-bad)" : undefined }}>Attack</span>
                <div className="tq-bar flex-1" style={{ height: 5 }}>
                  <i style={{ width: `${Math.min(1, view.charge) * 100}%`, background: view.charge > 0.7 ? "var(--tq-bad)" : "var(--tq-gold)", transition: "width 0.1s linear" }} />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1" aria-label={`${view.hearts} hearts left`}>
              {Array.from({ length: plan.boss.hearts }, (_, i) => (
                <Heart key={i} size={20} fill={i < view.hearts ? "#fb7185" : "transparent"} style={{ color: i < view.hearts ? "#fb7185" : "var(--tq-faint)" }} />
              ))}
            </div>
          </div>
        </div>
      )}

      {plan.trace && (
        <div className="relative px-6 pt-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 tq-label" style={{ color: view.trace < 15 ? "var(--tq-bad)" : "#4ade80" }}>
              <Radar size={13} className={view.trace < 15 ? "tq-pulse" : undefined} /> Trace
            </span>
            <div className="tq-bar flex-1" style={{ height: 6 }}>
              <i style={{ width: `${Math.max(0, Math.min(1, 1 - view.trace / plan.trace.seconds)) * 100}%`, background: view.trace < 15 ? "var(--tq-bad)" : "linear-gradient(90deg, #4ade80, #e879f9)", transition: "width 0.1s linear" }} />
            </div>
            <span className="tq-num text-sm tabular-nums" style={{ color: view.trace < 15 ? "var(--tq-bad)" : "var(--tq-ink2)" }}>{clockLabel(Math.max(0, view.trace) * 1000)}</span>
          </div>
        </div>
      )}

      <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center gap-5 px-6 py-4">
        {!zen && <Hud collector={collector} active={round.phase === "playing"} className={cx(ready && "opacity-40")} />}

        <div key={`s${shake}`} className={cx("w-full max-w-[980px]", shake > 0 && "tq-shake")}>
          {terminal ? (
            <div className="rounded-2xl overflow-hidden" style={{ border: "1px solid color-mix(in oklab, #4ade80 35%, transparent)", background: "color-mix(in oklab, #020a06 88%, transparent)", boxShadow: "0 0 50px -20px #4ade80" }}>
              <div className="flex items-center gap-2 h-8 px-3" style={{ borderBottom: "1px solid color-mix(in oklab, #4ade80 22%, transparent)" }}>
                <i className="h-2.5 w-2.5 rounded-full" style={{ background: "#fb7185" }} />
                <i className="h-2.5 w-2.5 rounded-full" style={{ background: "#fbbf24" }} />
                <i className="h-2.5 w-2.5 rounded-full" style={{ background: "#4ade80" }} />
                <span className="ml-2 text-[11px] tracking-widest uppercase" style={{ fontFamily: "var(--tq-mono)", color: "#4ade80" }}>{plan.trace ? "remote shell" : "editor"} :: {plan.subtitle}</span>
              </div>
              <div className="px-5 py-3">
                <TypingLane ref={lane} engine={engine} code={plan.passage.code} lines={compact ? 5 : 10} caret={settings.caret} pop={settings.animations !== "off"} />
              </div>
            </div>
          ) : zen ? (
            <div className="px-4">
              <TypingLane ref={lane} engine={engine} lines={compact ? 3 : 4} caret={settings.caret} pop={false} />
            </div>
          ) : (
            <Panel className="px-7 py-5" lit={round.phase === "playing"}>
              <TypingLane ref={lane} engine={engine} code={plan.passage.code} lines={plan.passage.code ? (compact ? 5 : 9) : 3} caret={settings.caret} pop={settings.animations !== "off"} />
            </Panel>
          )}
        </div>

        {flash > 0 && (
          <div key={`f${flash}`} className="tq-fly tq-display text-2xl" style={{ top: "34%", color: "var(--tq-gold)" }}>
            Combo x{comboInfo(collector.combo).mult}
          </div>
        )}

        <div className="min-h-[22px] flex flex-wrap items-center justify-center gap-2 text-xs tq-dim text-center">
          {round.capsLock && <Chip tone="var(--tq-gold)">Caps Lock is on</Chip>}
          {ready && (
            <span>
              {save ? "Carrying on where you left off. " : ""}Start typing to begin{zen ? "" : " · the clock starts with your first key"} · <span className="tq-kbd">Esc</span> pauses
            </span>
          )}
          {!ready && zen && <span>Press <span className="tq-kbd">Esc</span> when you have had enough</span>}
        </div>

        {ready && !zen && (plan.tip || plan.goals.length > 0) && (
          <div className="max-w-[760px] text-center tq-hide-compact">
            {plan.tip && <p className="text-sm" style={{ color: "var(--tq-ink2)" }}>{plan.tip}</p>}
            {plan.goals.length > 0 && (
              <div className="flex flex-wrap justify-center gap-2 mt-2">
                {plan.goals.map((g) => (
                  <Chip key={g} tone="var(--tq-a)">{g}</Chip>
                ))}
              </div>
            )}
          </div>
        )}

        {kbUp && !compact && !zen && <Keyboard ref={kb} mode={plan.guide === "full" ? "full" : "plain"} skin={kbSkin} hands={settings.fingerHints} className="tq-rise" />}
      </div>

      {round.phase === "paused" && (
        <PauseMenu
          title={plan.title}
          onResume={round.resume}
          onRestart={onRestart}
          onLeave={plan.resumable ? () => { onSave(snapshot(round.now()), engine.progress); onQuit(); } : undefined}
          onQuit={plan.resumable ? undefined : onQuit}
          onEnd={endEarly}
          endLabel={plan.endless ? "Finish" : "End round"}
          endText={plan.endless ? "Stop here and see how it went." : "Stop now. What you typed is kept as an unfinished round."}
        />
      )}
    </div>
  );
}
