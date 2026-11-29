import { useCallback, useRef, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode, type RefObject } from "react";
import clsx from "clsx";
import { Coins as CoinsIcon, Star } from "lucide-react";
import { sfx } from "../audio/sfx";
import { rankDef } from "../core/ranks";
import { itemById } from "../core/rewards";
import type { Avatar } from "../types";
import { Icon } from "./icons";

export const cx = clsx;

/** A short shake of an element (a wrong key, a hit taken) without drawing it again. */
export function useShake<T extends HTMLElement>(): [RefObject<T | null>, () => void] {
  const ref = useRef<T>(null);
  const shake = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove("tq-shake");
    void el.offsetWidth;
    el.classList.add("tq-shake");
  }, []);
  return [ref, shake];
}

export function Panel({ className, lit, flat, children, ...rest }: HTMLAttributes<HTMLDivElement> & { lit?: boolean; flat?: boolean }) {
  return (
    <div className={cx("tq-panel", lit && "lit", flat && "flat", className)} {...rest}>
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "primary" | "ghost" | "danger"; size?: "sm" | "md" | "lg"; icon?: ReactNode; quiet?: boolean };

export function Btn({ variant = "default", size = "md", icon, className, children, onClick, quiet, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      className={cx("tq-btn", variant !== "default" && variant, size !== "md" && size, className)}
      onClick={(e) => {
        if (!quiet) sfx.click();
        onClick?.(e);
      }}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function Chip({ tone, icon, children, className, title }: { tone?: string; icon?: ReactNode; children: ReactNode; className?: string; title?: string }) {
  return (
    <span className={cx("tq-chip", className)} style={tone ? ({ "--tone": tone } as CSSProperties) : undefined} title={title}>
      {icon}
      {children}
    </span>
  );
}

export function Bar({ value, tone, tone2, className, height }: { value: number; tone?: string; tone2?: string; className?: string; height?: number }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className={cx("tq-bar", className)} style={{ ...(height ? { height } : {}), ...(tone ? { "--tone": tone, "--tone2": tone2 ?? tone } : {}) } as CSSProperties} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export function Ring({ value, size = 72, stroke = 7, color, children, id }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode; id: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--tq-a)" />
            <stop offset="100%" stopColor="var(--tq-b)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tq-line)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color ?? `url(#${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(.2,.8,.2,1)" }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function Stars({ n, of = 3, size = 16, className }: { n: number; of?: number; size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-0.5", className)} aria-label={`${n} of ${of} stars`}>
      {Array.from({ length: of }, (_, i) => (
        <Star key={i} size={size} className={cx("tq-star", i < n && "on")} fill="currentColor" strokeWidth={0} />
      ))}
    </span>
  );
}

export function CoinCount({ n, size = 14, className }: { n: number; size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 tq-num font-semibold", className)} style={{ color: "var(--tq-gold)" }}>
      <CoinsIcon size={size} aria-hidden />
      {Math.round(n).toLocaleString("en")}
    </span>
  );
}

export function SectionTitle({ icon, title, right, sub }: { icon?: string; title: ReactNode; right?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && <span style={{ color: "var(--tq-a)" }}><Icon name={icon} size={16} /></span>}
        <div className="min-w-0">
          <h3 className="tq-label !text-[11px] truncate" style={{ color: "var(--tq-ink2)" }}>{title}</h3>
          {sub && <p className="text-xs tq-dim truncate">{sub}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

export function Figure({ label, value, unit, tone, sub, big }: { label: string; value: ReactNode; unit?: string; tone?: string; sub?: ReactNode; big?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="tq-label">{label}</div>
      <div className={cx("tq-num font-semibold leading-none mt-1.5", big ? "text-[40px]" : "text-[26px]")} style={{ color: tone }}>
        {value}
        {unit && <span className="text-[0.42em] font-medium tq-dim ml-1">{unit}</span>}
      </div>
      {sub && <div className="text-[11px] tq-dim mt-1 truncate">{sub}</div>}
    </div>
  );
}

const FRAME_PATH: Record<string, string> = {
  circle: "M50 4a46 46 0 1 0 0 92 46 46 0 0 0 0-92z",
  hex: "M50 3 91 26.500v47L50 97 9 73.500v-47z",
  shield: "M50 4 90 16v34c0 24-17 39-40 46C27 89 10 74 10 50V16z",
  diamond: "M50 3 96 50 50 97 4 50z",
  circuit: "M26 5h48l21 21v48L74 95H26L5 74V26z",
};

/** The player's emblem: an icon on a coloured shape. */
export function AvatarBadge({ avatar, size = 56, className }: { avatar: Avatar; size?: number; className?: string }) {
  const icon = String(itemById(avatar.icon)?.data.icon ?? "UserRound");
  const color = itemById(avatar.color)?.data ?? { a: "#22d3ee", b: "#8b5cf6" };
  const shape = String(itemById(avatar.frame)?.data.shape ?? "circle");
  const id = `av-${avatar.color.replace(/\W/g, "")}-${shape}`;
  const base = shape === "laurel" || shape === "crown" ? "circle" : shape;
  return (
    <span className={cx("relative inline-flex items-center justify-center shrink-0", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={String(color.a)} />
            <stop offset="100%" stopColor={String(color.b)} />
          </linearGradient>
        </defs>
        {shape === "laurel" && (
          <g fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round">
            {[...Array(7)].map((_, i) => {
              const a = (Math.PI * (0.62 + i * 0.13));
              const x = 50 + Math.cos(a) * 47;
              const y = 50 + Math.sin(a) * 47;
              return <g key={i}><path d={`M${x} ${y}l-7-5`} /><path d={`M${100 - x} ${y}l7-5`} /></g>;
            })}
          </g>
        )}
        <path d={FRAME_PATH[base]} fill={`url(#${id})`} transform={shape === "laurel" ? "translate(9 9) scale(0.82)" : undefined} />
        <path d={FRAME_PATH[base]} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2" transform={shape === "laurel" ? "translate(9 9) scale(0.82)" : undefined} />
        {shape === "circuit" && <path d="M5 40h10M85 60h10M40 5v10M60 85v10" stroke="rgba(255,255,255,0.7)" strokeWidth="3" strokeLinecap="round" />}
        {shape === "crown" && <path d="M30 12 38 2l12 9 12-9 8 10-4 12H34z" fill="#fbbf24" stroke="#92400e" strokeWidth="1.5" />}
      </svg>
      <span className="relative text-white drop-shadow" style={{ marginTop: shape === "shield" ? -size * 0.05 : 0 }}>
        <Icon name={icon} size={Math.round(size * 0.46)} strokeWidth={2.2} />
      </span>
    </span>
  );
}

/** A rank as a numbered chevron badge. */
export function RankBadge({ rank, size = 44, showName, className }: { rank: number; size?: number; showName?: boolean; className?: string }) {
  const def = rankDef(rank);
  return (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }} title={def.name}>
        <svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0" aria-hidden>
          <path d="M50 4 92 22v34c0 20-18 33-42 40C26 89 8 76 8 56V22z" fill={`color-mix(in oklab, ${def.color} 22%, #0b1020)`} stroke={def.color} strokeWidth="4" />
          {[...Array(Math.min(3, Math.ceil(def.n / 4)))].map((_, i) => (
            <path key={i} d={`M30 ${74 - i * 9}l20 9 20-9`} fill="none" stroke={def.color} strokeWidth="4" strokeLinecap="round" opacity={0.75} />
          ))}
        </svg>
        <span className="relative tq-num font-bold" style={{ color: def.color, fontSize: size * 0.36, marginTop: -size * 0.16 }}>{def.n}</span>
      </span>
      {showName && (
        <span className="min-w-0">
          <span className="block tq-display font-semibold truncate" style={{ color: def.color }}>{def.name}</span>
          <span className="block text-[11px] tq-dim truncate">{def.blurb}</span>
        </span>
      )}
    </span>
  );
}

export function Empty({ icon, title, text, action }: { icon: string; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-3 py-10 px-6">
      <div className="h-14 w-14 rounded-2xl flex items-center justify-center" style={{ color: "var(--tq-a)", background: "color-mix(in oklab, var(--tq-a) 12%, transparent)" }}><Icon name={icon} size={24} /></div>
      <div>
        <p className="tq-display font-semibold">{title}</p>
        {text && <p className="text-sm tq-dim mt-1 max-w-sm">{text}</p>}
      </div>
      {action}
    </div>
  );
}

/** A row of choices, one of which is on. */
export function Choice<T extends string | number>({ value, options, onChange, size = "md", className }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; size?: "sm" | "md"; className?: string }) {
  return (
    <div className={cx("inline-flex flex-wrap gap-1 p-1 rounded-xl", className)} style={{ background: "color-mix(in oklab, black 24%, transparent)", border: "1px solid var(--tq-line)" }} role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          onClick={() => {
            sfx.click();
            onChange(o.value);
          }}
          className={cx("rounded-lg tq-display font-semibold transition-colors", size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]")}
          style={o.value === value ? { color: "#04121a", background: "linear-gradient(92deg, var(--tq-a), var(--tq-c))" } : { color: "var(--tq-dim)" }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, text, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; text?: ReactNode; disabled?: boolean }) {
  return (
    <label className={cx("flex items-center justify-between gap-4 py-2", disabled ? "opacity-50" : "cursor-pointer")}>
      <span className="min-w-0">
        <span className="block text-sm">{label}</span>
        {text && <span className="block text-xs tq-dim mt-0.5">{text}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => {
          sfx.click();
          onChange(!checked);
        }}
        className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
        style={{ background: checked ? "linear-gradient(92deg, var(--tq-a), var(--tq-b))" : "var(--tq-line2)" }}
      >
        <span className={cx("absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </button>
    </label>
  );
}
