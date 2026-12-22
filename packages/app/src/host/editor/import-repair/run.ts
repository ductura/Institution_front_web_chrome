// LM-D8-WEB (DAN-1643): "Popravi sve" for a .docx the student is bringing into the work. Lekta alone decides what is
// repaired (planRepair's own default selection of form fixers); all of that plan is applied, to a copy in this
// browser's memory. Nothing here sends or stores the file.
import type { Door, Plan } from "../../lekta/popravak/model";
import { popravakMessages } from "../../lekta/popravak/messages.hr";
import { readFormatRules, type RulesRead } from "../format-check/format-rules-port";
import { profileFor } from "../lekta-docx/run";
import { readRepairSwitch, type RepairSwitch } from "./switch";

type Lekta = Pick<typeof import("../../lekta/popravak/model"), "LEKTA" | "problemOf" | "repairedName" | "runPlan" | "runRepair">;

export type Steps = {
  enabled: () => Promise<RepairSwitch>;
  rules: (assignmentId: string) => Promise<RulesRead>;
  /** Lekta, loaded only when the faculty has the repair switched on. */
  lekta: () => Promise<Lekta>;
};

export const STEPS: Steps = {
  enabled: () => readRepairSwitch(),
  rules: (assignmentId) => readFormatRules(assignmentId),
  lekta: () => import("../../lekta/popravak/model"),
};

type Stopped = { kind: "off" | "signedOut" | "unavailable" | "failed" };
export type Planned =
  | Stopped
  | { kind: "notDocx" | "tooBig" | "noProfile" | "tooLong" | "nothing" }
  | { kind: "ready"; profileId: string; plan: Plan };
export type Repaired =
  | Stopped
  | { kind: "nothing" | "integrity" }
  | { kind: "repaired"; file: File; changed: string[]; skipped: number; before: number | null; after: number | null };

/** Stops Lekta's running analysis when the caller gives up while `work` is under way. */
async function cancellable<T>(door: Door, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  const stop = () => { door.cancel(); };
  signal.addEventListener("abort", stop, { once: true });
  try {
    return await work();
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

/**
 * What "Popravi sve" would repair in this file; null when it was stopped (`signal`). The profile is the assignment's,
 * never a guess: without an assignment there is none.
 */
export async function planImportRepair(
  file: File,
  work: { assignmentId?: string | undefined },
  signal: AbortSignal,
  steps: Steps = STEPS,
  onProgress: (percent: number, text: string) => void = () => {},
): Promise<Planned | null> {
  try {
    const enabled = await steps.enabled();
    if (signal.aborted) return null;
    if (enabled !== "on") return { kind: enabled };
    if (work.assignmentId === undefined) return { kind: "noProfile" };
    const [read, lekta] = await Promise.all([steps.rules(work.assignmentId), steps.lekta()]);
    if (signal.aborted) return null;
    if (read.kind === "signIn") return { kind: "signedOut" };
    if (read.kind !== "ready") return { kind: "unavailable" };
    const door = lekta.LEKTA;
    const profileId = profileFor(read, door.profiles()) ?? "";
    const problem = lekta.problemOf(file, profileId);
    if (problem) return { kind: problem.kind === "noFile" ? "failed" : problem.kind };
    const out = await cancellable(door, signal, () => lekta.runPlan(file, profileId, door, onProgress, () => !signal.aborted));
    if (out === null) return null;
    if (out.status !== "planned") return { kind: out.status };
    return out.plan.items.length === 0 ? { kind: "nothing" } : { kind: "ready", profileId, plan: out.plan };
  } catch {
    return signal.aborted ? null : { kind: "failed" };
  }
}

/**
 * Applies the whole plan to a copy of the file and gives the copy back; the chosen file is never written. No copy is
 * given when Lekta changed nothing or when the repaired package would not be sound. The switch is read again, because
 * it may have been turned off since the plan. Null when it was stopped.
 */
export async function repairImport(
  file: File,
  ready: { profileId: string; plan: Plan },
  signal: AbortSignal,
  steps: Steps = STEPS,
): Promise<Repaired | null> {
  try {
    const enabled = await steps.enabled();
    if (signal.aborted) return null;
    if (enabled !== "on") return { kind: enabled };
    const lekta = await steps.lekta();
    if (signal.aborted) return null;
    const door = lekta.LEKTA;
    const out = await cancellable(door, signal, () => lekta.runRepair(file, ready.profileId, ready.plan, door, () => !signal.aborted));
    if (out === null) return null;
    if (out.status !== "repaired") return { kind: out.status };
    const { bytes, changed, skipped, before, after } = out.view;
    const copy = new File([new Uint8Array(bytes)], lekta.repairedName(file.name, popravakMessages.fileSuffix), { type: file.type });
    return { kind: "repaired", file: copy, changed, skipped, before, after };
  } catch {
    return signal.aborted ? null : { kind: "failed" };
  }
}
