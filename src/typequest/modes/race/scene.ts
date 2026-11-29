/**
 * Speed Highway, as seen from behind the car: a road running to the horizon
 * under a low sun, drawn on a canvas. Everything is computed from a handful
 * of numbers (how far the car has come, how fast it goes, where the other
 * cars are), so the picture is the same whatever the frame rate.
 */

export interface TrackLook {
  sky1: string;
  sky2: string;
  sun: string;
  grid: string;
  road: string;
  rail: string;
  scenery: string;
}

export interface CarLook {
  /** Shape 1 to 5, wing 0 to 3, relative width and height, style of the tail lights. */
  body: number;
  wing: number;
  width: number;
  height: number;
  lights: string;
  a: string;
  b: string;
}

export interface SceneCar {
  /** Metres ahead of the player's car. */
  ahead: number;
  /** Lane, -1 (left edge) to 1 (right edge). */
  lane: number;
  look: CarLook;
  name: string;
  ghost?: boolean;
}

export interface Scene {
  track: TrackLook;
  /** Metres driven. */
  scroll: number;
  /** Metres per second. */
  speed: number;
  /** 0 to 1: how hard the nitro is burning. */
  nitro: number;
  cars: SceneCar[];
  player: CarLook;
  trail: { a: string; b: string };
  /** Metres to the finish line (null: not in sight). */
  finish: number | null;
  /** Seconds, for flicker and sway. */
  time: number;
  /** 0 to 1: how much glow and motion to draw. */
  fx: number;
}

const D0 = 16;
const D_MAX = 340;

export function rgba(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function shade(hex: string, f: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/** Fixed pseudo-random numbers, so stars and hills stand still. */
const NOISE = Array.from({ length: 256 }, (_, i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
});

function lights(ctx: CanvasRenderingContext2D, look: CarLook, w: number, h: number, glow: number) {
  const red = "#ff3b5c";
  ctx.fillStyle = red;
  if (glow > 0) {
    ctx.shadowColor = red;
    ctx.shadowBlur = w * 0.12 * glow;
  }
  const y = -h * 0.42;
  const t = Math.max(2, h * 0.09);
  switch (look.lights) {
    case "twin":
      ctx.fillRect(-w * 0.42, y, w * 0.22, t);
      ctx.fillRect(w * 0.2, y, w * 0.22, t);
      break;
    case "stack":
      ctx.fillRect(-w * 0.43, y - t * 1.6, w * 0.1, t * 2.6);
      ctx.fillRect(w * 0.33, y - t * 1.6, w * 0.1, t * 2.6);
      break;
    case "line":
      ctx.fillRect(-w * 0.44, y, w * 0.88, Math.max(1.5, t * 0.55));
      break;
    case "ring":
      for (const x of [-0.31, 0.31]) {
        ctx.beginPath();
        ctx.arc(w * x, y + t / 2, t * 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    default:
      ctx.fillRect(-w * 0.43, y, w * 0.3, t);
      ctx.fillRect(w * 0.13, y, w * 0.3, t);
      ctx.fillRect(-w * 0.13, y + t * 0.3, w * 0.26, t * 0.4);
  }
  ctx.shadowBlur = 0;
}

/** A car from behind, standing on (x, y). `size` is its width in pixels. */
export function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, look: CarLook, opts: { nitro?: number; trail?: { a: string; b: string }; time?: number; fx?: number; ghost?: boolean } = {}) {
  const w = size * look.width;
  const h = size * 0.44 * look.height;
  const fx = opts.fx ?? 1;
  ctx.save();
  ctx.translate(x, y);
  if (opts.ghost) ctx.globalAlpha = 0.34;

  // shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(0, h * 0.02, w * 0.56, h * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  // nitro flames come out under the bumper
  const nitro = opts.nitro ?? 0;
  if (nitro > 0 && opts.trail) {
    const t = opts.time ?? 0;
    for (const side of [-1, 1]) {
      const len = h * (0.9 + 0.5 * Math.sin(t * 38 + side) + 0.3 * Math.sin(t * 61)) * nitro;
      const g = ctx.createLinearGradient(0, -h * 0.05, 0, len);
      g.addColorStop(0, opts.trail.b);
      g.addColorStop(0.35, opts.trail.a);
      g.addColorStop(1, rgba(opts.trail.a, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.2 - w * 0.07, -h * 0.06);
      ctx.quadraticCurveTo(side * w * 0.2, len * 1.25, side * w * 0.2 + w * 0.07, -h * 0.06);
      ctx.fill();
    }
  }

  // wheels
  ctx.fillStyle = "#07070c";
  const wheel = w * 0.15;
  ctx.fillRect(-w * 0.5, -h * 0.26, wheel, h * 0.3);
  ctx.fillRect(w * 0.5 - wheel, -h * 0.26, wheel, h * 0.3);

  // body
  const boxy = look.body === 3;
  const low = look.body === 2 || look.body >= 4;
  const g = ctx.createLinearGradient(0, -h, 0, 0);
  g.addColorStop(0, look.a);
  g.addColorStop(1, look.b);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h * 0.08);
  ctx.lineTo(-w * 0.5, -h * 0.5);
  ctx.lineTo(-w * (boxy ? 0.47 : 0.4), -h * (low ? 0.6 : 0.66));
  ctx.lineTo(w * (boxy ? 0.47 : 0.4), -h * (low ? 0.6 : 0.66));
  ctx.lineTo(w * 0.5, -h * 0.5);
  ctx.lineTo(w * 0.5, -h * 0.08);
  ctx.closePath();
  ctx.fill();

  // cabin
  const top = boxy ? 1.12 : low ? 0.92 : 1;
  ctx.fillStyle = shade(look.b, 0.75);
  ctx.beginPath();
  ctx.moveTo(-w * (boxy ? 0.44 : 0.36), -h * (low ? 0.6 : 0.66));
  ctx.lineTo(-w * (boxy ? 0.4 : 0.25), -h * top);
  ctx.lineTo(w * (boxy ? 0.4 : 0.25), -h * top);
  ctx.lineTo(w * (boxy ? 0.44 : 0.36), -h * (low ? 0.6 : 0.66));
  ctx.closePath();
  ctx.fill();
  // rear window
  ctx.fillStyle = "rgba(12,16,34,0.92)";
  ctx.beginPath();
  ctx.moveTo(-w * (boxy ? 0.38 : 0.31), -h * (low ? 0.63 : 0.69));
  ctx.lineTo(-w * (boxy ? 0.36 : 0.23), -h * (top - 0.06));
  ctx.lineTo(w * (boxy ? 0.36 : 0.23), -h * (top - 0.06));
  ctx.lineTo(w * (boxy ? 0.38 : 0.31), -h * (low ? 0.63 : 0.69));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = Math.max(1, w * 0.008);
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -h * (top - 0.1));
  ctx.lineTo(-w * 0.06, -h * (low ? 0.66 : 0.72));
  ctx.stroke();

  // wing
  if (look.wing > 0) {
    const wy = -h * (top + 0.04 + look.wing * 0.05);
    ctx.fillStyle = shade(look.a, 0.6);
    ctx.fillRect(-w * 0.3, wy, w * 0.04, h * 0.2);
    ctx.fillRect(w * 0.26, wy, w * 0.04, h * 0.2);
    ctx.fillStyle = look.a;
    ctx.fillRect(-w * (0.4 + look.wing * 0.03), wy - h * 0.06, w * (0.8 + look.wing * 0.06), h * 0.07);
  }

  // bumper, plate, lights
  ctx.fillStyle = "rgba(4,6,14,0.85)";
  ctx.fillRect(-w * 0.5, -h * 0.2, w, h * 0.14);
  ctx.fillStyle = "rgba(226,232,240,0.85)";
  ctx.fillRect(-w * 0.09, -h * 0.32, w * 0.18, h * 0.09);
  lights(ctx, look, w, h, opts.ghost ? 0 : fx);
  ctx.restore();
}

function scenery(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, s: number, unit: number, track: TrackLook, seed: number, side: number) {
  const u = unit * s;
  const dark = shade(track.sky1, 0.5);
  ctx.save();
  ctx.translate(x, y);
  switch (kind) {
    case "palms": {
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(1, u * 0.16);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * u * 0.3, -u * 1.6, side * u * 0.15, -u * 3.1);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, u * 0.12);
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.6;
        ctx.beginPath();
        ctx.moveTo(side * u * 0.15, -u * 3.1);
        ctx.quadraticCurveTo(side * u * 0.15 + Math.cos(a) * u * 0.9, -u * 3.1 + Math.sin(a) * u * 0.9 - u * 0.3, side * u * 0.15 + Math.cos(a) * u * 1.5, -u * 3.1 + Math.sin(a) * u * 0.5 + u * 0.5);
        ctx.stroke();
      }
      break;
    }
    case "towers": {
      const th = u * (3 + NOISE[seed & 255] * 5);
      const tw = u * (1.1 + NOISE[(seed * 7) & 255] * 0.9);
      ctx.fillStyle = dark;
      ctx.fillRect(-tw / 2, -th, tw, th);
      ctx.fillStyle = rgba(track.rail, 0.75);
      const rows = Math.min(14, Math.floor(th / (u * 0.5)));
      for (let r = 1; r < rows; r++) {
        for (let c = 0; c < 3; c++) {
          if (NOISE[(seed * 13 + r * 5 + c) & 255] > 0.45) ctx.fillRect(-tw / 2 + tw * (0.14 + c * 0.27), -th + r * u * 0.5, tw * 0.16, u * 0.2);
        }
      }
      break;
    }
    case "crystals": {
      for (let i = 0; i < 3; i++) {
        const ch = u * (1.2 + NOISE[(seed + i * 9) & 255] * 2.4);
        const cx = (i - 1) * u * 0.7;
        const g = ctx.createLinearGradient(0, -ch, 0, 0);
        g.addColorStop(0, rgba(track.sun, 0.95));
        g.addColorStop(1, rgba(track.grid, 0.35));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx - u * 0.35, 0);
        ctx.lineTo(cx + (i - 1) * u * 0.2, -ch);
        ctx.lineTo(cx + u * 0.35, 0);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "pylons": {
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(1, u * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -u * 3.4);
      ctx.moveTo(-u * 0.8, -u * 2.9);
      ctx.lineTo(u * 0.8, -u * 2.9);
      ctx.stroke();
      ctx.fillStyle = track.sun;
      ctx.beginPath();
      ctx.arc(0, -u * 3.5, Math.max(1, u * 0.16), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "pines": {
      ctx.fillStyle = dark;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-u * (1 - i * 0.22), -u * i * 0.9);
        ctx.lineTo(0, -u * (1.5 + i * 0.9));
        ctx.lineTo(u * (1 - i * 0.22), -u * i * 0.9);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    default: {
      // floating markers for the orbital road
      ctx.fillStyle = rgba(track.rail, 0.8);
      ctx.beginPath();
      ctx.moveTo(0, -u * 2.6);
      ctx.lineTo(u * 0.3, -u * 2.2);
      ctx.lineTo(0, -u * 1.8);
      ctx.lineTo(-u * 0.3, -u * 2.2);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawScene(ctx: CanvasRenderingContext2D, w: number, h: number, s: Scene) {
  const { track } = s;
  const horizon = Math.round(h * 0.44);
  const ground = h - horizon;
  const roadHalf = w * 0.46;
  // the road bends gently from side to side as it goes
  const sway = Math.sin(s.scroll / 260) * 0.16 + Math.sin(s.scroll / 97) * 0.05;
  const scale = (d: number) => D0 / (D0 + Math.max(0, d));
  const cxAt = (p: number) => w / 2 + sway * w * (1 - p) * (1 - p);
  const yAt = (p: number) => horizon + ground * p;

  // ---- sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, track.sky1);
  sky.addColorStop(1, track.sky2);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizon + 1);

  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 46; i++) {
    const x = ((NOISE[i] * w * 1.4 - sway * w * 0.25) % w + w) % w;
    const y = NOISE[i + 60] * horizon * 0.8;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(s.time * (0.5 + NOISE[i + 120]) + i));
    ctx.globalAlpha = 0.25 + 0.5 * tw * NOISE[i + 180];
    ctx.fillRect(x, y, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  // ---- sun
  const sunR = Math.min(w * 0.17, horizon * 0.62);
  const sunX = w / 2 - sway * w * 0.55;
  const sunY = horizon - sunR * 0.18;
  if (s.fx > 0) {
    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 2.4);
    halo.addColorStop(0, rgba(track.sun, 0.35 * s.fx));
    halo.addColorStop(1, rgba(track.sun, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, horizon);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, horizon);
  ctx.clip();
  const sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sun.addColorStop(0, track.sun);
  sun.addColorStop(1, track.grid);
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = track.sky2;
  for (let i = 0; i < 6; i++) {
    const y = sunY - sunR * 0.1 + i * sunR * 0.19;
    ctx.fillRect(sunX - sunR, y, sunR * 2, 1.5 + i * 1.3);
  }
  ctx.restore();

  // ---- far hills
  ctx.fillStyle = shade(track.sky1, 0.55);
  ctx.beginPath();
  ctx.moveTo(0, horizon + 1);
  const hills = 40;
  for (let i = 0; i <= hills; i++) {
    const x = (i / hills) * w;
    const k = Math.floor(i + sway * 30 + 400);
    const peak = NOISE[k & 255] * NOISE[(k * 3) & 255];
    // a gap in the hills where the road runs out
    const gap = Math.min(1, Math.abs(x - cxAt(0)) / (w * 0.16));
    ctx.lineTo(x, horizon - peak * horizon * 0.34 * gap);
  }
  ctx.lineTo(w, horizon + 1);
  ctx.closePath();
  ctx.fill();

  // ---- ground and its grid
  ctx.fillStyle = shade(track.road, 0.62);
  ctx.fillRect(0, horizon, w, ground);
  ctx.strokeStyle = rgba(track.grid, 0.55);
  ctx.lineWidth = 1;
  const gridStep = 9;
  const off = s.scroll % gridStep;
  ctx.beginPath();
  for (let d = gridStep - off; d < D_MAX; d += gridStep) {
    const y = yAt(scale(d));
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  for (let k = -14; k <= 14; k++) {
    ctx.moveTo(cxAt(0) + k * 2, horizon);
    ctx.lineTo(w / 2 + k * w * 0.16, h);
  }
  ctx.stroke();
  const fade = ctx.createLinearGradient(0, horizon, 0, horizon + ground * 0.5);
  fade.addColorStop(0, rgba(track.sky2, 0.85));
  fade.addColorStop(1, rgba(track.sky2, 0));
  ctx.fillStyle = fade;
  ctx.fillRect(0, horizon, w, ground * 0.5);

  // ---- the road
  const steps = 26;
  ctx.fillStyle = track.road;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const p = scale((i / steps) ** 2.4 * D_MAX);
    const x = cxAt(p) - roadHalf * p;
    if (i === 0) ctx.moveTo(x, yAt(p));
    else ctx.lineTo(x, yAt(p));
  }
  for (let i = steps; i >= 0; i--) {
    const p = scale((i / steps) ** 2.4 * D_MAX);
    ctx.lineTo(cxAt(p) + roadHalf * p, yAt(p));
  }
  ctx.closePath();
  ctx.fill();

  // rails: a wide soft line under a thin bright one
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 0 ? rgba(track.rail, 0.22 * s.fx) : track.rail;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const p = scale((i / steps) ** 2.4 * D_MAX);
        const x = cxAt(p) + side * roadHalf * p;
        if (i === 0) ctx.moveTo(x, yAt(p));
        else ctx.lineTo(x, yAt(p));
      }
      ctx.lineWidth = pass === 0 ? 14 : 2.5;
      if (pass === 1 || s.fx > 0) ctx.stroke();
    }
  }

  // lane dashes
  const dash = 13;
  const dashLen = 5;
  const dashOff = s.scroll % dash;
  ctx.fillStyle = rgba(track.sun, 0.85);
  for (let d = dash - dashOff - dashLen; d < D_MAX * 0.7; d += dash) {
    const p1 = scale(Math.max(0, d));
    const p2 = scale(d + dashLen);
    for (const lane of [-1 / 3, 1 / 3]) {
      const x1 = cxAt(p1) + lane * roadHalf * p1;
      const x2 = cxAt(p2) + lane * roadHalf * p2;
      const t1 = Math.max(0.6, roadHalf * p1 * 0.016);
      const t2 = Math.max(0.4, roadHalf * p2 * 0.016);
      ctx.beginPath();
      ctx.moveTo(x1 - t1, yAt(p1));
      ctx.lineTo(x1 + t1, yAt(p1));
      ctx.lineTo(x2 + t2, yAt(p2));
      ctx.lineTo(x2 - t2, yAt(p2));
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---- the finish line
  if (s.finish != null && s.finish < D_MAX && s.finish > -4) {
    const p1 = scale(Math.max(0, s.finish));
    const p2 = scale(Math.max(0, s.finish) + 3);
    const cells = 12;
    for (let c = 0; c < cells; c++) {
      ctx.fillStyle = c % 2 === 0 ? "#f8fafc" : "#0b1020";
      const a1 = cxAt(p1) + roadHalf * p1 * (-1 + (2 * c) / cells);
      const b1 = cxAt(p1) + roadHalf * p1 * (-1 + (2 * (c + 1)) / cells);
      const a2 = cxAt(p2) + roadHalf * p2 * (-1 + (2 * c) / cells);
      const b2 = cxAt(p2) + roadHalf * p2 * (-1 + (2 * (c + 1)) / cells);
      ctx.beginPath();
      ctx.moveTo(a1, yAt(p1));
      ctx.lineTo(b1, yAt(p1));
      ctx.lineTo(b2, yAt(p2));
      ctx.lineTo(a2, yAt(p2));
      ctx.closePath();
      ctx.fill();
    }
    // the gantry over it
    const gx1 = cxAt(p1) - roadHalf * p1 * 1.08;
    const gx2 = cxAt(p1) + roadHalf * p1 * 1.08;
    const gh = ground * p1 * 0.95;
    ctx.fillStyle = track.rail;
    ctx.fillRect(gx1 - 2 * p1 * 4, yAt(p1) - gh, Math.max(2, 8 * p1), gh);
    ctx.fillRect(gx2 - 2 * p1 * 4, yAt(p1) - gh, Math.max(2, 8 * p1), gh);
    ctx.fillStyle = "#0b1020";
    ctx.fillRect(gx1, yAt(p1) - gh, gx2 - gx1, Math.max(3, gh * 0.2));
    ctx.fillStyle = "#f8fafc";
    ctx.font = `700 ${Math.max(6, gh * 0.14)}px Oxanium, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("FINISH", (gx1 + gx2) / 2, yAt(p1) - gh * 0.9);
  }

  // ---- roadside scenery, far to near
  const gap = 24;
  const first = gap - (s.scroll % gap);
  const index0 = Math.floor(s.scroll / gap);
  for (let k = Math.floor((D_MAX * 0.8 - first) / gap); k >= 0; k--) {
    const d = first + k * gap;
    const p = scale(d);
    const seed = index0 + k + 1;
    for (const side of [-1, 1]) {
      const far = NOISE[(seed * 3 + (side > 0 ? 1 : 0)) & 255] > 0.5 ? 1.34 : 1.9;
      ctx.globalAlpha = Math.min(1, (1 - d / (D_MAX * 0.8)) * 3);
      scenery(ctx, track.scenery, cxAt(p) + side * roadHalf * p * far, yAt(p), p, w * 0.045, track, seed * 2 + (side > 0 ? 1 : 0), side);
    }
  }
  ctx.globalAlpha = 1;

  // ---- the other cars, far to near
  const cars = s.cars.filter((c) => c.ahead > 0.4 && c.ahead < D_MAX * 0.75).sort((a, b) => b.ahead - a.ahead);
  for (const c of cars) {
    const p = scale(c.ahead);
    const x = cxAt(p) + c.lane * roadHalf * p * 0.62;
    const size = w * 0.2 * p;
    drawCar(ctx, x, yAt(p), size, c.look, { fx: s.fx, ghost: c.ghost });
    if (size > 16) {
      ctx.font = `600 ${Math.max(9, Math.min(13, size * 0.16))}px Oxanium, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = c.ghost ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.9)";
      ctx.fillText(c.name, x, yAt(p) - size * 0.52 * c.look.height - 3);
    }
  }

  // ---- speed lines while the nitro burns
  if (s.nitro > 0 && s.fx > 0) {
    ctx.strokeStyle = rgba(s.trail.b, 0.5 * s.nitro * s.fx);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = NOISE[i + 30] * Math.PI * 2;
      const phase = (s.time * (1.6 + NOISE[i + 90]) + NOISE[i]) % 1;
      const r1 = (0.25 + phase * 0.6) * Math.max(w, h) * 0.7;
      const r2 = r1 + (30 + 90 * phase) * s.nitro;
      const ox = cxAt(0.2);
      const oy = horizon + ground * 0.12;
      ctx.moveTo(ox + Math.cos(a) * r1, oy + Math.sin(a) * r1);
      ctx.lineTo(ox + Math.cos(a) * r2, oy + Math.sin(a) * r2);
    }
    ctx.stroke();
  }

  // ---- the player's car
  const bob = s.speed > 1 ? Math.sin(s.time * 31) * Math.min(1.6, s.speed * 0.03) * s.fx : 0;
  const steer = -sway * w * 0.1;
  drawCar(ctx, w / 2 + steer, h - Math.max(10, h * 0.045) + bob, Math.min(w * 0.23, h * 0.5), s.player, { nitro: s.nitro, trail: s.trail, time: s.time, fx: s.fx });

  if (s.nitro > 0 && s.fx > 0) {
    const v = ctx.createRadialGradient(w / 2, h * 0.62, h * 0.25, w / 2, h * 0.62, Math.max(w, h) * 0.75);
    v.addColorStop(0, rgba(s.trail.a, 0));
    v.addColorStop(1, rgba(s.trail.a, 0.22 * s.nitro * s.fx));
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }
}
