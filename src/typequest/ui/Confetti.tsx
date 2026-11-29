import { useEffect, useRef } from "react";
import { useGame } from "../store";

/**
 * A burst of confetti for the moments that deserve one: stars, a record, a
 * new level. One short animation, then the canvas is idle again.
 */

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  life: number;
}

const COLORS = ["#22d3ee", "#a78bfa", "#fbbf24", "#f472b6", "#34d399", "#f8fafc"];

export function Confetti({ fire, power = 1 }: { fire: number; power?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const animations = useGame((s) => s.state.settings.animations);
  const intensity = useGame((s) => s.state.settings.intensity);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !fire || animations === "off" || intensity <= 0.05) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(110 * power * intensity * (animations === "reduced" ? 0.4 : 1));
    const pieces: Piece[] = Array.from({ length: count }, (_, i) => {
      const left = i % 2 === 0;
      const angle = (left ? -Math.PI / 3 : (-2 * Math.PI) / 3) + (Math.random() - 0.5) * 0.9;
      const speed = 7 + Math.random() * 9;
      return { x: left ? w * 0.12 : w * 0.88, y: h * 0.72, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, color: COLORS[i % COLORS.length], life: 1 };
    });
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      const dt = Math.min(40, t - last) / 16.67;
      last = t;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of pieces) {
        if (p.life <= 0) continue;
        p.vy += 0.24 * dt;
        p.vx *= 0.992;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.life -= 0.0075 * dt;
        if (p.y > h + 20) p.life = 0;
        if (p.life <= 0) continue;
        alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, p.life * 2.2);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 1.7)));
        ctx.restore();
      }
      if (alive) raf = requestAnimationFrame(loop);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [fire, power, animations, intensity]);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 70 }} aria-hidden />;
}
