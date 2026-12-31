import { AnimatePresence, motion } from "framer-motion";
import { hoursMinutes } from "@/lib/countdown";
import { cx } from "./ui";

/** One digit on its own little drum: the old one rolls away as the new one rolls in. */
function Drum({ digit, small }: { digit: string; small?: boolean }) {
  return (
    <span className={cx("tl-drum", small && "tl-small")}>
      <AnimatePresence initial={false}>
        <motion.span
          key={digit}
          className="tl-digit"
          initial={{ y: "-70%", rotateX: 75, opacity: 0 }}
          animate={{ y: "0%", rotateX: 0, opacity: 1 }}
          exit={{ y: "70%", rotateX: -75, opacity: 0 }}
          transition={{ duration: 0.38, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {digit}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * How much of the current task's planned time is left (1.1.75). The digits roll down and the colour drains
 * out of the card with them. It follows the work clock, so it stands still during a break or while away.
 */
export function TimeLeft({ title, remainingMs, targetMs, running, doneAt }: { /** The task it is about. */ title: string; remainingMs: number; targetMs: number; running: boolean; doneAt: string }) {
  const left = targetMs > 0 ? Math.min(1, Math.max(0, remainingMs / targetMs)) : 0;
  const total = Math.ceil(remainingMs / 1000);
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(total / 3600);
  const up = total <= 0;
  const color = left <= 0.1 ? "var(--danger)" : left <= 0.25 ? "var(--warning)" : "var(--accent)";
  return (
    <div
      role="timer"
      title={title}
      aria-label={up ? `${title}: the planned time is used up` : `${title}: ${hoursMinutes(remainingMs)} left, ${Math.round((1 - left) * 100)}% done${running ? "" : ", paused"}`}
      className={cx("tl-card", !running && "tl-still")}
      style={{ ["--c" as string]: color }}
    >
      <span className="tl-fill" style={{ width: `${left * 100}%` }} aria-hidden />
      <div className="relative flex items-center gap-3" aria-hidden>
        {up ? (
          <span className="font-display text-lg font-semibold py-1">Time is up</span>
        ) : (
          <span className="flex items-center gap-1">
            {h > 0 && <>{[...String(h)].map((d, i, a) => <Drum key={`h${a.length - i}`} digit={d} />)}<span className="tl-unit">h</span></>}
            {[...two(Math.floor(total / 60) % 60)].map((d, i) => <Drum key={`m${i}`} digit={d} />)}
            <span className="tl-unit">m</span>
            {[...two(total % 60)].map((d, i) => <Drum key={`s${i}`} digit={d} small />)}
          </span>
        )}
        <span className="ml-auto text-right leading-tight min-w-0">
          <span className="block text-sm font-semibold tabular whitespace-nowrap">{Math.round((1 - left) * 100)}% done</span>
          <span className="block text-[10px] text-fg-2">{up ? "Finish it or extend" : running ? `Done by ${doneAt}` : "Paused"}</span>
        </span>
      </div>
    </div>
  );
}
