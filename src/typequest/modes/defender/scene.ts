import type { Enemy, PowerKind } from "../../core/defender";

/**
 * Keyboard Defender, seen from above: a starfield, the player's ship at the
 * bottom, and words coming down inside rocks, fighters and missiles. Drawn on
 * a canvas from the state of the game and a list of short-lived effects.
 */

export interface Laser {
  x: number;
  y: number;
  at: number;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  fade: number;
  size: number;
  color: string;
}

export interface Ring {
  x: number;
  y: number;
  at: number;
  color: string;
  size: number;
}

export interface Floater {
  x: number;
  y: number;
  at: number;
  text: string;
  color: string;
}

export interface Effects {
  lasers: Laser[];
  particles: Particle[];
  rings: Ring[];
  floaters: Floater[];
  /** Times of the last hit taken and the last bomb, for the flashes. */
  hurtAt: number;
  flashAt: number;
  /** Time of the last shot, for the recoil. */
  shotAt: number;
}

export interface Field {
  /** Seconds. */
  time: number;
  enemies: Enemy[];
  typed: (id: number) => number;
  lockedId: number | null;
  shield: boolean;
  slowed: boolean;
  /** 0 to 1: how much glow and motion to draw. */
  fx: number;
  /** Text size factor. */
  scale: number;
}

export const POWER_COLOR: Record<PowerKind, string> = { shield: "#22d3ee", slow: "#818cf8", bomb: "#fb923c", repair: "#4ade80" };
export const BASE_Y = 0.84;
export const SHIP_Y = 0.92;

const NOISE = Array.from({ length: 256 }, (_, i) => {
  const x = Math.sin(i * 91.7 + 47.3) * 15731.743;
  return x - Math.floor(x);
});

export const emptyEffects = (): Effects => ({ lasers: [], particles: [], rings: [], floaters: [], hurtAt: -1e9, flashAt: -1e9, shotAt: -1e9 });

/** Sparks flying out of a point. */
export function burst(fx: Effects, x: number, y: number, color: string, count: number, speed = 160) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random());
    fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: 1.4 + Math.random() * 1.6, size: 1.5 + Math.random() * 2.5, color });
  }
  if (fx.particles.length > 420) fx.particles.splice(0, fx.particles.length - 420);
}

export function updateEffects(fx: Effects, dt: number, now: number) {
  for (const p of fx.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt;
    p.vy *= 1 - 1.6 * dt;
    p.life -= p.fade * dt;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
  fx.lasers = fx.lasers.filter((l) => now - l.at < 0.14);
  fx.rings = fx.rings.filter((r) => now - r.at < 0.55);
  fx.floaters = fx.floaters.filter((f) => now - f.at < 1.1);
}

export const enemyColor = (e: Enemy): string => (e.kind === "power" ? POWER_COLOR[e.power ?? "shield"] : e.kind === "boss" ? "#fb7185" : e.kind === "missile" ? "#f87171" : e.kind === "fast" ? "#fbbf24" : e.kind === "ship" ? "#f472b6" : "#c084fc");

function rock(ctx: CanvasRenderingContext2D, e: Enemy, r: number, t: number) {
  ctx.save();
  ctx.rotate(t * (0.3 + NOISE[e.id & 255] * 0.5) * (e.id % 2 ? 1 : -1));
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, "#7e22ce");
  g.addColorStop(1, "#2e1065");
  ctx.fillStyle = g;
  ctx.strokeStyle = "#c084fc";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.76 + NOISE[(e.id * 13 + i * 7) & 255] * 0.3);
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(20,6,45,0.75)";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc((NOISE[(e.id * 5 + i) & 255] - 0.5) * r, (NOISE[(e.id * 9 + i) & 255] - 0.5) * r, r * (0.1 + NOISE[(e.id + i * 3) & 255] * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function fighter(ctx: CanvasRenderingContext2D, r: number, t: number, glow: number) {
  // nose down: it is coming for the base
  if (glow > 0) {
    ctx.fillStyle = `rgba(244,114,182,${0.5 * glow})`;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.9, r * 0.2, r * (0.35 + 0.12 * Math.sin(t * 30)), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#9d174d";
  ctx.strokeStyle = "#f9a8d4";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.lineTo(r * 0.95, -r * 0.55);
  ctx.lineTo(r * 0.35, -r * 0.35);
  ctx.lineTo(0, -r * 0.8);
  ctx.lineTo(-r * 0.35, -r * 0.35);
  ctx.lineTo(-r * 0.95, -r * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fbcfe8";
  ctx.beginPath();
  ctx.ellipse(0, r * 0.2, r * 0.16, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

function comet(ctx: CanvasRenderingContext2D, r: number, glow: number) {
  const tail = ctx.createLinearGradient(0, 0, 0, -r * 3.4);
  tail.addColorStop(0, "rgba(251,191,36,0.85)");
  tail.addColorStop(1, "rgba(251,191,36,0)");
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(-r * 0.6, 0);
  ctx.lineTo(0, -r * 3.4);
  ctx.lineTo(r * 0.6, 0);
  ctx.closePath();
  ctx.fill();
  if (glow > 0) {
    ctx.shadowColor = "#fbbf24";
    ctx.shadowBlur = 14 * glow;
  }
  ctx.fillStyle = "#fef3c7";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

function missile(ctx: CanvasRenderingContext2D, r: number, t: number) {
  ctx.fillStyle = `rgba(251,146,60,${0.6 + 0.3 * Math.sin(t * 40)})`;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.8);
  ctx.lineTo(0, -r * (1.7 + 0.3 * Math.sin(t * 33)));
  ctx.lineTo(r * 0.3, -r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ef4444";
  ctx.strokeStyle = "#fecaca";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.lineTo(r * 0.42, r * 0.2);
  ctx.lineTo(r * 0.42, -r * 0.8);
  ctx.lineTo(-r * 0.42, -r * 0.8);
  ctx.lineTo(-r * 0.42, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function capsule(ctx: CanvasRenderingContext2D, e: Enemy, r: number, t: number, glow: number) {
  const color = POWER_COLOR[e.power ?? "shield"];
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 4);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * (1.25 + 0.12 * Math.sin(t * 4)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (glow > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 18 * glow;
  }
  ctx.fillStyle = "#0b1020";
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  switch (e.power) {
    case "repair":
      ctx.moveTo(-r * 0.42, 0);
      ctx.lineTo(r * 0.42, 0);
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(0, r * 0.42);
      ctx.stroke();
      break;
    case "bomb":
      ctx.arc(0, r * 0.08, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.28);
      ctx.lineTo(r * 0.42, -r * 0.5);
      ctx.stroke();
      break;
    case "slow":
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.moveTo(0, -r * 0.26);
      ctx.lineTo(0, 0);
      ctx.lineTo(r * 0.2, r * 0.12);
      ctx.stroke();
      break;
    default:
      ctx.moveTo(0, -r * 0.48);
      ctx.lineTo(r * 0.4, -r * 0.26);
      ctx.lineTo(r * 0.4, r * 0.06);
      ctx.quadraticCurveTo(r * 0.3, r * 0.4, 0, r * 0.52);
      ctx.quadraticCurveTo(-r * 0.3, r * 0.4, -r * 0.4, r * 0.06);
      ctx.lineTo(-r * 0.4, -r * 0.26);
      ctx.closePath();
      ctx.stroke();
  }
  ctx.lineCap = "butt";
}

function bossShip(ctx: CanvasRenderingContext2D, e: Enemy, r: number, t: number, glow: number) {
  const left = (e.queue?.length ?? 0) + 1;
  const total = e.total ?? left;
  if (glow > 0) {
    ctx.shadowColor = "#fb7185";
    ctx.shadowBlur = 26 * glow;
  }
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, "#4c0519");
  g.addColorStop(1, "#be123c");
  ctx.fillStyle = g;
  ctx.strokeStyle = "#fda4af";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.95);
  ctx.lineTo(r * 0.7, r * 0.3);
  ctx.lineTo(r * 1.9, r * 0.1);
  ctx.lineTo(r * 2.1, -r * 0.5);
  ctx.lineTo(r * 0.9, -r * 0.35);
  ctx.lineTo(r * 0.5, -r * 0.9);
  ctx.lineTo(-r * 0.5, -r * 0.9);
  ctx.lineTo(-r * 0.9, -r * 0.35);
  ctx.lineTo(-r * 2.1, -r * 0.5);
  ctx.lineTo(-r * 1.9, r * 0.1);
  ctx.lineTo(-r * 0.7, r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  // the bridge
  ctx.fillStyle = `rgba(254,205,211,${0.75 + 0.25 * Math.sin(t * 5)})`;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.15, r * 0.24, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  // one light per word it can still take
  for (let i = 0; i < total; i++) {
    const x = (i - (total - 1) / 2) * r * 0.42;
    ctx.fillStyle = i < left ? "#fde047" : "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.arc(x, -r * 0.62, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function label(ctx: CanvasRenderingContext2D, e: Enemy, typed: number, x: number, y: number, locked: boolean, color: string, scale: number, w: number) {
  const size = Math.round((e.kind === "boss" ? 19 : e.kind === "missile" || e.kind === "fast" ? 15 : 16) * scale);
  ctx.font = `600 ${size}px "JetBrains Mono", Consolas, monospace`;
  const adv = ctx.measureText("m").width;
  const tw = adv * e.word.length;
  const pad = size * 0.5;
  const bw = tw + pad * 2;
  const bh = size * 1.55;
  const bx = Math.max(4, Math.min(w - bw - 4, x - bw / 2));
  ctx.fillStyle = locked ? "rgba(4,10,24,0.94)" : "rgba(6,8,18,0.8)";
  ctx.strokeStyle = locked ? "#f8fafc" : color;
  ctx.lineWidth = locked ? 2 : 1.2;
  ctx.beginPath();
  ctx.roundRect(bx, y, bw, bh, bh / 2);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (let i = 0; i < e.word.length; i++) {
    ctx.fillStyle = i < typed ? color : i === typed && locked ? "#ffffff" : "rgba(241,245,249,0.92)";
    ctx.globalAlpha = i < typed ? 0.55 : 1;
    ctx.fillText(e.word[i], bx + pad + i * adv, y + bh / 2 + 1);
  }
  ctx.globalAlpha = 1;
  if (locked && typed < e.word.length) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(bx + pad + typed * adv, y + bh - 4, adv, 2);
  }
}

/** Where an enemy is on a canvas of this size, and how big. */
export function place(e: Enemy, w: number, h: number): { x: number; y: number; r: number } {
  const unit = Math.max(13, Math.min(w, h) * 0.034);
  const r = e.kind === "boss" ? unit * 2 : e.kind === "fast" ? unit * 0.6 : e.kind === "missile" ? unit * 0.62 : e.kind === "power" ? unit * 0.95 : unit * (1 + Math.min(0.5, e.word.length * 0.05));
  return { x: e.x * w, y: e.y * h * BASE_Y, r };
}

export function drawField(ctx: CanvasRenderingContext2D, w: number, h: number, f: Field, fx: Effects) {
  const t = f.time;
  const baseY = h * BASE_Y;
  const shipX = w / 2;
  const shipY = h * SHIP_Y;

  // ---- space
  const bg = ctx.createRadialGradient(w / 2, 0, 0, w / 2, 0, Math.max(w, h));
  bg.addColorStop(0, f.slowed ? "#1e1b6b" : "#2a0a55");
  bg.addColorStop(0.55, "#0d0424");
  bg.addColorStop(1, "#04020c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  if (f.fx > 0) {
    for (const [nx, ny, nr, c] of [
      [0.18, 0.3, 0.42, "rgba(168,85,247,0.13)"],
      [0.82, 0.55, 0.5, "rgba(236,72,153,0.09)"],
      [0.5, 0.95, 0.5, "rgba(34,211,238,0.07)"],
    ] as const) {
      const n = ctx.createRadialGradient(w * nx, h * ny, 0, w * nx, h * ny, Math.max(w, h) * nr);
      n.addColorStop(0, c);
      n.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = n;
      ctx.fillRect(0, 0, w, h);
    }
  }
  for (let i = 0; i < 110; i++) {
    const layer = i % 3;
    const speed = (8 + layer * 16) * (f.slowed ? 0.4 : 1) * (f.fx > 0 ? 1 : 0);
    const x = NOISE[i] * w;
    const y = (NOISE[(i + 97) & 255] * h + t * speed) % h;
    ctx.globalAlpha = 0.3 + 0.2 * layer + 0.2 * Math.sin(t * (1 + NOISE[(i + 31) & 255] * 2) + i);
    ctx.fillStyle = layer === 2 ? "#e9d5ff" : "#ffffff";
    ctx.fillRect(x, y, 1 + layer * 0.6, 1 + layer * 0.6);
  }
  ctx.globalAlpha = 1;

  // ---- the base line and its shield
  const line = ctx.createLinearGradient(0, 0, w, 0);
  line.addColorStop(0, "rgba(34,211,238,0)");
  line.addColorStop(0.5, "rgba(34,211,238,0.9)");
  line.addColorStop(1, "rgba(34,211,238,0)");
  ctx.fillStyle = line;
  ctx.fillRect(0, baseY - 1, w, 2);
  ctx.fillStyle = "rgba(34,211,238,0.06)";
  ctx.fillRect(0, baseY, w, h - baseY);
  if (f.shield) {
    ctx.strokeStyle = `rgba(103,232,249,${0.6 + 0.25 * Math.sin(t * 5)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(w / 2, baseY + h * 0.2, w * 0.6, h * 0.24, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.strokeStyle = "rgba(103,232,249,0.2)";
    ctx.lineWidth = 10;
    ctx.stroke();
  }

  // ---- the line to the locked word
  const locked = f.lockedId != null ? f.enemies.find((e) => e.id === f.lockedId) : undefined;
  if (locked) {
    const p = place(locked, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.setLineDash([4, 7]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(shipX, shipY);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // ---- enemies, the nearest drawn last so its word is on top
  const order = [...f.enemies].sort((a, b) => a.y - b.y);
  for (const e of order) {
    const p = place(e, w, h);
    if (p.y < -p.r * 3) continue;
    const color = enemyColor(e);
    ctx.save();
    ctx.translate(p.x, p.y);
    switch (e.kind) {
      case "ship":
        fighter(ctx, p.r, t, f.fx);
        break;
      case "fast":
        comet(ctx, p.r, f.fx);
        break;
      case "missile":
        missile(ctx, p.r, t);
        break;
      case "power":
        capsule(ctx, e, p.r, t, f.fx);
        break;
      case "boss":
        bossShip(ctx, e, p.r, t, f.fx);
        break;
      default:
        rock(ctx, e, p.r, t);
    }
    if (e.id === f.lockedId) {
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath();
      ctx.arc(0, 0, p.r * (e.kind === "boss" ? 2.3 : 1.55), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    label(ctx, e, f.typed(e.id), p.x, p.y + p.r * (e.kind === "boss" ? 1.15 : 1.25) + 4, e.id === f.lockedId, color, f.scale, w);
  }

  // ---- lasers
  for (const l of fx.lasers) {
    const a = 1 - (t - l.at) / 0.14;
    ctx.strokeStyle = l.color;
    ctx.globalAlpha = 0.45 * a;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(shipX, shipY - 14);
    ctx.lineTo(l.x, l.y);
    ctx.stroke();
    ctx.globalAlpha = a;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // ---- sparks, rings and scores
  for (const p of fx.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  for (const r of fx.rings) {
    const k = (t - r.at) / 0.55;
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3 * (1 - k) + 1;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.size * (0.4 + k * 1.8), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const fl of fx.floaters) {
    const k = (t - fl.at) / 1.1;
    ctx.globalAlpha = 1 - k * k;
    ctx.fillStyle = fl.color;
    ctx.font = `700 ${Math.round(15 * f.scale)}px Oxanium, sans-serif`;
    ctx.fillText(fl.text, fl.x, fl.y - k * 42);
  }
  ctx.globalAlpha = 1;

  // ---- the player's ship, turned towards what it is shooting at
  const aim = locked ? place(locked, w, h) : null;
  const angle = aim ? Math.max(-1.1, Math.min(1.1, Math.atan2(aim.x - shipX, shipY - aim.y))) : 0;
  const recoil = Math.max(0, 1 - (t - fx.shotAt) / 0.1) * 4;
  const u = Math.max(15, Math.min(w, h) * 0.04);
  ctx.save();
  ctx.translate(shipX, shipY + recoil);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(251,191,36,${0.7 + 0.3 * Math.sin(t * 40)})`;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * u * 0.38 - u * 0.14, u * 0.62);
    ctx.lineTo(side * u * 0.38, u * (1.15 + 0.2 * Math.sin(t * 50 + side)));
    ctx.lineTo(side * u * 0.38 + u * 0.14, u * 0.62);
    ctx.closePath();
    ctx.fill();
  }
  if (f.fx > 0) {
    ctx.shadowColor = "#22d3ee";
    ctx.shadowBlur = 16 * f.fx;
  }
  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.moveTo(0, -u * 1.1);
  ctx.lineTo(u * 0.34, -u * 0.1);
  ctx.lineTo(u * 0.98, u * 0.62);
  ctx.lineTo(u * 0.3, u * 0.5);
  ctx.lineTo(0, u * 0.74);
  ctx.lineTo(-u * 0.3, u * 0.5);
  ctx.lineTo(-u * 0.98, u * 0.62);
  ctx.lineTo(-u * 0.34, -u * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#22d3ee";
  ctx.beginPath();
  ctx.moveTo(0, -u * 0.72);
  ctx.lineTo(u * 0.17, u * 0.06);
  ctx.lineTo(-u * 0.17, u * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // ---- a hit on the base, a bomb going off
  const hurt = 1 - (t - fx.hurtAt) / 0.5;
  if (hurt > 0) {
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7);
    v.addColorStop(0, "rgba(239,68,68,0)");
    v.addColorStop(1, `rgba(239,68,68,${0.55 * hurt})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }
  const flash = 1 - (t - fx.flashAt) / 0.35;
  if (flash > 0 && f.fx > 0) {
    ctx.fillStyle = `rgba(255,255,255,${0.5 * flash * f.fx})`;
    ctx.fillRect(0, 0, w, h);
  }
}
