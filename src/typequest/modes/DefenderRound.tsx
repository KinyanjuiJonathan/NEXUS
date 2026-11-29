import { useEffect, useMemo, useRef, useState } from "react";
import { Heart, Hourglass, Pause, Shield } from "lucide-react";
import { sfx } from "../audio/sfx";
import { levelById, worldOf } from "../core/campaign";
import { Defender, MAX_LIVES, SLOW_MS, type DefenderEvent } from "../core/defender";
import { formOf } from "../core/ranks";
import { seeded } from "../core/rng";
import type { RoundResult } from "../core/round";
import { wordStream } from "../core/texts";
import { specLabel } from "../spec";
import { game, useGame } from "../store";
import { clockLabel } from "../time";
import { ComboMeter, useLive } from "../ui/Hud";
import { Chip, useShake } from "../ui/kit";
import { PauseMenu } from "../ui/PauseMenu";
import type { ModeProps } from "./Play";
import { BASE_Y, SHIP_Y, burst, drawField, emptyEffects, enemyColor, place, POWER_COLOR, updateEffects } from "./defender/scene";
import { useRound } from "./useRound";

/**
 * Keyboard Defender. Words come down in rocks, fighters and missiles; typing
 * a word destroys it. What reaches the base costs a life.
 */

const POWER_TEXT = { shield: "Shield up", slow: "Time slows", bomb: "Bomb away", repair: "Hull repaired" } as const;

interface HudState {
  wave: number;
  score: number;
  lives: number;
  shield: boolean;
  slow: number;
  left: number | null;
  boss: { left: number; total: number } | null;
}

export function DefenderRound({ spec, onDone, onQuit, onRestart }: ModeProps) {
  const settings = useGame((s) => s.state.settings);
  const reduced = useGame((s) => s.nexus.reducedMotion);
  const anim = settings.animations === "full" && reduced ? "reduced" : settings.animations;
  const fxLevel = anim === "off" ? 0 : anim === "reduced" ? Math.min(0.4, settings.intensity) : settings.intensity;

  const setup = useMemo(() => {
    const { state, sessions } = game();
    const rng = seeded(`${Date.now()}:defender`);
    const level = spec.mode === "campaign" ? levelById(spec.levelId) : undefined;
    const target = level?.source.type === "defender" ? level.source.wave : null;
    const wpm = formOf(sessions).wpm || state.profile.placement?.wpm || 25;
    const defender = new Defender({
      rng,
      cps: (Math.max(12, wpm) * 5) / 60,
      // a mission goes on past its target, for the second and third star
      endWave: target != null ? target + 6 : null,
      words: (count, min, max) => wordStream(rng, state.keys, count, { minLength: min, maxLength: max, strength: 0.5 }),
    });
    defender.prepare();
    const minutes = spec.mode === "defender" ? (spec.minutes ?? null) : null;
    return {
      defender,
      level,
      target,
      minutes,
      title: level ? level.title : "Keyboard Defender",
      subtitle: level ? `${worldOf(level).name} · reach wave ${target}` : minutes ? `${minutes}-minute defence` : "Endless: hold the line as long as you can",
      best: state.records.counters["defender.bestWave"] ?? 0,
    };
    // one game per mount: the round is remounted for a new attempt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { defender } = setup;
  const collector = defender.collector;
  // the automated play-throughs read the words on screen through this
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __tqDefender?: Defender }).__tqDefender = defender;
  }, [defender]);

  const canvas = useRef<HTMLCanvasElement>(null);
  const effects = useRef(emptyEffects());
  const size = useRef({ w: 0, h: 0 });
  const done = useRef(false);
  const playMs = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [stage, shake] = useShake<HTMLDivElement>();
  const [hud, setHud] = useState<HudState>({ wave: 1, score: 0, lives: defender.lives, shield: false, slow: 0, left: setup.minutes ? setup.minutes * 60_000 : null, boss: null });
  const [banner, setBanner] = useState<{ id: number; title: string; text?: string; tone: string } | null>(null);
  const [ending, setEnding] = useState<{ title: string; text: string; won: boolean } | null>(null);
  const bannerId = useRef(0);
  const live = useLive(collector, true, 250);

  const say = (title: string, tone: string, text?: string, ms = 1700) => {
    const id = ++bannerId.current;
    setBanner({ id, title, text, tone });
    timers.current.push(setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms));
  };

  const finish = (completed: boolean, won = false) => {
    if (done.current) return;
    done.current = true;
    const now = round.now();
    round.end();
    // the speed is that of the typing itself; the time is how long the game lasted
    const stats = { ...collector.finish(now), durationMs: Math.round(playMs.current) };
    const taint = round.tainted();
    const wave = defender.wave;
    const result: RoundResult = {
      mode: spec.mode,
      variant: setup.level ? setup.level.id : setup.minutes ? `timed:${setup.minutes}` : "endless",
      title: specLabel(spec),
      startedAt: round.startedAt() || Date.now(),
      endedAt: Date.now(),
      stats,
      completed,
      counted: !taint,
      ...(taint ? { note: taint } : {}),
      score: defender.score,
      defender: { wave, kills: defender.kills, bosses: defender.bosses, powerups: defender.powerups },
      ...(setup.level ? { level: { id: setup.level.id, run: { wpm: stats.wpm, accuracy: stats.accuracy, finished: completed, wave } }, contentKey: `campaign:${setup.level.id}` } : {}),
      extra: { wave, score: defender.score, kills: defender.kills, bosses: defender.bosses },
    };
    if (!completed) {
      onDone(result);
      return;
    }
    if (won) sfx.finish();
    else sfx.fail();
    setEnding(won ? { title: "The line held", text: `Wave ${wave} cleared · ${defender.score.toLocaleString("en")} points`, won } : setup.minutes && defender.lives > 0 ? { title: "Time", text: `Wave ${wave} · ${defender.score.toLocaleString("en")} points`, won: true } : { title: "The base is lost", text: `You reached wave ${wave} · ${defender.score.toLocaleString("en")} points`, won });
    timers.current.push(setTimeout(() => onDone(result), 1900));
  };

  const handle = (events: DefenderEvent[]) => {
    if (!events.length) return;
    const fx = effects.current;
    const { w, h } = size.current;
    const t = performance.now() / 1000;
    for (const e of events) {
      switch (e.type) {
        case "hit": {
          const p = place(e.enemy, w, h);
          fx.lasers.push({ x: p.x, y: p.y, at: t, color: enemyColor(e.enemy) });
          fx.shotAt = t;
          if (fxLevel > 0) burst(fx, p.x, p.y, "#ffffff", 4, 90);
          sfx.laser();
          break;
        }
        case "miss":
          sfx.error();
          shake();
          break;
        case "kill": {
          const p = place(e.enemy, w, h);
          const color = enemyColor(e.enemy);
          const big = e.enemy.kind === "boss";
          if (fxLevel > 0) burst(fx, p.x, p.y, color, Math.round((big ? 90 : 22) * fxLevel), big ? 320 : 190);
          fx.rings.push({ x: p.x, y: p.y, at: t, color, size: p.r * (big ? 2.2 : 1) });
          fx.floaters.push({ x: p.x, y: p.y, at: t, text: `+${e.score}`, color: "#fde68a" });
          sfx.boom(big);
          if (big) say("Boss destroyed", "var(--tq-gold)", "One life restored");
          break;
        }
        case "segment": {
          const p = place(e.enemy, w, h);
          if (fxLevel > 0) burst(fx, p.x, p.y, "#fb7185", Math.round(30 * fxLevel), 240);
          fx.rings.push({ x: p.x, y: p.y, at: t, color: "#fb7185", size: p.r * 1.6 });
          sfx.hit();
          break;
        }
        case "leak": {
          const x = e.enemy.x * w;
          const y = h * BASE_Y;
          fx.rings.push({ x, y, at: t, color: e.shielded ? "#67e8f9" : "#ef4444", size: 40 });
          if (e.shielded) {
            sfx.hit();
            say("Shield absorbed it", "#67e8f9", undefined, 1100);
          } else {
            fx.hurtAt = t;
            if (fxLevel > 0) burst(fx, x, y, "#ef4444", Math.round(26 * fxLevel), 220);
            sfx.hurt();
            shake();
          }
          break;
        }
        case "power": {
          const p = place(e.enemy, w, h);
          fx.rings.push({ x: p.x, y: p.y, at: t, color: POWER_COLOR[e.power], size: 60 });
          if (e.power === "bomb") fx.flashAt = t;
          sfx.power();
          say(POWER_TEXT[e.power], POWER_COLOR[e.power], undefined, 1300);
          break;
        }
        case "wave":
          if (e.boss) {
            sfx.alarm();
            say(`Wave ${e.wave} · Boss`, "var(--tq-bad)", "Type its words one after another. Shoot down its missiles.", 2600);
          } else if (e.wave > 1) say(`Wave ${e.wave}`, "var(--tq-a)", undefined, 1300);
          break;
        case "cleared":
          sfx.star(1);
          fx.floaters.push({ x: w / 2, y: h * 0.4, at: t, text: `Wave ${e.wave} cleared +${e.bonus}${e.perfect ? " · nothing got through" : ""}`, color: "#a5f3fc" });
          break;
        case "over":
          finish(true, e.won);
          break;
      }
    }
  };

  const round = useRound({
    onStart: () => sfx.start(),
    onPause: (now) => collector.pause(now),
    onResume: (now) => collector.resume(now),
    onKey: (key, now) => {
      if (done.current) return;
      // the key that starts the game is not held against the player when it fits no word
      if (!collector.started && key.length === 1 && !defender.engine.initials().has(key.toLowerCase())) return;
      handle(defender.key(key, now));
    },
  });

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const fit = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = el.clientWidth;
      const h = el.clientHeight;
      size.current = { w, h };
      el.width = Math.max(1, Math.round(w * dpr));
      el.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const minGap = anim === "off" ? 60 : settings.fps === 30 ? 31 : 0;
    let raf = 0;
    let last = performance.now();
    let lastHud = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < minGap || document.hidden) return;
      const dt = Math.min(100, Math.max(1, t - last));
      last = t;
      const playing = round.phase === "playing" && !done.current;
      if (playing) {
        playMs.current += dt;
        handle(defender.step(dt));
        if (setup.minutes && playMs.current >= setup.minutes * 60_000) finish(true, defender.lives > 0);
      }
      if (round.phase !== "paused") updateEffects(effects.current, dt / 1000, t / 1000);
      const { w, h } = size.current;
      drawField(ctx, w, h, { time: t / 1000, enemies: [...defender.enemies.values()], typed: (id) => defender.typed(id), lockedId: defender.engine.locked, shield: defender.shield, slowed: defender.slowed, fx: fxLevel, scale: settings.textScale }, effects.current);
      if (t - lastHud > 150) {
        lastHud = t;
        const boss = defender.boss;
        setHud({ wave: defender.wave, score: defender.score, lives: defender.lives, shield: defender.shield, slow: Math.max(0, defender.slowUntil - defender.time) / SLOW_MS, left: setup.minutes ? Math.max(0, setup.minutes * 60_000 - playMs.current) : null, boss: boss ? { left: (boss.queue?.length ?? 0) + 1, total: boss.total ?? 1 } : null });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round.phase, anim, fxLevel, settings.fps, settings.textScale]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const ready = round.phase === "ready";

  return (
    <div className="h-full flex flex-col">
      <header className="flex items-center gap-5 px-5 pt-3 pb-2">
        <div className="min-w-[86px]">
          <div className="tq-label">Wave</div>
          <div className="tq-num text-[30px] font-bold leading-none mt-0.5" style={{ color: hud.boss ? "var(--tq-bad)" : "var(--tq-b)" }}>{hud.wave}</div>
        </div>
        <div className="min-w-[110px]">
          <div className="tq-label">Score</div>
          <div className="tq-num text-[22px] font-semibold leading-none mt-1.5">{hud.score.toLocaleString("en")}</div>
        </div>
        <div className="flex items-center gap-1" aria-label={`${hud.lives} lives`}>
          {Array.from({ length: Math.max(3, Math.min(MAX_LIVES, hud.lives)) }, (_, i) => (
            <Heart key={i} size={20} fill={i < hud.lives ? "#fb7185" : "transparent"} style={{ color: i < hud.lives ? "#fb7185" : "var(--tq-faint)" }} />
          ))}
        </div>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {hud.shield && <Chip tone="#22d3ee" icon={<Shield size={12} />}>Shield</Chip>}
          {hud.slow > 0 && <Chip tone="#818cf8" icon={<Hourglass size={12} />}>Slow {Math.ceil(hud.slow * (SLOW_MS / 1000))}s</Chip>}
          {hud.boss && <Chip tone="var(--tq-bad)">Boss: {hud.boss.left} of {hud.boss.total} words left</Chip>}
          <span className="text-xs tq-dim truncate tq-hide-narrow">{setup.subtitle}{setup.best ? ` · best: wave ${setup.best}` : ""}</span>
        </div>
        <div className="tq-hide-compact flex items-center gap-5">
          <div className="text-center">
            <div className="tq-num text-[18px] font-semibold leading-none" style={{ color: "var(--tq-a)" }}>{Math.round(live.wpm)}</div>
            <div className="tq-label mt-1">wpm</div>
          </div>
          <div className="text-center">
            <div className="tq-num text-[18px] font-semibold leading-none" style={{ color: live.accuracy >= 95 ? "var(--tq-ok)" : "var(--tq-gold)" }}>{live.accuracy.toFixed(0)}%</div>
            <div className="tq-label mt-1">accuracy</div>
          </div>
          <ComboMeter combo={live.combo} compact />
        </div>
        {hud.left != null && <div className="tq-num text-[22px] font-semibold tabular-nums">{clockLabel(hud.left)}</div>}
        <button type="button" className="tq-icon-btn" aria-label="Pause" title="Pause (Esc)" onClick={() => (round.phase === "playing" ? round.pause() : round.resume())}>
          <Pause size={16} />
        </button>
      </header>

      <div ref={stage} className="relative flex-1 min-h-0 mx-4 mb-4 rounded-2xl overflow-hidden" style={{ border: "1px solid var(--tq-line)" }}>
        <canvas ref={canvas} className="absolute inset-0 w-full h-full" aria-hidden />

        {banner && !ending && (
          <div key={banner.id} className="absolute left-0 right-0 text-center pointer-events-none tq-rise" style={{ top: "30%" }}>
            <div className="tq-display text-[34px] font-bold" style={{ color: banner.tone, textShadow: "0 0 30px rgba(0,0,0,0.9)" }}>{banner.title}</div>
            {banner.text && <div className="text-sm mt-1" style={{ color: "var(--tq-ink2)", textShadow: "0 0 12px rgba(0,0,0,1)" }}>{banner.text}</div>}
          </div>
        )}

        {ready && (
          <div className="absolute left-0 right-0 flex justify-center pointer-events-none" style={{ top: `${SHIP_Y * 100 - 34}%` }}>
            <div className="rounded-2xl px-6 py-3.5 text-center tq-rise" style={{ background: "rgba(6,8,18,0.72)", backdropFilter: "blur(8px)", border: "1px solid var(--tq-line2)" }}>
              <p className="tq-display text-[19px] font-bold">Type a word to open fire</p>
              <p className="text-xs tq-dim mt-1">The first letter locks on · <span className="tq-kbd">Backspace</span> lets go of a word · green capsules are power-ups</p>
            </div>
          </div>
        )}

        {ending && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ background: "rgba(6,8,18,0.55)" }}>
            <div className="text-center tq-bounce">
              <div className="tq-display text-[52px] font-bold leading-none" style={{ color: ending.won ? "var(--tq-gold)" : "var(--tq-bad)" }}>{ending.title}</div>
              <div className="tq-display text-[16px] mt-3" style={{ color: "var(--tq-ink2)" }}>{ending.text}</div>
            </div>
          </div>
        )}
        {round.capsLock && <div className="absolute left-1/2 -translate-x-1/2 bottom-3"><Chip tone="var(--tq-gold)">Caps Lock is on</Chip></div>}
      </div>

      {round.phase === "paused" && <PauseMenu title={setup.title} onResume={round.resume} onRestart={onRestart} onQuit={onQuit} onEnd={() => finish(false)} endLabel="Abandon the base" endText="Stop here. The game is recorded as unfinished." />}
    </div>
  );
}
