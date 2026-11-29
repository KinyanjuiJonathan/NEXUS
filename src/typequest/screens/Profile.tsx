import { useMemo, useState } from "react";
import { Check, Lock, Pencil } from "lucide-react";
import { MAX_STARS, totalStars } from "../core/campaign";
import { RANKS } from "../core/ranks";
import { itemsOf, unlockText, type ItemDef, type ItemKind } from "../core/rewards";
import { game, useGame, useLevel, useRankReport, useToday } from "../store";
import { dayLabel, dayOfMs, durationLabel } from "../time";
import { AvatarBadge, Bar, Btn, Chip, CoinCount, Panel, RankBadge, SectionTitle, cx } from "../ui/kit";
import { Icon } from "../ui/icons";

/** Who the player is in the game: name and emblem, the ladder of ranks, and the totals of everything typed. */

function Picker({ kind, current, owned, render }: { kind: ItemKind; current: string; owned: Set<string>; render: (i: ItemDef) => React.ReactNode }) {
  const items = useMemo(() => itemsOf(kind), [kind]);
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((i) => {
        const have = owned.has(i.id);
        return (
          <button key={i.id} type="button" disabled={!have} title={have ? i.name : `${i.name}: ${unlockText(i)}`} className={cx("relative h-14 w-14 rounded-xl inline-flex items-center justify-center transition-transform hover:scale-105 disabled:hover:scale-100", i.id === current && "tq-glow")} style={{ background: "var(--tq-raise)", border: `1px solid ${i.id === current ? "var(--tq-a)" : "var(--tq-line)"}`, opacity: have ? 1 : 0.4 }} onClick={() => void game().equip(i)}>
            {render(i)}
            {!have && <Lock size={12} className="absolute right-1 bottom-1" />}
          </button>
        );
      })}
    </div>
  );
}

export function Profile() {
  const state = useGame((s) => s.state);
  const zone = useGame((s) => s.nexus.homeZone);
  const level = useLevel();
  const report = useRankReport();
  const today = useToday();
  const { profile, inventory, campaign, records } = state;
  const owned = useMemo(() => new Set(inventory.owned), [inventory.owned]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.name);
  const titles = useMemo(() => itemsOf("title"), []);
  const t = profile.totals;
  const saveName = () => {
    setEditing(false);
    const clean = name.trim().slice(0, 24) || "Typist";
    setName(clean);
    if (clean !== profile.name) void game().mutate((s) => ({ ...s, profile: { ...s.profile, name: clean } }));
  };

  return (
    <div className="tq-page tq-enter">
      <div className="grid grid-cols-12 gap-4 items-start">
        <Panel className="col-span-12 lg:col-span-5 p-5" lit>
          <div className="flex items-center gap-4">
            <AvatarBadge avatar={profile.avatar} size={92} />
            <div className="min-w-0 flex-1">
              {editing ? (
                <input className="tq-input" value={name} maxLength={24} autoFocus onChange={(e) => setName(e.target.value)} onBlur={saveName} onKeyDown={(e) => e.key === "Enter" && saveName()} />
              ) : (
                <button type="button" className="flex items-center gap-2 group" onClick={() => setEditing(true)} title="Change your name">
                  <h1 className="tq-display text-[26px] font-bold truncate">{profile.name || "Typist"}</h1>
                  <Pencil size={14} className="tq-dim opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              )}
              <div className="flex items-center gap-2 mt-1.5">
                <RankBadge rank={profile.rank} size={30} />
                <span className="tq-display font-semibold text-[13.5px]" style={{ color: RANKS[profile.rank - 1].color }}>{RANKS[profile.rank - 1].name}</span>
              </div>
              <p className="text-[11.5px] tq-dim mt-1.5">Typing here since {dayLabel(dayOfMs(profile.createdAt, zone), "long")}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 mt-4">
            <span className="tq-num font-bold text-[14px] h-8 min-w-8 px-1.5 inline-flex items-center justify-center rounded-lg" style={{ color: "#04121a", background: "linear-gradient(135deg, var(--tq-a), var(--tq-b))" }}>{level.level}</span>
            <div className="flex-1"><Bar value={level.progress} /></div>
            <span className="tq-num text-[11.5px] tq-dim">{level.into} / {level.need} XP</span>
          </div>

          <div className="mt-5">
            <div className="tq-label mb-2">Emblem</div>
            <Picker kind="avatar" current={profile.avatar.icon} owned={owned} render={(i) => <Icon name={String(i.data.icon)} size={24} />} />
          </div>
          <div className="mt-4">
            <div className="tq-label mb-2">Colour</div>
            <Picker kind="color" current={profile.avatar.color} owned={owned} render={(i) => <span className="h-8 w-8 rounded-full" style={{ background: `linear-gradient(135deg, ${i.data.a}, ${i.data.b})` }} />} />
          </div>
          <div className="mt-4">
            <div className="tq-label mb-2">Frame</div>
            <Picker kind="frame" current={profile.avatar.frame} owned={owned} render={(i) => <AvatarBadge avatar={{ ...profile.avatar, frame: i.id }} size={36} />} />
          </div>
          <div className="mt-4">
            <div className="tq-label mb-2">Title</div>
            <div className="flex flex-wrap gap-1.5">
              {titles.map((i) => {
                const have = owned.has(i.id);
                const on = profile.equipped.title === i.id;
                return (
                  <button key={i.id} type="button" disabled={!have} title={have ? i.text : unlockText(i)} onClick={() => void game().equip(i)} className="disabled:opacity-40">
                    <Chip tone={on ? "var(--tq-a)" : undefined} icon={on ? <Check size={11} /> : !have ? <Lock size={10} /> : undefined}>{i.name}</Chip>
                  </button>
                );
              })}
            </div>
          </div>
          <Btn size="sm" variant="ghost" className="mt-4" onClick={() => game().go({ name: "rewards", tab: "shop" })}>More in Rewards</Btn>
        </Panel>

        <div className="col-span-12 lg:col-span-7 space-y-4">
          <Panel className="p-5">
            <SectionTitle icon="Activity" title="Everything so far" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ["Practice time", durationLabel(t.timeMs)],
                  ["Rounds", t.sessions.toLocaleString("en")],
                  ["Words typed", t.words.toLocaleString("en")],
                  ["Keystrokes", t.keystrokes.toLocaleString("en")],
                  ["Accuracy", t.keystrokes ? `${(((t.keystrokes - t.errors) / t.keystrokes) * 100).toFixed(1)}%` : "–"],
                  ["Fastest round", records.counters["wpm.best"] ? `${Math.round(records.counters["wpm.best"])} WPM` : "–"],
                  ["Campaign stars", `${totalStars(campaign)} / ${MAX_STARS}`],
                  ["Achievements", `${Object.keys(inventory.achievements).length}`],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="tq-well px-3.5 py-3">
                  <div className="tq-label">{label}</div>
                  <div className="tq-num text-[18px] font-semibold mt-1.5">{value}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-4 text-[13px]">
              <span className="inline-flex items-center gap-1.5"><span className="tq-dim">Coins</span> <CoinCount n={profile.coins} /></span>
              <span><span className="tq-dim">Streak</span> <span className="tq-num font-semibold">{today.streak.count}</span> <span className="tq-dim">· best {profile.streak.best}</span></span>
              {profile.placement && <span><span className="tq-dim">Started at</span> <span className="tq-num font-semibold">{Math.round(profile.placement.wpm)} WPM</span></span>}
            </div>
          </Panel>

          <Panel className="p-5">
            <SectionTitle icon="Shield" title="The ten ranks" sub="A rank is earned by speed, accuracy, rhythm and mastery together, shown in several kinds of exercise. Once reached, it is kept." />
            <ul className="space-y-1.5">
              {RANKS.map((r) => {
                const held = profile.rank >= r.n;
                const next = report.next?.n === r.n;
                return (
                  <li key={r.n} className={cx("rounded-xl px-3 py-2.5", next && "tq-glow")} style={{ background: next ? `color-mix(in oklab, ${r.color} 9%, transparent)` : held ? "var(--tq-raise)" : "transparent", ["--tone" as string]: r.color, opacity: held || next ? 1 : 0.62 }}>
                    <div className="flex items-center gap-3">
                      <RankBadge rank={r.n} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="tq-display font-semibold text-[14px]" style={{ color: r.color }}>{r.name}</span>
                          {held && <Check size={13} style={{ color: "var(--tq-ok)" }} />}
                          {next && <Chip tone={r.color} className="!h-5 !text-[10px]">Next</Chip>}
                        </div>
                        <div className="text-[11.5px] tq-dim truncate">
                          {r.n === 1 ? r.blurb : `${r.wpm} WPM · ${r.accuracy}% accuracy${r.consistency ? ` · rhythm ${r.consistency}` : ""}${r.letters ? ` · letters ${r.letters}` : ""}${r.keyboard ? ` · keyboard ${r.keyboard}` : ""}${r.punctuation ? ` · punctuation ${r.punctuation}` : ""}${r.disciplines ? ` · ${r.disciplines} kinds of exercise` : ""}`}
                        </div>
                      </div>
                    </div>
                    {next && (
                      <div className="grid sm:grid-cols-2 gap-x-5 gap-y-2 mt-3 pl-[46px]">
                        {report.requirements.map((q) => (
                          <div key={q.id} title={q.hint}>
                            <div className="flex justify-between text-[11.5px]">
                              <span style={{ color: q.met ? "var(--tq-ok)" : "var(--tq-ink2)" }}>{q.label}</span>
                              <span className="tq-num tq-dim">{Math.round(q.have * 10) / 10} / {q.need}{q.unit === "%" ? "%" : ""}</span>
                            </div>
                            <Bar value={q.progress} height={4} className="mt-1" tone={q.met ? "#34d399" : r.color} tone2={q.met ? "#34d399" : r.color} />
                            {!q.met && <p className="text-[10.5px] tq-dim mt-1 leading-snug">{q.hint}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
