import { useEffect, useMemo, useRef, useState } from "react";
import { Flag, Flame, Ghost as GhostIcon, Pause } from "lucide-react";
import { sfx } from "../audio/sfx";
import { levelById, worldOf } from "../core/campaign";
import { TextEngine } from "../core/engine";
import { fixedField, raceField, type Racer } from "../core/plans";
import { ghostShare, NITRO_WORDS, Race, trackLength } from "../core/race";
import { formOf } from "../core/ranks";
import { itemById } from "../core/rewards";
import { seeded } from "../core/rng";
import type { RoundResult } from "../core/round";
import { Collector } from "../core/stats";
import { wordStream } from "../core/texts";
import { specLabel } from "../spec";
import { game, useGame } from "../store";
import { clockLabel } from "../time";
import type { RaceLevel } from "../types";
import { Chip, Panel, useShake } from "../ui/kit";
import { PauseMenu } from "../ui/PauseMenu";
import { TypingLane, type LaneHandle } from "../ui/TypingLane";
import type { ModeProps } from "./Play";
import { drawScene, type CarLook, type TrackLook } from "./race/scene";
import { useRound } from "./useRound";

/**
 * Speed Highway. The car is driven by typing: every correct key moves it,
 * clean typing builds momentum, five clean words in a row light the nitro,
 * and a mistake costs momentum. The other cars are computer typists.
 */

const LANES = [-0.85, 0.85, -0.32, 0.32, -0.6, 0.6];
const LIGHTS = ["bar", "twin", "line", "ring", "stack"];
const METRES = 10;
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

function darken(hex: string, f: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const c = (v: number) => Math.round(v * f).toString(16).padStart(2, "0");
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

const rivalLook = (r: Racer, i: number): CarLook => ({ body: 1 + (i % 5), wing: i % 3, width: 1 + (i % 3) * 0.05, height: 1 - (i % 2) * 0.1, lights: LIGHTS[i % LIGHTS.length], a: r.color, b: darken(r.color, 0.35) });

interface Hud {
  place: number;
  progress: number;
  rivals: number[];
  ghost: number | null;
  ms: number;
  wpm: number;
  kmh: number;
  momentum: number;
  streak: number;
  nitro: number;
}

export function RaceRound({ spec, onDone, onQuit, onRestart }: ModeProps) {
  const settings = useGame((s) => s.state.settings);
  const reduced = useGame((s) => s.nexus.reducedMotion);

  const setup = useMemo(() => {
    const { state, sessions } = game();
    const rng = seeded(`${Date.now()}:race`);
    const level = spec.mode === "campaign" ? levelById(spec.levelId) : undefined;
    const equipped = state.profile.equipped;
    const trackId = spec.mode === "race" && state.inventory.owned.includes(spec.trackId) ? spec.trackId : equipped.track;
    const track = (itemById(trackId)?.data ?? itemById("track:neon-coast")!.data) as unknown as TrackLook;
    const vehicle = itemById(equipped.vehicle)?.data ?? { body: 1, wing: 0, width: 1, height: 1, lights: "bar" };
    const paint = itemById(equipped.paint)?.data ?? { a: "#f472b6", b: "#7c3aed" };
    const trail = itemById(equipped.trail)?.data ?? { a: "#fb923c", b: "#fde047" };
    const wpm = formOf(sessions).wpm || state.profile.placement?.wpm || 25;
    const source = level?.source.type === "race" ? level.source : null;
    const raceLevel: RaceLevel = spec.mode === "race" ? spec.level : "normal";
    const racers = source ? fixedField(source.rivals, level?.boss?.name) : raceField(raceLevel, spec.mode === "race" ? spec.rivals : 3, wpm, rng);
    const distance = source ? source.distance : trackLength(trackId);
    const ghost = spec.mode === "race" && spec.ghost ? (state.ghosts.tracks[trackId] ?? null) : null;
    return {
      rng,
      level,
      trackId,
      track,
      player: { body: Number(vehicle.body), wing: Number(vehicle.wing), width: Number(vehicle.width), height: Number(vehicle.height), lights: String(vehicle.lights), a: String(paint.a), b: String(paint.b) } as CarLook,
      trail: { a: String(trail.a), b: String(trail.b) },
      raceLevel,
      racers,
      distance,
      ghost,
      title: level ? level.title : (itemById(trackId)?.name ?? "Speed Highway"),
      subtitle: level ? `${worldOf(level).name} · ${level.boss ? "Boss race" : `Mission ${level.index}`}` : `${racers.length} rival${racers.length === 1 ? "" : "s"} · ${raceLevel === "adaptive" ? "matched to you" : raceLevel}`,
      words: (n: number) => wordStream(rng, state.keys, n, { maxLength: 9, strength: 0.35 }).join(" "),
    };
    // one race per mount: the round is remounted for a new attempt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const engine = useMemo(() => new TextEngine(setup.words(Math.ceil(setup.distance / 4)), { errorMode: "stop", backspace: "off" }, new Collector({ gapCapMs: Infinity })), [setup]);
  const race = useMemo(() => new Race(setup.distance, setup.racers, setup.rng), [setup]);
  const collector = engine.collector;

  const canvas = useRef<HTMLCanvasElement>(null);
  const lane = useRef<LaneHandle>(null);
  const done = useRef(false);
  const view = useRef({ shown: 0, rate: 0, scroll: 0, glow: 0 });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [hud, setHud] = useState<Hud>({ place: setup.racers.length + 1, progress: 0, rivals: setup.racers.map(() => 0), ghost: setup.ghost ? 0 : null, ms: 0, wpm: 0, kmh: 0, momentum: race.momentum, streak: 0, nitro: 0 });
  const [banner, setBanner] = useState<{ title: string; text: string } | null>(null);
  const [burst, setBurst] = useState(0);
  const [stage, shake] = useShake<HTMLDivElement>();
  const anim = settings.animations === "full" && reduced ? "reduced" : settings.animations;
  const fx = anim === "off" ? 0 : anim === "reduced" ? Math.min(0.4, settings.intensity) : settings.intensity;

  const finish = (completed: boolean) => {
    if (done.current) return;
    done.current = true;
    const now = round.now();
    round.end();
    const stats = collector.finish(now);
    const racers = setup.racers.length + 1;
    const place = completed ? race.place : racers;
    const timeMs = Math.round(race.finishedAt ?? race.time);
    const beatGhost = completed && !!setup.ghost && timeMs < setup.ghost.timeMs;
    const taint = round.tainted();
    const result: RoundResult = {
      mode: spec.mode,
      variant: setup.level ? setup.level.id : setup.trackId,
      title: specLabel(spec),
      startedAt: round.startedAt() || Date.now(),
      endedAt: Date.now(),
      stats,
      completed,
      counted: !taint,
      ...(taint ? { note: taint } : {}),
      score: completed ? Math.round(stats.wpm * (stats.accuracy / 100) * (racers - place + 1) * 10) : 0,
      sample: engine.chars.slice(0, 400).join(""),
      race: { trackId: setup.trackId, place, racers, level: setup.raceLevel, beatGhost, nitros: race.nitros, timeMs, ghost: setup.level || !completed ? null : race.ghost(Date.now(), stats.wpm) },
      ...(setup.level ? { level: { id: setup.level.id, run: { wpm: stats.wpm, accuracy: stats.accuracy, finished: completed, place, racers } }, contentKey: `campaign:${setup.level.id}` } : {}),
      extra: { place, racers, track: setup.trackId, nitros: race.nitros },
    };
    if (!completed) {
      sfx.fail();
      onDone(result);
      return;
    }
    if (place === 1) sfx.finish();
    else sfx.star(0);
    setBanner({ title: place === 1 ? "You win!" : `${ordinal(place)} place`, text: beatGhost ? "You beat your ghost." : `${clockLabel(timeMs)} · ${Math.round(stats.wpm)} WPM` });
    timers.current.push(setTimeout(() => onDone(result), 1700));
  };

  const round = useRound({
    onStart: () => sfx.start(),
    onPause: (now) => collector.pause(now),
    onResume: (now) => collector.resume(now),
    onKey: (key, now) => {
      if (done.current) return;
      const out = engine.press(key, now);
      if (out.kind === "none" || out.kind === "back") return;
      lane.current?.sync();
      race.step(collector.elapsed(now));
      if (out.kind === "correct") {
        sfx.key();
        if (race.correct(out.word)) {
          sfx.nitro();
          setBurst((n) => n + 1);
        } else if (out.word?.clean) sfx.word();
      } else {
        sfx.error();
        lane.current?.miss();
        race.wrong();
        shake();
      }
      // the road is longer than the words: more are added as they run out
      if (engine.length - engine.pos < 110) {
        engine.append(` ${setup.words(40)}`);
        lane.current?.sync();
      }
      if (race.finished) finish(true);
    },
  });

  // the picture
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let w = 0;
    let h = 0;
    const fit = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.max(1, Math.round(w * dpr));
      el.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const v = view.current;
    const minGap = anim === "off" ? 120 : settings.fps === 30 ? 31 : 0;
    let raf = 0;
    let last = performance.now();
    let lastHud = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < minGap || document.hidden) return;
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const playing = round.phase === "playing";
      if (playing && !done.current) race.step(collector.elapsed(performance.now()));
      // the car is drawn where it smoothly catches up with what was typed
      const before = v.shown;
      v.shown += (race.dist - v.shown) * (1 - Math.exp(-dt / 0.22));
      const rate = round.phase === "paused" ? 0 : (v.shown - before) / dt + (done.current ? v.rate * 0.6 : 0);
      v.rate += (rate - v.rate) * (1 - Math.exp(-dt / 0.3));
      if (round.phase !== "paused") v.scroll += Math.max(0, v.rate) * METRES * dt;
      v.glow += ((race.nitro && playing ? 1 : 0) - v.glow) * (1 - Math.exp(-dt / 0.2));
      const cars = race.rivals.map((r, i) => ({ ahead: (r.d - v.shown) * METRES, lane: LANES[i % LANES.length], look: rivalLook(r.racer, i), name: r.racer.name }));
      const ghostAt = setup.ghost ? ghostShare(setup.ghost, race.time) * race.distance : null;
      if (ghostAt != null) cars.push({ ahead: (ghostAt - v.shown) * METRES, lane: 0, look: { ...setup.player, a: "#e2e8f0", b: "#64748b" }, name: "Your ghost", ghost: true } as (typeof cars)[number]);
      drawScene(ctx, w, h, { track: setup.track, scroll: v.scroll, speed: v.rate * METRES, nitro: v.glow < 0.02 ? 0 : v.glow, cars, player: setup.player, trail: setup.trail, finish: (race.distance - v.shown) * METRES, time: t / 1000, fx });
      if (t - lastHud > 120) {
        lastHud = t;
        const live = collector.live(performance.now());
        setHud({ place: race.place, progress: race.progress, rivals: race.rivals.map((r) => r.d / race.distance), ghost: ghostAt == null ? null : ghostAt / race.distance, ms: race.time, wpm: live.wpm, kmh: Math.max(0, v.rate) * METRES * 3.6, momentum: race.momentum, streak: race.streak, nitro: race.nitroLeft });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round.phase, anim, fx, settings.fps]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const ready = round.phase === "ready";
  const racers = setup.racers.length + 1;

  return (
    <div className="h-full flex flex-col">
      <header className="flex items-center gap-4 px-5 pt-3 pb-2">
        <div className="flex items-baseline gap-1.5 min-w-[92px]">
          <span className="tq-num text-[34px] font-bold leading-none" style={{ color: hud.place === 1 ? "var(--tq-gold)" : "var(--tq-ink)" }}>{ordinal(hud.place)}</span>
          <span className="tq-num text-[13px] tq-dim">/ {racers}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <span className="tq-display font-semibold text-[13.5px] truncate">{setup.title}<span className="tq-dim font-medium"> · {setup.subtitle}</span></span>
            <span className="tq-num text-[13px] tq-dim">{clockLabel(Math.floor(hud.ms / 1000) * 1000)}</span>
          </div>
          <div className="relative h-4">
            <div className="absolute left-0 right-5 top-1/2 h-[3px] -translate-y-1/2 rounded-full" style={{ background: "var(--tq-line2)" }} />
            <Flag size={14} className="absolute right-0 top-0" style={{ color: "var(--tq-ink2)" }} />
            <div className="absolute left-0 right-5 top-0 bottom-0">
              {hud.rivals.map((p, i) => (
                <i key={i} className="absolute top-1/2 h-2.5 w-2.5 rounded-full -translate-x-1/2 -translate-y-1/2" style={{ left: `${Math.min(1, p) * 100}%`, background: setup.racers[i].color, opacity: 0.9 }} title={setup.racers[i].name} />
              ))}
              {hud.ghost != null && <i className="absolute top-1/2 h-3 w-3 rounded-full -translate-x-1/2 -translate-y-1/2" style={{ left: `${Math.min(1, hud.ghost) * 100}%`, border: "2px solid rgba(255,255,255,0.7)" }} title="Your ghost" />}
              <i className="absolute top-1/2 h-3.5 w-3.5 rounded-full -translate-x-1/2 -translate-y-1/2" style={{ left: `${hud.progress * 100}%`, background: setup.player.a, boxShadow: `0 0 10px ${setup.player.a}, 0 0 0 2px #fff` }} />
            </div>
          </div>
        </div>
        <button type="button" className="tq-icon-btn" aria-label="Pause" title="Pause (Esc)" onClick={() => (round.phase === "playing" ? round.pause() : round.resume())}>
          <Pause size={16} />
        </button>
      </header>

      <div ref={stage} className="relative flex-1 min-h-0 mx-4 rounded-2xl overflow-hidden" style={{ border: "1px solid var(--tq-line)" }}>
        <canvas ref={canvas} className="absolute inset-0 w-full h-full" aria-hidden />

        <div className="absolute left-3 bottom-3 tq-hide-compact rounded-xl px-3.5 py-2.5" style={{ background: "rgba(6,8,18,0.62)", backdropFilter: "blur(6px)" }}>
          <div className="flex items-end gap-4">
            <div>
              <div className="tq-num text-[30px] font-bold leading-none" style={{ color: hud.nitro > 0 ? setup.trail.a : "var(--tq-ink)" }}>{Math.round(hud.kmh)}</div>
              <div className="tq-label mt-1">km/h</div>
            </div>
            <div>
              <div className="tq-num text-[20px] font-semibold leading-none" style={{ color: "var(--tq-a)" }}>{Math.round(hud.wpm)}</div>
              <div className="tq-label mt-1">wpm</div>
            </div>
          </div>
          <div className="mt-2 w-[150px]" title="Clean typing builds momentum. Every mistake costs some.">
            <div className="flex justify-between tq-label"><span>Momentum</span><span>{Math.round(hud.momentum * 100)}%</span></div>
            <div className="tq-bar mt-1" style={{ height: 5 }}>
              <i style={{ width: `${((hud.momentum - 0.6) / 0.4) * 100}%`, background: hud.momentum > 0.9 ? "var(--tq-ok)" : hud.momentum > 0.75 ? "var(--tq-gold)" : "var(--tq-bad)", transition: "width 0.15s" }} />
            </div>
          </div>
        </div>

        <div className="absolute right-3 bottom-3 rounded-xl px-3.5 py-2.5" style={{ background: "rgba(6,8,18,0.62)", backdropFilter: "blur(6px)" }} title="Five words in a row without a mistake light the nitro.">
          <div className="flex items-center gap-2">
            <Flame size={16} style={{ color: hud.nitro > 0 ? setup.trail.a : "var(--tq-dim)" }} className={hud.nitro > 0 ? "tq-pulse" : undefined} />
            <span className="tq-label" style={{ color: hud.nitro > 0 ? setup.trail.a : undefined }}>{hud.nitro > 0 ? "Nitro!" : "Nitro"}</span>
          </div>
          {hud.nitro > 0 ? (
            <div className="tq-bar mt-2 w-[120px]" style={{ height: 6 }}>
              <i style={{ width: `${hud.nitro * 100}%`, background: `linear-gradient(90deg, ${setup.trail.a}, ${setup.trail.b})`, transition: "width 0.12s linear" }} />
            </div>
          ) : (
            <div className="flex gap-1.5 mt-2">
              {Array.from({ length: NITRO_WORDS }, (_, i) => (
                <i key={i} className="h-2 w-5 rounded-full" style={{ background: i < hud.streak ? setup.trail.a : "var(--tq-line2)", boxShadow: i < hud.streak ? `0 0 8px ${setup.trail.a}` : undefined }} />
              ))}
            </div>
          )}
        </div>

        {setup.ghost && (
          <div className="absolute left-3 top-3 tq-hide-compact">
            <Chip icon={<GhostIcon size={12} />}>Ghost: {clockLabel(setup.ghost.timeMs)} at {Math.round(setup.ghost.wpm)} WPM</Chip>
          </div>
        )}

        {burst > 0 && (
          <div key={`b${burst}`} className="tq-fly tq-display text-[34px] left-1/2 -translate-x-1/2" style={{ top: "30%", color: setup.trail.b, textShadow: `0 0 24px ${setup.trail.a}` }}>
            NITRO
          </div>
        )}

        {ready && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="rounded-2xl px-6 py-4 text-center tq-rise" style={{ background: "rgba(6,8,18,0.7)", backdropFilter: "blur(8px)", border: "1px solid var(--tq-line2)" }}>
              <div className="flex justify-center gap-2 mb-2">
                {[0, 1, 2].map((i) => (
                  <i key={i} className="h-3.5 w-3.5 rounded-full tq-pulse" style={{ background: "#ef4444", boxShadow: "0 0 12px #ef4444", animationDelay: `${i * 0.25}s` }} />
                ))}
              </div>
              <p className="tq-display text-[20px] font-bold">Type the first word to launch</p>
              <p className="text-xs tq-dim mt-1">Clean keys build momentum · five clean words light the nitro · a mistake costs speed</p>
            </div>
          </div>
        )}

        {banner && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ background: "rgba(6,8,18,0.45)" }}>
            <div className="text-center tq-bounce">
              <div className="tq-display text-[64px] font-bold leading-none" style={{ color: "var(--tq-gold)", textShadow: "0 0 40px rgba(251,191,36,0.6)" }}>{banner.title}</div>
              <div className="tq-display text-[16px] mt-2" style={{ color: "var(--tq-ink2)" }}>{banner.text}</div>
            </div>
          </div>
        )}
      </div>

      <div className="px-4 pt-3 pb-4">
        <Panel className="px-6 py-2" lit={round.phase === "playing"}>
          <TypingLane ref={lane} engine={engine} lines={2} caret={settings.caret} pop={anim !== "off"} />
        </Panel>
        {round.capsLock && <p className="text-xs text-center mt-2" style={{ color: "var(--tq-gold)" }}>Caps Lock is on</p>}
      </div>

      {round.phase === "paused" && <PauseMenu title={setup.title} onResume={round.resume} onRestart={onRestart} onQuit={onQuit} onEnd={() => finish(false)} endLabel="Retire from the race" endText="Stop here. The race is recorded as unfinished." />}
    </div>
  );
}
