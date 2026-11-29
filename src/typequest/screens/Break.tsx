import { useMemo } from "react";
import { Play } from "lucide-react";
import { BREAKS, breakFor, planBreak, type BreakKind } from "../core/plans";
import { seeded } from "../core/rng";
import { specLabel } from "../spec";
import { game, useGame } from "../store";
import { Icon } from "../ui/icons";
import { Btn, Chip, Panel, SectionTitle, cx } from "../ui/kit";

/**
 * Practice sized to the time there is. NEXUS opens this screen when it
 * offers a session for a break; nothing starts until Start is pressed.
 */

export function Break({ kind, minutes }: { kind?: BreakKind; minutes?: number }) {
  const state = useGame((s) => s.state);
  const sessions = useGame((s) => s.sessions);
  const day = useGame((s) => s.moment)().day;
  const suggested = kind ?? (minutes != null && minutes > 0 ? breakFor(minutes) : null);
  const plans = useMemo(
    () => BREAKS.map((def) => ({ def, plan: def.kind === "free" ? null : planBreak(def.kind, state, sessions, seeded(`${day}:${def.kind}:${sessions.length}`)) })),
    // planned once per visit: the plan must not change under the pointer
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [day, sessions.length],
  );
  return (
    <div className="tq-page tq-enter">
      <SectionTitle icon="Timer" title="How long have you got?" sub={minutes ? `You have about ${Math.round(minutes)} minute${Math.round(minutes) === 1 ? "" : "s"}. The session that fits is marked.` : "Pick the session that fits the time you have"} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {plans.map(({ def, plan }) => (
          <Panel key={def.kind} className={cx("p-5 flex flex-col", def.kind === suggested && "lit")}>
            <div className="flex items-center gap-3">
              <span className="h-11 w-11 rounded-xl inline-flex items-center justify-center" style={{ color: "var(--tq-a)", background: "color-mix(in oklab, var(--tq-a) 14%, transparent)" }}>
                <Icon name={def.icon} size={21} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="tq-display text-[17px] font-semibold">{def.name}</h2>
                <p className="text-xs tq-dim">{def.length}</p>
              </div>
              {def.kind === suggested && <Chip tone="var(--tq-gold)">Fits now</Chip>}
            </div>
            <p className="text-[13px] mt-3" style={{ color: "var(--tq-ink2)" }}>{plan?.summary ?? def.text}</p>
            {plan && plan.rounds.length > 1 && (
              <ol className="mt-3 space-y-1">
                {plan.rounds.map((r, i) => (
                  <li key={i} className="flex items-center gap-2 text-[12px] tq-dim">
                    <span className="tq-num font-semibold h-5 w-5 rounded-md inline-flex items-center justify-center" style={{ background: "var(--tq-raise)", color: "var(--tq-ink2)" }}>{i + 1}</span>
                    <span className="truncate">{specLabel(r)}</span>
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-auto pt-4">
              <Btn variant={def.kind === suggested ? "primary" : "default"} icon={<Play size={15} fill="currentColor" />} className="w-full" onClick={() => (plan && plan.rounds.length ? game().play(plan.rounds[0], { queue: plan.rounds.slice(1), plan }) : game().go({ name: "modes" }))}>
                {plan ? "Start" : "Choose a mode"}
              </Btn>
            </div>
          </Panel>
        ))}
      </div>
      <p className="text-xs tq-dim mt-4">Every session can be paused or left at any moment with Esc. Nothing is lost by stopping early.</p>
    </div>
  );
}
