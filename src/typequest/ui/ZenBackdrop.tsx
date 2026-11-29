import { useEffect, useRef } from "react";
import { useGame } from "../store";

/**
 * Quiet scenery behind Zen mode: a slow gradient and one gentle effect
 * (drifting motes, rain, fireflies, a swell, snow, turning stars, an aurora).
 * It is drawn at a low frame rate on purpose: it must calm, not perform.
 */

interface Dot {
  x: number;
  y: number;
  r: number;
  v: number;
  p: number;
}

export function ZenBackdrop({ fx, a, b, active = true }: { fx: string; a: string; b: string; active?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const animations = useGame((s) => s.state.settings.animations);
  const intensity = useGame((s) => s.state.settings.intensity);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let w = 0;
    let h = 0;
    const fit = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    const count = Math.round((fx === "rain" ? 90 : fx === "stars" ? 140 : fx === "snow" ? 70 : 40) * (0.4 + intensity * 0.6));
    const dots: Dot[] = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.8, v: 0.4 + Math.random() * 0.9, p: Math.random() * Math.PI * 2 }));

    const draw = (t: number) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, a);
      g.addColorStop(1, b);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const s = t / 1000;

      if (fx === "aurora") {
        for (let band = 0; band < 3; band++) {
          const grad = ctx.createLinearGradient(0, h * 0.1, 0, h * 0.7);
          grad.addColorStop(0, "rgba(52,211,153,0)");
          grad.addColorStop(0.5, band === 1 ? "rgba(129,140,248,0.16)" : "rgba(52,211,153,0.18)");
          grad.addColorStop(1, "rgba(52,211,153,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 24) {
            const y = h * (0.22 + band * 0.1) + Math.sin(x / 190 + s * 0.12 + band * 2) * 46 + Math.sin(x / 70 + s * 0.2) * 14;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (fx === "waves") {
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = `rgba(186,230,253,${0.035 + i * 0.012})`;
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 20) ctx.lineTo(x, h * (0.56 + i * 0.09) + Math.sin(x / (150 + i * 30) + s * (0.22 + i * 0.05) + i) * (16 - i * 2));
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();
        }
      }

      for (const d of dots) {
        if (fx === "rain") {
          d.y += d.v * 0.022;
          if (d.y > 1.05) {
            d.y = -0.05;
            d.x = Math.random();
          }
          ctx.strokeStyle = "rgba(203,213,225,0.22)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(d.x * w, d.y * h);
          ctx.lineTo(d.x * w - 2, d.y * h + 12 * d.v);
          ctx.stroke();
        } else if (fx === "snow") {
          d.y += d.v * 0.0022;
          d.x += Math.sin(s * 0.5 + d.p) * 0.0006;
          if (d.y > 1.03) {
            d.y = -0.03;
            d.x = Math.random();
          }
          ctx.fillStyle = "rgba(241,245,249,0.6)";
          ctx.beginPath();
          ctx.arc(d.x * w, d.y * h, d.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (fx === "stars") {
          // the sky turns slowly about a point above the window
          const ang = s * 0.004 * d.v + d.p;
          const rad = (0.15 + d.y * 0.95) * Math.max(w, h);
          const x = w * 0.5 + Math.cos(ang) * rad;
          const y = -h * 0.2 + Math.sin(ang) * rad;
          ctx.fillStyle = `rgba(226,232,240,${0.35 + 0.4 * Math.abs(Math.sin(s * 0.6 * d.v + d.p))})`;
          ctx.fillRect(x, y, d.r * 0.9, d.r * 0.9);
        } else if (fx === "fireflies") {
          d.x += Math.cos(s * 0.2 * d.v + d.p) * 0.0006;
          d.y += Math.sin(s * 0.17 * d.v + d.p * 2) * 0.0006;
          const glow = 0.25 + 0.75 * Math.max(0, Math.sin(s * 0.8 * d.v + d.p));
          const x = ((d.x % 1) + 1) % 1;
          const y = ((d.y % 1) + 1) % 1;
          const rg = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, 9 * d.r);
          rg.addColorStop(0, `rgba(253,224,71,${0.5 * glow})`);
          rg.addColorStop(1, "rgba(253,224,71,0)");
          ctx.fillStyle = rg;
          ctx.fillRect(x * w - 20, y * h - 20, 40, 40);
        } else if (fx === "motes" || fx === "waves" || fx === "aurora") {
          d.y -= d.v * 0.0005;
          d.x += Math.sin(s * 0.15 + d.p) * 0.0003;
          if (d.y < -0.03) {
            d.y = 1.03;
            d.x = Math.random();
          }
          ctx.fillStyle = `rgba(255,255,255,${0.08 + 0.1 * Math.abs(Math.sin(s * 0.4 + d.p))})`;
          ctx.beginPath();
          ctx.arc(d.x * w, d.y * h, d.r * 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // a soft vignette keeps the text readable
      const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
      v.addColorStop(0, "rgba(0,0,0,0.28)");
      v.addColorStop(1, "rgba(0,0,0,0.62)");
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);
    };

    draw(performance.now());
    if (animations === "off" || !active) return () => ro.disconnect();
    let raf = 0;
    let last = 0;
    const step = animations === "reduced" ? 120 : 50;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < step || document.hidden) return;
      last = t;
      draw(t);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [fx, a, b, active, animations, intensity]);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full" aria-hidden />;
}
