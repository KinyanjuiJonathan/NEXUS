import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, FlaskConical, Loader2, Play, PlayCircle, Square, XCircle } from "lucide-react";
import { useNexus, nexus } from "@/store";
import { useTheme } from "@/lib/useTheme";
import { native } from "@/lib/platform";
import { buildPlan, type TyperOptions } from "@/lib/typer/engine";
import { LAB_SAMPLES } from "@/lib/typer/labSamples";
import { Toasts } from "@/components/Toasts";
import { cx } from "@/components/ui";
import { EDITORS, createCodeMirror, createMonaco, createPlain, type EditorId } from "./editors";
import { cellKey, editors, labOptions, runLab, stopLab, tally, useLab, type Cell } from "./labStore";

const BADGE: Record<Cell["status"], { text: string; cls: string }> = {
  idle: { text: "Not run", cls: "text-muted bg-hover" },
  running: { text: "Typing…", cls: "text-accent bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]" },
  pass: { text: "Passed", cls: "text-success bg-[color-mix(in_oklab,var(--success)_16%,transparent)]" },
  near: { text: "Passed*", cls: "text-success bg-[color-mix(in_oklab,var(--success)_12%,transparent)]" },
  fail: { text: "Failed", cls: "text-danger bg-[color-mix(in_oklab,var(--danger)_14%,transparent)]" },
  error: { text: "Didn't run", cls: "text-warning bg-[color-mix(in_oklab,var(--warning)_14%,transparent)]" },
};

function Badge({ cell }: { cell?: Cell }) {
  const status = cell?.status ?? "idle";
  const b = BADGE[status];
  const Icon = status === "pass" || status === "near" ? CheckCircle2 : status === "fail" ? XCircle : status === "error" ? CircleAlert : status === "running" ? Loader2 : null;
  return (
    <span className={cx("inline-flex items-center gap-1 h-5 px-2 rounded-full text-[10.5px] font-semibold whitespace-nowrap", b.cls)}>
      {Icon && <Icon size={11} className={status === "running" ? "animate-spin" : ""} />}
      {b.text}
    </span>
  );
}

const making: Partial<Record<EditorId, Promise<import("./editors").LabEditor>>> = {};

function Pane({ id }: { id: EditorId }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const sample = useLab((s) => LAB_SAMPLES.find((x) => x.id === s.sampleId) ?? LAB_SAMPLES[0]);
  const cell = useLab((s) => s.cells[cellKey(s.sampleId, id)]);
  const meta = EDITORS.find((e) => e.id === id)!;
  useEffect(() => {
    // Each editor is made once for the life of the Lab window, even when React mounts this twice
    // in development: a second Monaco made and thrown away takes its key bindings (Home, End) with it.
    let live = true;
    const el = host.current!;
    making[id] ??= id === "monaco" ? createMonaco(el, sample.language) : id === "codemirror" ? createCodeMirror(el, sample.language) : Promise.resolve(createPlain(el));
    void making[id].then((ed) => {
      editors[id] = ed;
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>)[`__lab_${id}`] = ed.raw;
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
    // the editor is made once; the language follows the sample below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    if (ready && !useLab.getState().running) editors[id]?.setLanguage(sample.language);
  }, [ready, sample.language, id]);
  return (
    <section className={cx("flex-1 min-w-0 flex flex-col rounded-xl border bg-surface overflow-hidden", cell?.status === "running" ? "border-accent shadow-[0_0_0_1px_var(--accent)]" : "border-line")}>
      <header className="flex items-center gap-2 px-3 h-10 border-b border-line shrink-0">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold truncate">{meta.name}</p>
          <p className="text-[10px] text-muted truncate">{meta.like}</p>
        </div>
        <span className="ml-auto"><Badge cell={cell} /></span>
      </header>
      <div ref={host} className="lab-host flex-1 min-h-0 relative">
        {!ready && <p className="absolute inset-0 flex items-center justify-center text-xs text-muted">Loading the editor…</p>}
      </div>
    </section>
  );
}

function Chip<T extends string>({ value, current, onPick, children, title, disabled }: { value: T; current: T; onPick: (v: T) => void; children: React.ReactNode; title?: string; disabled?: boolean }) {
  return (
    <button type="button" className="ot-chip" aria-pressed={value === current} title={title} disabled={disabled} onClick={() => onPick(value)}>
      {children}
    </button>
  );
}

function Details() {
  const { selected, cells } = useLab();
  const cell = selected ? cells[selected] : undefined;
  if (!selected || !cell || cell.status === "idle") {
    return <p className="text-xs text-muted">Run a test, then pick a result in the table to see exactly what came out.</p>;
  }
  const [sampleId, editorId] = selected.split(":");
  const sample = LAB_SAMPLES.find((s) => s.id === sampleId);
  const editor = EDITORS.find((e) => e.id === editorId);
  const differing = cell.result?.lines.filter((l) => l.kind !== "same") ?? [];
  return (
    <div className="flex flex-col gap-2 min-h-0">
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <b>{sample?.name}</b>
        <span className="text-muted">in the {editor?.name}</span>
        <Badge cell={cell} />
        {cell.code != null && <span className="text-[11px] text-muted">code editor mode {cell.code ? "on" : "off"}</span>}
        {cell.seconds != null && <span className="text-[11px] text-muted tabular">{cell.seconds}s</span>}
      </div>
      {cell.message && <p className="text-xs text-warning">{cell.message}</p>}
      {cell.result && (
        <p className={cx("text-xs", cell.result.pass ? "text-success" : cell.result.passIgnoringLineEnds ? "text-success" : "text-danger")}>
          {cell.result.summary}
          {cell.status === "near" ? ". The editor trimmed or kept spaces at line ends, which doesn't change the code." : "."}
        </p>
      )}
      {differing.length > 0 && (
        <div className="rounded-lg border border-line overflow-auto max-h-[200px] scroll-y">
          <table className="w-full text-[11.5px] font-mono">
            <thead className="sticky top-0 bg-surface text-[10px] uppercase tracking-wider text-muted">
              <tr>
                <th className="text-left px-2 py-1 w-10">Line</th>
                <th className="text-left px-2 py-1">Expected</th>
                <th className="text-left px-2 py-1">Typed</th>
                <th className="text-left px-2 py-1 font-sans normal-case tracking-normal">What's different</th>
              </tr>
            </thead>
            <tbody>
              {differing.map((l, i) => (
                <tr key={i} className="border-t border-line align-top">
                  <td className="px-2 py-1 text-muted tabular">{l.line ?? "+"}</td>
                  <td className="px-2 py-1 whitespace-pre text-fg-2">{l.expected ?? ""}</td>
                  <td className="px-2 py-1 whitespace-pre text-danger">{l.got ?? ""}</td>
                  <td className="px-2 py-1 font-sans text-fg-2">{l.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * The Typing Lab: the Auto Typer types ready-made texts into real code editors and a plain box
 * on this PC, and each result is compared with what it was given. A way to check an update,
 * a setting or a new kind of text before relying on it on a real site.
 */
export default function LabApp() {
  const { theme, reducedMotion, typer } = useNexus((s) => ({ theme: s.settings.theme, reducedMotion: s.settings.reducedMotion, typer: s.settings.typer }));
  useTheme(theme, reducedMotion);
  const { sampleId, code, speed, cells, selected, running, now, set } = useLab();
  const codeNow: TyperOptions["code"] = code ?? typer.code;
  const sample = LAB_SAMPLES.find((s) => s.id === sampleId) ?? LAB_SAMPLES[0];
  const codeOn = buildPlan(sample.text, { ...labOptions(), code: codeNow }).codeSafe;
  const { done, passed } = tally(cells);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && useLab.getState().running && stopLab();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="h-screen flex flex-col bg-bg text-fg">
      <header className="flex flex-wrap items-center gap-3 px-5 py-3 border-b border-line">
        <span className="h-9 w-9 rounded-xl flex items-center justify-center bg-gradient-to-br from-cyan-500 to-violet-500 text-white"><FlaskConical size={18} /></span>
        <div className="min-w-0">
          <h1 className="text-[17px] font-semibold leading-tight">Typing Lab</h1>
          <p className="text-[11.5px] text-muted">The Auto Typer types into real editors on this PC, and each result is checked against the original, character by character.</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {done > 0 && (
            <span className={cx("text-[12px] font-semibold tabular px-2.5 h-7 inline-flex items-center rounded-full", passed === done ? "text-success bg-[color-mix(in_oklab,var(--success)_14%,transparent)]" : "text-danger bg-[color-mix(in_oklab,var(--danger)_12%,transparent)]")}>
              {passed} of {done} passed
            </span>
          )}
          {running ? (
            <button type="button" onClick={stopLab} className="h-9 px-4 rounded-xl bg-danger/90 text-white text-sm font-medium inline-flex items-center gap-2"><Square size={13} fill="currentColor" /> Stop</button>
          ) : (
            <>
              <button type="button" onClick={() => void runLab(false)} className="h-9 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50" disabled={!native} title={native ? "Type this sample into each editor" : "Runs in the desktop app"}><Play size={14} fill="currentColor" /> Run test</button>
              <button type="button" onClick={() => void runLab(true)} className="h-9 px-4 rounded-xl border border-line text-sm font-medium inline-flex items-center gap-2 hover:bg-hover disabled:opacity-50" disabled={!native} title={native ? "Every sample in every editor" : "Runs in the desktop app"}><PlayCircle size={15} /> Run all</button>
            </>
          )}
        </div>
      </header>

      <div className={cx("px-5 py-2 text-[12px] border-b border-line flex items-center gap-2", running ? "text-accent" : "text-muted")} role="status" aria-live="polite">
        {running ? <Loader2 size={13} className="animate-spin" /> : null}
        {running
          ? `${now ?? "Starting…"}  Keep your hands off the keyboard and mouse. Esc stops.`
          : native
            ? "Pick a sample and press Run test. NEXUS types into the editors below by itself: leave the keyboard and mouse alone until it finishes."
            : "Preview: the Typing Lab types with real keystrokes, so tests run in NEXUS for Windows."}
      </div>

      <div className="flex-1 min-h-0 flex gap-4 p-4">
        <aside className="w-[250px] shrink-0 flex flex-col gap-4 overflow-y-auto scroll-y">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted mb-1.5">Sample</p>
            <div className="flex flex-col gap-1">
              {LAB_SAMPLES.map((s) => (
                <button key={s.id} type="button" disabled={running} onClick={() => set({ sampleId: s.id })} className={cx("text-left rounded-lg px-2.5 py-1.5 text-[12.5px] flex items-center gap-2 disabled:opacity-60", s.id === sampleId ? "bg-[color-mix(in_oklab,var(--accent)_14%,transparent)] text-fg" : "hover:bg-hover text-fg-2")}>
                  <span className="truncate flex-1">{s.name}</span>
                  <span className="text-[9.5px] text-muted uppercase">{s.kind}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-[10px] uppercase tracking-widest text-muted">Code editor mode</p>
            <div className="flex gap-1">
              {(["auto", "on", "off"] as const).map((v) => (
                <Chip key={v} value={v} current={codeNow} onPick={(c) => set({ code: c })} disabled={running}>{v === "auto" ? "Auto" : v === "on" ? "On" : "Off"}</Chip>
              ))}
            </div>
            <p className="text-[11px] text-muted leading-snug">For this sample it is <b className={codeOn ? "text-accent" : "text-fg-2"}>{codeOn ? "on" : "off"}</b>. Try Off to see what goes wrong without it.</p>
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-[10px] uppercase tracking-widest text-muted">Speed</p>
            <div className="flex gap-1">
              <Chip value="fast" current={speed} onPick={(v) => set({ speed: v })} disabled={running} title="140 words a minute, no typos: a quick check">Fast test</Chip>
              <Chip value="mine" current={speed} onPick={(v) => set({ speed: v })} disabled={running} title="Your Auto Typer speed, typos and pauses">My settings</Chip>
            </div>
          </div>
          <p className="text-[11px] text-muted leading-snug">
            Uses your Auto Typer settings otherwise: chat lines {typer.newline === "shift" ? "on" : "off"}, {typer.revise ? "revising with arrow keys" : "Backspace-only corrections"}.
          </p>
          <div className="rounded-lg bg-hover p-2.5">
            <p className="text-[10px] uppercase tracking-widest text-muted mb1.5 mb-1">The text</p>
            <pre className="text-[10.5px] leading-snug font-mono text-fg-2 whitespace-pre overflow-x-auto max-h-[180px] scroll-y">{sample.text}</pre>
          </div>
        </aside>

        <main className="flex-1 min-w-0 flex flex-col gap-4">
          <div className="flex gap-3 h-[44%] min-h-[220px]">
            {EDITORS.map((e) => <Pane key={e.id} id={e.id} />)}
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-[minmax(320px,auto)_1fr] gap-4">
            <div className="rounded-xl border border-line overflow-auto scroll-y">
              <table className="w-full text-[12px]">
                <thead className="text-[10px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Results</th>
                    {EDITORS.map((e) => <th key={e.id} className="px-2 py-2 font-medium text-left">{e.name.replace(" editor", "")}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {LAB_SAMPLES.map((s) => (
                    <tr key={s.id} className="border-t border-line">
                      <td className="px-3 py-1.5 text-fg-2 whitespace-nowrap">{s.name}</td>
                      {EDITORS.map((e) => {
                        const k = cellKey(s.id, e.id);
                        return (
                          <td key={e.id} className="px-2 py-1.5">
                            <button type="button" className={cx("rounded-full", selected === k && "ring-2 ring-accent/60")} onClick={() => set({ selected: k, ...(running ? {} : { sampleId: s.id }) })} aria-label={`${s.name} in ${e.name}`}>
                              <Badge cell={cells[k]} />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-xl border border-line p-3 min-w-0 overflow-hidden flex flex-col">
              <Details />
            </div>
          </div>
        </main>
      </div>
      <Toasts position="top" />
    </div>
  );
}

// for the browser preview and tests of the page
if (typeof window !== "undefined") (window as unknown as { __nexusLab?: unknown }).__nexusLab = { useLab, nexus };
