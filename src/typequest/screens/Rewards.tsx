import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Lock, Trophy } from "lucide-react";
import { sfx } from "../audio/sfx";
import { savePng } from "../bridge";
import { GROUP_NAME, TIER_COLOR, type AchievementGroup } from "../core/achievements";
import { WORLDS, bossBeaten, totalStars } from "../core/campaign";
import { CERTS, certById } from "../core/plans";
import { rankDef } from "../core/ranks";
import { ITEMS, KIND_NAME, RARITY_COLOR, itemById, unlockText, type ItemDef, type ItemKind } from "../core/rewards";
import { achievementsOf } from "../core/round";
import { CATALOG } from "../core/texts";
import { drawCar, type CarLook } from "../modes/race/scene";
import { game, useGame, useLevel, type RewardTab } from "../store";
import { dayLabel, dayOfMs } from "../time";
import type { Avatar, Certificate } from "../types";
import { Icon } from "../ui/icons";
import { AvatarBadge, Bar, Btn, Chip, Choice, CoinCount, Empty, Panel, SectionTitle, cx } from "../ui/kit";

/**
 * What has been earned: things to wear and drive (bought with coins that only
 * playing gives, or unlocked by getting better), achievements, trophies and
 * certificates. Nothing here can be bought with money, and nothing changes
 * how fast anyone types.
 */

const TABS: { value: RewardTab; label: string }[] = [
  { value: "shop", label: "Collection" },
  { value: "achievements", label: "Achievements" },
  { value: "trophies", label: "Trophies" },
  { value: "certificates", label: "Certificates" },
];
const KINDS: ItemKind[] = ["avatar", "color", "frame", "title", "theme", "vehicle", "paint", "trail", "track", "zen", "keyboard"];

function CarPreview({ look, trail }: { look: CarLook; trail?: { a: string; b: string } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = 150 * dpr;
    c.height = 84 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 150, 84);
    drawCar(ctx, 75, trail ? 52 : 72, 96, look, trail ? { nitro: 1, trail, time: 0.4, fx: 1 } : { fx: 1 });
  }, [look, trail]);
  return <canvas ref={ref} style={{ width: 150, height: 84 }} aria-hidden />;
}

function Preview({ item, avatar, car }: { item: ItemDef; avatar: Avatar; car: CarLook }) {
  const d = item.data;
  switch (item.kind) {
    case "avatar":
      return <AvatarBadge avatar={{ ...avatar, icon: item.id }} size={58} />;
    case "color":
      return <AvatarBadge avatar={{ ...avatar, color: item.id }} size={58} />;
    case "frame":
      return <AvatarBadge avatar={{ ...avatar, frame: item.id }} size={58} />;
    case "title":
      return <Chip tone="var(--tq-b)" className="!h-7 !text-[13px] !px-3">{item.name}</Chip>;
    case "theme":
      return (
        <span className="h-14 w-24 rounded-xl relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${d.bg}, ${d.bg2})`, border: "1px solid var(--tq-line2)" }}>
          <i className="absolute left-2.5 top-2.5 h-3 w-12 rounded-full" style={{ background: `linear-gradient(90deg, ${d.a}, ${d.c}, ${d.b})` }} />
          <i className="absolute left-2.5 bottom-2.5 h-5 w-5 rounded-md" style={{ background: String(d.a) }} />
          <i className="absolute left-9 bottom-2.5 h-5 w-5 rounded-md" style={{ background: String(d.b) }} />
          <i className="absolute left-[62px] bottom-2.5 h-5 w-5 rounded-md" style={{ background: String(d.c) }} />
        </span>
      );
    case "vehicle":
      return <CarPreview look={{ ...car, body: Number(d.body), wing: Number(d.wing), width: Number(d.width), height: Number(d.height), lights: String(d.lights) }} />;
    case "paint":
      return <CarPreview look={{ ...car, a: String(d.a), b: String(d.b) }} />;
    case "trail":
      return <CarPreview look={car} trail={{ a: String(d.a), b: String(d.b) }} />;
    case "track":
      return (
        <span className="h-14 w-24 rounded-xl relative overflow-hidden" style={{ background: `linear-gradient(180deg, ${d.sky1}, ${d.sky2})` }}>
          <i className="absolute left-1/2 bottom-1 h-9 w-9 -translate-x-1/2 translate-y-1/3 rounded-full" style={{ background: String(d.sun) }} />
          <i className="absolute inset-x-0 bottom-0 h-3" style={{ background: String(d.road), borderTop: `1px solid ${d.rail}` }} />
        </span>
      );
    case "zen":
      return <span className="h-14 w-24 rounded-xl" style={{ background: `linear-gradient(180deg, ${d.a}, ${d.b})`, border: "1px solid var(--tq-line2)" }} />;
    case "keyboard":
      return (
        <span className={cx("tq-kb", d.style !== "classic" && String(d.style))} style={{ ["--u" as string]: "22px" }}>
          <span className="tq-kb-row">
            {(["f", "g", "h", "j"] as const).map((k, i) => (
              <span key={k} className={cx("tq-key", i === 3 && "next")} style={{ ["--f" as string]: ["#34d399", "#34d399", "#38bdf8", "#38bdf8"][i] }}>{k.toUpperCase()}</span>
            ))}
          </span>
        </span>
      );
  }
}

function Shop() {
  const state = useGame((s) => s.state);
  const [kind, setKind] = useState<ItemKind>("avatar");
  const { profile, inventory } = state;
  const owned = useMemo(() => new Set(inventory.owned), [inventory.owned]);
  const items = useMemo(() => ITEMS.filter((i) => i.kind === kind), [kind]);
  const car: CarLook = useMemo(() => {
    const v = itemById(profile.equipped.vehicle)?.data ?? { body: 1, wing: 0, width: 1, height: 1, lights: "bar" };
    const p = itemById(profile.equipped.paint)?.data ?? { a: "#f472b6", b: "#7c3aed" };
    return { body: Number(v.body), wing: Number(v.wing), width: Number(v.width), height: Number(v.height), lights: String(v.lights), a: String(p.a), b: String(p.b) };
  }, [profile.equipped.vehicle, profile.equipped.paint]);
  const equippedId = (i: ItemDef) => (i.kind === "avatar" ? profile.avatar.icon : i.kind === "color" ? profile.avatar.color : i.kind === "frame" ? profile.avatar.frame : profile.equipped[i.kind]);
  const have = (k: ItemKind) => ITEMS.filter((i) => i.kind === k && owned.has(i.id)).length;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex flex-wrap gap-1.5 flex-1">
          {KINDS.map((k) => (
            <button key={k} type="button" className={cx("tq-tab !h-8", k === kind && "on")} onClick={() => { sfx.click(); setKind(k); }}>
              {KIND_NAME[k]} <span className="tq-num text-[10.5px] tq-dim !inline">{have(k)}/{ITEMS.filter((i) => i.kind === k).length}</span>
            </button>
          ))}
        </div>
        <span className="tq-well px-3.5 py-2 inline-flex items-center gap-2">
          <span className="tq-label">Your coins</span>
          <CoinCount n={profile.coins} size={15} className="text-[16px]" />
        </span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {items.map((i) => {
          const mine = owned.has(i.id);
          const on = equippedId(i) === i.id;
          const afford = i.price != null && profile.coins >= i.price;
          return (
            <div key={i.id} className={cx("tq-card p-4 flex flex-col", on && "tq-glow")} style={{ ["--tone" as string]: RARITY_COLOR[i.rarity] }}>
              <div className="h-[86px] flex items-center justify-center" style={{ opacity: mine ? 1 : 0.55 }}>
                <Preview item={i} avatar={profile.avatar} car={car} />
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className="tq-display font-semibold text-[14px] truncate flex-1">{i.name}</span>
                <span className="tq-label" style={{ color: RARITY_COLOR[i.rarity] }}>{i.rarity}</span>
              </div>
              <p className="text-[11.5px] tq-dim mt-0.5 min-h-[32px] leading-snug">{i.text}</p>
              <div className="mt-2">
                {on ? (
                  <Btn size="sm" className="w-full" disabled icon={<Check size={14} />}>In use</Btn>
                ) : mine ? (
                  <Btn size="sm" variant="primary" className="w-full" onClick={() => void game().equip(i)}>Use</Btn>
                ) : i.price != null ? (
                  <Btn
                    size="sm"
                    className="w-full"
                    disabled={!afford}
                    quiet
                    title={afford ? undefined : `${(i.price - profile.coins).toLocaleString("en")} more coins needed`}
                    onClick={() =>
                      void game()
                        .buy(i)
                        .then((ok) => {
                          if (!ok) return;
                          sfx.coin();
                          void game().equip(i);
                        })
                    }
                  >
                    <CoinCount n={i.price} size={13} className="text-[12.5px]" />
                    <span className="ml-1">{afford ? "Get it" : "Not enough yet"}</span>
                  </Btn>
                ) : (
                  <div className="h-[30px] flex items-center justify-center gap-1.5 text-[11.5px] tq-dim rounded-[9px]" style={{ border: "1px dashed var(--tq-line2)" }}>
                    <Lock size={12} /> {unlockText(i)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-[11.5px] tq-dim mt-4">Coins come only from playing: rounds, stars, missions, levels and achievements. Nothing in TypeQuest is sold for money, and nothing here makes anyone type faster.</p>
    </div>
  );
}

function Achievements() {
  const state = useGame((s) => s.state);
  const zone = useGame((s) => s.nexus.homeZone);
  const all = useMemo(() => achievementsOf(state, CATALOG), [state]);
  const earned = all.filter((a) => a.earnedAt != null).length;
  const groups = Object.keys(GROUP_NAME) as AchievementGroup[];
  return (
    <div className="space-y-5">
      <Panel className="p-5 flex flex-wrap items-center gap-6">
        <div>
          <div className="tq-label">Earned</div>
          <div className="tq-num text-[32px] font-bold leading-none mt-1">{earned}<span className="text-[15px] tq-dim font-medium"> / {all.length}</span></div>
        </div>
        <div className="flex-1 min-w-[200px]"><Bar value={earned / all.length} height={10} tone="#fbbf24" tone2="#fb923c" /></div>
        <div className="flex gap-4">
          {(["bronze", "silver", "gold", "platinum"] as const).map((t) => (
            <div key={t} className="text-center">
              <div className="tq-num text-[18px] font-semibold" style={{ color: TIER_COLOR[t] }}>{all.filter((a) => a.def.tier === t && a.earnedAt != null).length}</div>
              <div className="tq-label">{t}</div>
            </div>
          ))}
        </div>
      </Panel>
      {groups.map((g) => {
        const list = all.filter((a) => a.def.group === g);
        if (!list.length) return null;
        return (
          <div key={g}>
            <SectionTitle title={GROUP_NAME[g]} sub={`${list.filter((a) => a.earnedAt != null).length} of ${list.length}`} />
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {list.map((a) => {
                const got = a.earnedAt != null;
                const hidden = a.def.secret && !got;
                const color = TIER_COLOR[a.def.tier];
                return (
                  <div key={a.def.id} className="tq-card p-3.5 flex items-center gap-3" style={{ opacity: got ? 1 : 0.72 }}>
                    <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center shrink-0" style={{ color: got ? color : "var(--tq-dim)", background: got ? `color-mix(in oklab, ${color} 16%, transparent)` : "var(--tq-raise)", boxShadow: got ? `inset 0 0 0 1px color-mix(in oklab, ${color} 45%, transparent)` : undefined }}>
                      <Icon name={hidden ? "Sparkles" : a.def.icon} size={20} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="tq-display font-semibold text-[13.5px] truncate">{hidden ? "Hidden achievement" : a.def.name}</span>
                        <span className="tq-label ml-auto" style={{ color }}>{a.def.tier}</span>
                      </div>
                      <p className="text-[11.5px] tq-dim leading-snug">{hidden ? "Keep playing: it shows itself when you earn it." : a.def.text}</p>
                      {got ? (
                        <p className="text-[11px] mt-1" style={{ color }}>Earned {dayLabel(dayOfMs(a.earnedAt!, zone))}</p>
                      ) : !hidden && a.def.need > 1 ? (
                        <div className="flex items-center gap-2 mt-1.5">
                          <div className="flex-1"><Bar value={a.progress} height={4} /></div>
                          <span className="tq-num text-[10.5px] tq-dim">{Math.min(a.def.need, Math.floor(a.have)).toLocaleString("en")} / {a.def.need.toLocaleString("en")}</span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Trophies() {
  const state = useGame((s) => s.state);
  const zone = useGame((s) => s.nexus.homeZone);
  const { campaign, inventory } = state;
  const seasons = Object.entries(inventory.trophies).filter(([id]) => id.startsWith("season-"));
  return (
    <div className="space-y-5">
      <div>
        <SectionTitle icon="Trophy" title="World trophies" sub={`One for each boss · ${totalStars(campaign)} campaign stars so far`} />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {WORLDS.map((w) => {
            const won = bossBeaten(campaign, w.n);
            const at = inventory.trophies[`world-${w.n}`];
            return (
              <div key={w.id} className={cx("tq-card p-4 text-center", won && "tq-glow")} style={{ ["--tone" as string]: w.color, opacity: won ? 1 : 0.6 }}>
                <span className={cx("h-16 w-16 rounded-2xl inline-flex items-center justify-center", won && "tq-float")} style={{ color: won ? "#04121a" : "var(--tq-dim)", background: won ? `linear-gradient(135deg, ${w.color}, ${w.color2})` : "var(--tq-raise)" }}>
                  {won ? <Trophy size={30} /> : <Lock size={22} />}
                </span>
                <p className="tq-display font-semibold mt-3">{w.trophy}</p>
                <p className="text-[11.5px] tq-dim">{w.name}</p>
                <p className="text-[11px] mt-1" style={{ color: won ? w.color : "var(--tq-dim)" }}>{won ? (at ? `Won ${dayLabel(dayOfMs(at, zone))}` : "Won") : `Beat ${w.levels[6].boss?.name ?? "the boss"}`}</p>
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <SectionTitle icon="Sparkles" title="Season trophies" sub="For finishing every goal of a monthly season" />
        {seasons.length ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {seasons.map(([id, at]) => (
              <div key={id} className="tq-card p-4 text-center tq-glow" style={{ ["--tone" as string]: "#fbbf24" }}>
                <span className="h-14 w-14 rounded-2xl inline-flex items-center justify-center" style={{ color: "#04121a", background: "linear-gradient(135deg, #fde68a, #f59e0b)" }}><Icon name="Medal" size={26} /></span>
                <p className="tq-display font-semibold mt-3">Season {id.slice(7)}</p>
                <p className="text-[11px] tq-dim">Completed {dayLabel(dayOfMs(at, zone))}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm tq-dim">Finish all three goals of a season (see Missions) and its trophy stands here.</p>
        )}
      </div>
    </div>
  );
}

/** A certificate as a picture, drawn at print size. */
function drawCertificate(cert: Certificate, color: string, rank: string, date: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1600;
  c.height = 1130;
  const x = c.getContext("2d")!;
  const bg = x.createLinearGradient(0, 0, 1600, 1130);
  bg.addColorStop(0, "#0b1022");
  bg.addColorStop(1, "#1a1035");
  x.fillStyle = bg;
  x.fillRect(0, 0, 1600, 1130);
  const edge = x.createLinearGradient(0, 0, 1600, 0);
  edge.addColorStop(0, "#22d3ee");
  edge.addColorStop(0.5, color);
  edge.addColorStop(1, "#a78bfa");
  x.strokeStyle = edge;
  x.lineWidth = 6;
  x.strokeRect(46, 46, 1508, 1038);
  x.lineWidth = 1.5;
  x.strokeRect(66, 66, 1468, 998);
  x.textAlign = "center";
  x.fillStyle = "#94a3b8";
  x.font = '600 26px Oxanium, "Segoe UI", sans-serif';
  x.fillText("N E X U S   T Y P E Q U E S T", 800, 170);
  x.fillStyle = "#e2e8f0";
  x.font = '300 46px Oxanium, "Segoe UI", sans-serif';
  x.fillText("Certificate of Achievement", 800, 258);
  x.fillStyle = color;
  x.font = '700 78px Oxanium, "Segoe UI", sans-serif';
  x.fillText(cert.title, 800, 400);
  x.fillStyle = "#94a3b8";
  x.font = '400 28px "Segoe UI", sans-serif';
  x.fillText("awarded to", 800, 482);
  x.fillStyle = "#f8fafc";
  x.font = '600 66px Oxanium, "Segoe UI", sans-serif';
  x.fillText(cert.name || "Typist", 800, 574);
  x.strokeStyle = "rgba(148,163,184,0.5)";
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(480, 606);
  x.lineTo(1120, 606);
  x.stroke();
  x.fillStyle = "#cbd5e1";
  x.font = '400 30px "Segoe UI", sans-serif';
  x.fillText(`for typing ${Math.round(cert.wpm)} words a minute at ${cert.accuracy.toFixed(1)}% accuracy`, 800, 676);
  x.fillText(`in a timed test of ${cert.minutes} minute${cert.minutes === 1 ? "" : "s"}, without an on-screen keyboard`, 800, 722);
  // the seal
  x.save();
  x.translate(800, 880);
  x.fillStyle = color;
  x.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = i % 2 === 0 ? 88 : 78;
    if (i === 0) x.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  x.closePath();
  x.fill();
  x.fillStyle = "#0b1022";
  x.beginPath();
  x.arc(0, 0, 62, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = color;
  x.font = "700 40px Oxanium, sans-serif";
  x.fillText(`${Math.round(cert.wpm)}`, 0, 6);
  x.font = "600 15px Oxanium, sans-serif";
  x.fillText("WPM", 0, 30);
  x.restore();
  x.fillStyle = "#94a3b8";
  x.font = '400 24px "Segoe UI", sans-serif';
  x.textAlign = "left";
  x.fillText(date, 150, 990);
  x.textAlign = "right";
  x.fillText(`Rank: ${rank}`, 1450, 990);
  return c;
}

function Certificates() {
  const state = useGame((s) => s.state);
  const zone = useGame((s) => s.nexus.homeZone);
  const { certificates } = state.inventory;
  const rank = rankDef(state.profile.rank).name;
  const save = async (cert: Certificate) => {
    await document.fonts?.ready;
    const canvas = drawCertificate(cert, certById(cert.id)?.color ?? "#fbbf24", rank, dayLabel(dayOfMs(cert.at, zone), "long"));
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) return;
    try {
      const where = await savePng(`TypeQuest certificate - ${cert.title}.png`, blob);
      if (where) game().notify({ kind: "good", title: "Certificate saved", text: where });
    } catch (e) {
      game().notify({ kind: "bad", title: "The certificate could not be saved", text: e instanceof Error ? e.message : String(e) });
    }
  };
  if (!certificates.length) return <Empty icon="Award" title="No certificates yet" text={`There are ${CERTS.length} certification tests, from touch-typing foundations to expert speed. Each one you pass gives a certificate with your name on it.`} action={<Btn variant="primary" onClick={() => game().go({ name: "setup", mode: "cert" })}>See the tests</Btn>} />;
  return (
    <div className="grid md:grid-cols-2 gap-4">
      {[...certificates].sort((a, b) => b.at - a.at).map((cert) => {
        const color = certById(cert.id)?.color ?? "#fbbf24";
        return (
          <div key={cert.id} className="rounded-2xl p-[2px]" style={{ background: `linear-gradient(120deg, #22d3ee, ${color}, #a78bfa)` }}>
            <div className="rounded-[14px] p-6 text-center" style={{ background: "linear-gradient(135deg, #0b1022, #1a1035)" }}>
              <p className="tq-label">NEXUS TypeQuest · Certificate of Achievement</p>
              <h3 className="tq-display text-[24px] font-bold mt-3" style={{ color }}>{cert.title}</h3>
              <p className="text-xs tq-dim mt-3">awarded to</p>
              <p className="tq-display text-[22px] font-semibold">{cert.name || "Typist"}</p>
              <p className="text-[13px] mt-3" style={{ color: "var(--tq-ink2)" }}>
                {Math.round(cert.wpm)} WPM at {cert.accuracy.toFixed(1)}% accuracy over {cert.minutes} minute{cert.minutes === 1 ? "" : "s"}
              </p>
              <p className="text-[11.5px] tq-dim mt-1">{dayLabel(dayOfMs(cert.at, zone), "long")}</p>
              <Btn size="sm" className="mt-4" icon={<Download size={14} />} onClick={() => void save(cert)}>Save as a picture</Btn>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Rewards({ tab }: { tab?: RewardTab }) {
  const [at, setAt] = useState<RewardTab>(tab ?? "shop");
  const level = useLevel();
  useEffect(() => {
    if (tab) setAt(tab);
  }, [tab]);
  return (
    <div className="tq-page tq-enter">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Choice value={at} onChange={setAt} options={TABS} />
        <span className="text-xs tq-dim ml-auto">Level {level.level} · items unlock with levels, ranks, bosses and stars</span>
      </div>
      {at === "shop" ? <Shop /> : at === "achievements" ? <Achievements /> : at === "trophies" ? <Trophies /> : <Certificates />}
    </div>
  );
}
