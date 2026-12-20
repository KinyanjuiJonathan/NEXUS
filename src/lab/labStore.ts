import { create } from "zustand";
import { nexus } from "@/store";
import { listenTo, native, typerStart, typerStop, type TyperStatus } from "@/lib/platform";
import { buildPlan, type TyperOptions } from "@/lib/typer/engine";
import { compareTyped, type LabResult } from "@/lib/typer/labDiff";
import { LAB_SAMPLES, type LabSample } from "@/lib/typer/labSamples";
import { EDITORS, type EditorId, type LabEditor } from "./editors";

export type CellStatus = "idle" | "running" | "pass" | "near" | "fail" | "error";

export interface Cell {
  status: CellStatus;
  result?: LabResult;
  got?: string;
  message?: string;
  /** Whether code editor mode was on for this run. */
  code?: boolean;
  seconds?: number;
}

export type LabSpeed = "fast" | "mine";

interface LabState {
  sampleId: string;
  /** Code editor mode for Lab runs; starts at the Auto Typer's own setting. */
  code: TyperOptions["code"] | null;
  speed: LabSpeed;
  cells: Record<string, Cell>;
  /** The cell whose differences are shown. */
  selected: string | null;
  running: boolean;
  /** What is being typed now, for the status line. */
  now: string | null;
  set(p: Partial<LabState>): void;
}

export const cellKey = (sample: string, editor: EditorId) => `${sample}:${editor}`;

export const useLab = create<LabState>((set) => ({
  sampleId: LAB_SAMPLES[0].id,
  code: null,
  speed: "fast",
  cells: {},
  selected: null,
  running: false,
  now: null,
  set: (p) => set(p),
}));

/** The editors on the page, filled in by the Lab as each one is ready. */
export const editors: Partial<Record<EditorId, LabEditor>> = {};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let stopAsked = false;

/** The options a Lab run types with: the Auto Typer's own, with the Lab's code and speed choices. */
export function labOptions(): TyperOptions {
  const mine = nexus().settings.typer;
  const { code, speed } = useLab.getState();
  return {
    ...mine,
    code: code ?? mine.code,
    // the Lab types into fresh editors: no formatting keys, no repeats, nothing to click first
    format: "literal",
    repeat: 1,
    enterAfter: false,
    lock: false,
    countdown: 0,
    ...(speed === "fast" ? { wpm: 140, mistakes: 0, pauses: 15 } : {}),
  };
}

/** Wait for the run that was just started to finish, or give up after `limit` seconds. */
function finished(limit: number): Promise<TyperStatus | null> {
  return new Promise((resolve) => {
    let off: (() => void) | undefined;
    let begun = false;
    const timer = setTimeout(() => {
      off?.();
      void typerStop();
      resolve(null);
    }, limit * 1000);
    void listenTo<TyperStatus>("nexus://typer", (s) => {
      if (s.state === "typing" || s.state === "countdown" || s.state === "waiting" || s.state === "paused") begun = true;
      if (!begun && s.state !== "error") return;
      if (s.state === "done" || s.state === "stopped" || s.state === "error") {
        clearTimeout(timer);
        off?.();
        resolve(s);
      }
      if (s.state === "waiting" || s.state === "paused") useLab.setState({ now: "Waiting: click anywhere in the Typing Lab window so it has the keyboard again" });
    }).then((u) => (off = u));
  });
}

async function runCell(sample: LabSample, editorId: EditorId): Promise<void> {
  const key = cellKey(sample.id, editorId);
  const put = (cell: Cell) => useLab.setState((s) => ({ cells: { ...s.cells, [key]: cell } }));
  const ed = editors[editorId];
  if (!ed) return put({ status: "error", message: "This editor did not load." });
  const options = labOptions();
  const plan = buildPlan(sample.text, options);
  const name = EDITORS.find((e) => e.id === editorId)?.name ?? editorId;
  useLab.setState({ now: `Typing “${sample.name}” into the ${name}…`, selected: key });
  put({ status: "running", code: plan.codeSafe });
  ed.setLanguage(sample.language);
  ed.setValue("");
  await sleep(200);
  ed.focus();
  await sleep(250);
  const started = performance.now();
  const done = finished(plan.duration + 45);
  try {
    await typerStart({ events: plan.events, countdown: 0, lock: false, lab: true });
  } catch (e) {
    return put({ status: "error", code: plan.codeSafe, message: e instanceof Error ? e.message : String(e) });
  }
  const end = await done;
  await sleep(350); // let the editor finish what it does after the last key
  const seconds = Math.round((performance.now() - started) / 100) / 10;
  if (!end) return put({ status: "error", code: plan.codeSafe, seconds, message: "It took far longer than planned, so it was stopped." });
  if (end.state === "error") return put({ status: "error", code: plan.codeSafe, seconds, message: end.message ?? "Typing could not start." });
  if (end.state === "stopped") return put({ status: "error", code: plan.codeSafe, seconds, message: "Stopped before the end." });
  const got = ed.getValue();
  const result = compareTyped(sample.text, got);
  put({ status: result.pass ? "pass" : result.passIgnoringLineEnds ? "near" : "fail", result, got, code: plan.codeSafe, seconds });
}

/** Type one sample into each editor in turn, or every sample when `all`. */
export async function runLab(all: boolean) {
  if (useLab.getState().running) return;
  if (!native) {
    nexus().toast({ kind: "info", title: "The Typing Lab types in the desktop app", body: "Typing sends real keystrokes through Windows, so tests run in NEXUS for Windows.", ttl: 6000 });
    return;
  }
  stopAsked = false;
  useLab.setState({ running: true });
  const samples = all ? LAB_SAMPLES : LAB_SAMPLES.filter((s) => s.id === useLab.getState().sampleId);
  try {
    for (const sample of samples) {
      if (all) useLab.setState({ sampleId: sample.id });
      for (const { id } of EDITORS) {
        if (stopAsked) return;
        await runCell(sample, id);
      }
    }
  } finally {
    useLab.setState({ running: false, now: null });
  }
}

export function stopLab() {
  stopAsked = true;
  void typerStop();
}

/** How many of the cells run so far passed. */
export function tally(cells: Record<string, Cell>) {
  const done = Object.values(cells).filter((c) => c.status !== "idle" && c.status !== "running");
  return { done: done.length, passed: done.filter((c) => c.status === "pass" || c.status === "near").length };
}
