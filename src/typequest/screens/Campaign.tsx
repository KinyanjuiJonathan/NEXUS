import { useMemo, useState } from "react";
import { Crown, Lock, Play, Rocket, Skull, Trophy } from "lucide-react";
import { MILESTONES, WORLDS, bossBeaten, levelOpen, nextLevel, starRules, starsOf, worldOpen, worldStars, type LevelDef, type WorldDef } from "../core/campaign";
import { game, useGame } from "../store";
import { Icon } from "../ui/icons";
import { Bar, Btn, Chip, Panel, Stars, cx } from "../ui/kit";

/**
 * The campaign as a map: eight worlds along one road, a boss at the end of
 * each. A world opens when the boss before it is beaten (or when the
 * placement trial showed that its skills are already there).
 */

const DISCIPLINE_ICON: Record<LevelDef["discipline"], string> = { words: "Type", sentences: "ScrollText", symbols: "Hash", programming: "Braces", endurance: "Hourglass", racing: "Car", defence: "Shield" };
const W = 1000;
const H = 300;
const NODES = WORLDS.map((_, i) => ({ x: 68 + i * 123.5, y: i % 2 === 0 ? 196 : 112 }));

/** A few shapes that say what kind of place a world is. */
function Biome({ kind, x, y, c, c2, dim }: { kind: WorldDef["biome"]; x: number; y: number; c: string; c2: string; dim: boolean }) {
  const o = dim ? 0.28 : 0.9;
  const t = `translate(${x} ${y})`;
  switch (kind) {
    case "valley":
      return (
        <g transform={t} opacity={o}>
          <circle cx="24" cy="-66" r="11" fill={c2} opacity="0.7" />
          <path d="M-46-34Q-22-70 4-34Z" fill={c} opacity="0.75" />
          <path d="M-14-34Q14-64 44-34Z" fill={c} opacity="0.5" />
        </g>
      );
    case "hills":
      return (
        <g transform={t} opacity={o}>
          <path d="M-48-32Q-30-56-10-40T28-46 50-32Z" fill={c} opacity="0.7" />
          <path d="M6-46V-70l16 7-16 7" fill="none" stroke={c2} strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      );
    case "forest":
      return (
        <g transform={t} opacity={o} fill={c}>
          <path d="M-34-34-22-64-10-34Z" opacity="0.6" />
          <path d="M-14-34 2-76 18-34Z" opacity="0.85" />
          <path d="M12-34 26-60 40-34Z" opacity="0.6" />
        </g>
      );
    case "city":
      return (
        <g transform={t} opacity={o}>
          <path d="M-38-34v-22h12v22zM-22-34v-40h14v40zM-4-34v-28h12v28zM12-34v-46h14v46zM30-34v-20h10v20z" fill={c} opacity="0.7" />
          <path d="M-18-66h3v4h-3zM-14-56h3v4h-3zM16-72h3v4h-3zM20-60h3v4h-3zM0-54h3v4H0z" fill={c2} />
        </g>
      );
    case "highway":
      return (
        <g transform={t} opacity={o}>
          <circle cx="0" cy="-58" r="15" fill={c2} opacity="0.75" />
          <path d="M-40-34-6-60H6l34 26Z" fill="#150a2a" stroke={c} strokeWidth="1.5" />
          <path d="M0-56v6M0-46v8" stroke={c2} strokeWidth="2" />
        </g>
      );
    case "space":
      return (
        <g transform={t} opacity={o}>
          <circle cx="0" cy="-56" r="15" fill={c} opacity="0.75" />
          <ellipse cx="0" cy="-56" rx="27" ry="6" fill="none" stroke={c2} strokeWidth="2" transform="rotate(-18 0 -56)" />
          <circle cx="-34" cy="-70" r="1.6" fill="#fff" />
          <circle cx="34" cy="-40" r="1.6" fill="#fff" />
          <circle cx="30" cy="-74" r="1.2" fill="#fff" />
        </g>
      );
    case "arena":
      return (
        <g transform={t} opacity={o}>
          <path d="M-40-34v-10q40-34 80 0v10Z" fill={c} opacity="0.6" />
          <path d="M-26-34v-14M-12-34v-20M2-34v-22M16-34v-20M30-34v-14" stroke="#150a2a" strokeWidth="5" />
          <path d="M-10-74 10-58M10-74-10-58" stroke={c2} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );
    default:
      return (
        <g transform={t} opacity={o}>
          <path d="M-44-34 0-88 44-34Z" fill={c} opacity="0.7" />
          <path d="M0-88-12-72 0-66 12-72Z" fill="#f8fafc" />
          <path d="M0-88v-16l12 5-12 5" fill="none" stroke={c2} strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      );
  }
}

/** A smooth road through the nodes. */
function roadPath(to = NODES.length): string {
  let d = `M${NODES[0].x} ${NODES[0].y}`;
  for (let i = 1; i < to; i++) {
    const a = NODES[i - 1];
    const b = NODES[i];
    const mx = (a.x + b.x) / 2;
    d += `C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
  }
  return d;
}

export function Campaign({ world }: { world?: number }) {
  const campaign = useGame((s) => s.state.campaign);
  const placement = useGame((s) => s.state.profile.placement);
  const next = useMemo(() => nextLevel(campaign), [campaign]);
  const [selected, setSelected] = useState(world ?? next?.world ?? 1);
  const [hover, setHover] = useState<string | null>(null);
  const w = WORLDS[selected - 1] ?? WORLDS[0];
  const open = worldOpen(campaign, w.n);
  const furthest = WORLDS.filter((x) => worldOpen(campaign, x.n)).length;
  const stars = worldStars(campaign, w);
  const beaten = bossBeaten(campaign, w.n);
  const shown = w.levels.find((l) => l.id === hover) ?? (next?.world === w.n ? next : w.levels.find((l) => levelOpen(campaign, l) && starsOf(campaign, l.id) === 0)) ?? w.levels[0];
  const rules = starRules(shown);
  const shownOpen = levelOpen(campaign, shown);

  return (
    <div className="tq-page tq-enter">
      <Panel className="overflow-hidden">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full block" style={{ maxHeight: 330 }} role="img" aria-label="Campaign map">
          <defs>
            <linearGradient id="map-sky" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#0d1b2a" />
              <stop offset="0.5" stopColor="#1b1430" />
              <stop offset="1" stopColor="#2a0f3a" />
            </linearGradient>
            <filter id="map-soft" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="26" />
            </filter>
          </defs>
          <rect width={W} height={H} fill="url(#map-sky)" />
          {/* each world tints the land around it */}
          {WORLDS.map((x, i) => (
            <ellipse key={x.id} cx={NODES[i].x} cy={NODES[i].y - 10} rx="92" ry="70" fill={x.color} opacity={worldOpen(campaign, x.n) ? 0.22 : 0.06} filter="url(#map-soft)" />
          ))}
          <path d="M0 262Q120 236 250 258T520 246 780 262 1000 240V300H0Z" fill="#0a0f1f" opacity="0.75" />
          <path d={roadPath()} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" strokeLinecap="round" strokeDasharray="2 12" />
          <path d={roadPath(furthest)} fill="none" stroke="#fbbf24" strokeWidth="12" strokeLinecap="round" opacity="0.14" />
          <path d={roadPath(furthest)} fill="none" stroke="#fde68a" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 12" />
          {WORLDS.map((x, i) => (
            <Biome key={x.id} kind={x.biome} x={NODES[i].x} y={NODES[i].y} c={x.color} c2={x.color2} dim={!worldOpen(campaign, x.n)} />
          ))}
          {WORLDS.map((x, i) => {
            const isOpen = worldOpen(campaign, x.n);
            const s = worldStars(campaign, x);
            const done = bossBeaten(campaign, x.n);
            const current = next?.world === x.n;
            const { x: nx, y: ny } = NODES[i];
            return (
              <g key={x.id} transform={`translate(${nx} ${ny})`} style={{ cursor: "pointer" }} onClick={() => setSelected(x.n)} role="button" aria-label={`World ${x.n}: ${x.name}`}>
                {current && (
                  <circle r="26" fill="none" stroke={x.color} strokeWidth="2" opacity="0.7">
                    <animate attributeName="r" values="24;34;24" dur="2.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.7;0;0.7" dur="2.4s" repeatCount="indefinite" />
                  </circle>
                )}
                <circle r="23" fill="#0b1020" stroke={selected === x.n ? "#ffffff" : isOpen ? x.color : "#475569"} strokeWidth={selected === x.n ? 4 : 3} />
                <circle r="17" fill={isOpen ? x.color : "#1e293b"} opacity={isOpen ? 0.92 : 1} />
                {isOpen ? (
                  <text y="6" textAnchor="middle" fontSize="18" fontWeight="800" fontFamily="var(--tq-display)" fill="#04121a">{x.n}</text>
                ) : (
                  <path d="M-5 -1v-4a5 5 0 0 1 10 0v4h2v9h-14v-9z" fill="#64748b" />
                )}
                {done && <path d="M-9-27-12-37-5-32 0-40 5-32 12-37 9-27Z" fill="#fbbf24" stroke="#92400e" strokeWidth="1" />}
                <text y="44" textAnchor="middle" fontSize="11.5" fontWeight="700" fontFamily="var(--tq-display)" fill={isOpen ? "#e2e8f0" : "#64748b"} letterSpacing="0.4">{x.name}</text>
                <text y="58" textAnchor="middle" fontSize="10.5" fontFamily="var(--tq-display)" fill={s > 0 ? "#fbbf24" : "#64748b"}>★ {s} / 21</text>
              </g>
            );
          })}
        </svg>
      </Panel>

      <div className="grid grid-cols-12 gap-4 mt-4">
        <Panel className="col-span-12 lg:col-span-4 p-5" lit={open}>
          <div className="flex items-center gap-3">
            <span className="h-12 w-12 rounded-2xl inline-flex items-center justify-center tq-num text-[22px] font-bold shrink-0" style={{ color: "#04121a", background: open ? `linear-gradient(135deg, ${w.color}, ${w.color2})` : "#334155" }}>{open ? w.n : <Lock size={20} />}</span>
            <div className="min-w-0">
              <p className="tq-label">World {w.n} of {WORLDS.length}</p>
              <h1 className="tq-display text-[20px] font-bold leading-tight truncate" style={{ color: open ? w.color : undefined }}>{w.name}</h1>
            </div>
          </div>
          <p className="text-[13.5px] mt-3" style={{ color: "var(--tq-ink2)" }}>{w.tagline}</p>
          <div className="mt-4">
            <div className="flex justify-between text-[12px] mb-1.5">
              <span className="tq-dim">Stars</span>
              <span className="tq-num font-semibold" style={{ color: "var(--tq-gold)" }}>{stars} / 21</span>
            </div>
            <div className="relative">
              <Bar value={stars / 21} tone="#fbbf24" tone2="#fb923c" />
              {MILESTONES.map((m) => (
                <i key={m} className="absolute top-1/2 h-3.5 w-[3px] -translate-y-1/2 rounded-full" style={{ left: `${(m / 21) * 100}%`, background: stars >= m ? "#fde68a" : "var(--tq-line2)" }} title={`${m} stars: a coin reward`} />
              ))}
            </div>
            <p className="text-[11.5px] tq-dim mt-1.5">Coin rewards at {MILESTONES.join(", ")} stars.</p>
          </div>
          <div className="flex items-center gap-2.5 mt-4 pt-4" style={{ borderTop: "1px solid var(--tq-line)" }}>
            <Trophy size={17} style={{ color: beaten ? "var(--tq-gold)" : "var(--tq-faint)" }} />
            <span className="text-[13px]" style={{ color: beaten ? "var(--tq-gold)" : "var(--tq-dim)" }}>{beaten ? `Trophy won: ${w.trophy}` : `Beat the boss for the trophy: ${w.trophy}`}</span>
          </div>
          {!open && (
            <p className="text-[13px] mt-4 flex items-start gap-2" style={{ color: "var(--tq-gold)" }}>
              <Lock size={15} className="mt-0.5 shrink-0" />
              Beat {WORLDS[w.n - 2]?.levels[6]?.boss?.name ?? "the boss"} in world {w.n - 1} to open this world.
            </p>
          )}
          {!placement && (
            <div className="mt-4 pt-4" style={{ borderTop: "1px solid var(--tq-line)" }}>
              <p className="text-[12.5px] tq-dim">Already a typist? A one-minute trial opens the campaign at your level. The earlier worlds stay open.</p>
              <Btn size="sm" className="mt-2" icon={<Rocket size={14} />} onClick={() => game().play({ mode: "speed", seconds: 60, text: "words", punctuation: false, numbers: false, placement: true })}>
                Take the placement trial
              </Btn>
            </div>
          )}
        </Panel>

        <Panel className="col-span-12 lg:col-span-8 p-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {w.levels.map((l) => {
              const isOpen = levelOpen(campaign, l);
              const s = starsOf(campaign, l.id);
              const isNext = next?.id === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  disabled={!isOpen}
                  className={cx("tq-card p-2.5 flex flex-col items-center text-center min-h-[124px]", isNext && "tq-glow", l.id === shown.id && "!border-[color:var(--tq-line2)]")}
                  style={{ ["--tone" as string]: l.boss ? "#fb7185" : w.color }}
                  onMouseEnter={() => setHover(l.id)}
                  onFocus={() => setHover(l.id)}
                  onClick={() => game().play({ mode: "campaign", levelId: l.id })}
                >
                  <span className="h-9 w-9 rounded-xl inline-flex items-center justify-center" style={{ color: !isOpen ? "var(--tq-dim)" : l.boss ? "#fb7185" : w.color, background: `color-mix(in oklab, ${l.boss ? "#fb7185" : w.color} ${isOpen ? 16 : 6}%, transparent)` }}>
                    {!isOpen ? <Lock size={16} /> : l.boss ? <Skull size={18} /> : <Icon name={DISCIPLINE_ICON[l.discipline]} size={17} />}
                  </span>
                  <span className="tq-label mt-2">{l.boss ? "Boss" : `Mission ${l.index}`}</span>
                  <span className="tq-display font-semibold text-[12.5px] leading-tight mt-0.5 line-clamp-2">{l.title}</span>
                  <span className="mt-auto pt-1.5">{l.boss && s > 0 ? <Crown size={15} style={{ color: "var(--tq-gold)" }} /> : null}<Stars n={s} size={13} /></span>
                </button>
              );
            })}
          </div>

          <div className="tq-well p-4 mt-4 flex flex-wrap items-start gap-4">
            <div className="min-w-0 flex-1">
              <p className="tq-label" style={{ color: shown.boss ? "#fb7185" : w.color }}>{shown.boss ? `Boss · ${shown.boss.name}` : `Mission ${shown.index}`}</p>
              <h2 className="tq-display text-[18px] font-semibold">{shown.title}</h2>
              <p className="text-[13px] mt-1" style={{ color: "var(--tq-ink2)" }}>{shown.boss ? `"${shown.boss.intro}"` : shown.brief}</p>
              {shown.tip && !shown.boss && <p className="text-[12.5px] tq-dim mt-1.5">{shown.tip}</p>}
              <div className="flex flex-wrap gap-1.5 mt-3">
                {shown.source.type === "race" ? (
                  <Chip tone="var(--tq-gold)">{shown.boss ? "Win the race for a star. Clean driving earns the rest." : "First place: 3 stars · second: 2 · third: 1"}</Chip>
                ) : shown.source.type === "defender" ? (
                  <Chip tone="var(--tq-gold)">Reach wave {shown.source.wave} for 1 star · {shown.source.wave + 3} for 2 · {shown.source.wave + 6} for 3</Chip>
                ) : (
                  rules.map((r, i) => (
                    <Chip key={i} tone="var(--tq-gold)" icon={<Stars n={i + 1} of={i + 1} size={10} />}>
                      {r.wpm} WPM at {r.accuracy}%
                    </Chip>
                  ))
                )}
                {shown.maxErrors && <Chip tone="var(--tq-bad)">Ends on mistake {shown.maxErrors}</Chip>}
                {campaign.levels[shown.id]?.bestWpm ? <Chip>Your best: {Math.round(campaign.levels[shown.id].bestWpm)} WPM at {campaign.levels[shown.id].bestAccuracy.toFixed(1)}%</Chip> : null}
              </div>
            </div>
            <Btn variant="primary" size="lg" icon={shownOpen ? <Play size={18} fill="currentColor" /> : <Lock size={17} />} disabled={!shownOpen} onClick={() => game().play({ mode: "campaign", levelId: shown.id })}>
              {shownOpen ? (starsOf(campaign, shown.id) > 0 ? "Play again" : "Play") : "Locked"}
            </Btn>
          </div>
        </Panel>
      </div>
    </div>
  );
}
