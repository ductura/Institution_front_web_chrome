import {
  applyRepair, cancelActiveAnalysis, isAnalysisCancelled, listProfiles, MAX_REPAIR_BYTES, planRepair, repairOutcome,
  type CheckedOutcome, type RepairItem, type RepairResult,
} from "../../../../../lekta/ductura/popravak.mjs";
import type { LektaReport, ReportProfileInfo } from "../../../../../lekta/ductura/izvjestaj.mjs";

export type { RepairItem, RepairResult };
export { defaultUnit, profilesOfUnit, unitsOf } from "../izvjestaj/model";

/** One file and at most this many bytes (Lekta's own limit for a repair in the browser); read before anything is opened. */
export const MAX_FILE_MB = Math.floor(MAX_REPAIR_BYTES / (1024 * 1024));

export type Problem = { kind: "noFile" } | { kind: "notDocx"; fileName: string } | { kind: "tooBig"; fileName: string } | { kind: "noProfile" };

/** What stops the check before it starts, or null when it can run. */
export function problemOf(file: File | null, profileId: string): Problem | null {
  if (file === null) return { kind: "noFile" };
  if (!file.name.toLowerCase().endsWith(".docx")) return { kind: "notDocx", fileName: file.name };
  if (file.size > MAX_REPAIR_BYTES) return { kind: "tooBig", fileName: file.name };
  if (profileId === "") return { kind: "noProfile" };
  return null;
}

/** The name of the repaired copy: the original's name with a suffix before the extension; never the original's name. */
export function repairedName(fileName: string, suffix: string): string {
  const base = fileName.replace(/\.docx$/i, "");
  return `${base || "rad"}${suffix}.docx`;
}

/** `report` is Lekta's report of the work before the repair; the repaired copy is compared with it. */
export type Plan = { score: number | null; items: RepairItem[]; report?: LektaReport };
export type PlanOutcome = { status: "planned"; plan: Plan } | { status: "tooLong" | "failed" };

export type RepairedView = {
  /** Distinct repairs Lekta made, by the name of the rule. */
  changed: string[];
  skipped: number;
  before: number | null;
  after: number | null;
  /** What the repair solved by Lekta's second check; null when the copy could not be checked again. */
  checked: CheckedOutcome | null;
  bytes: Uint8Array;
};
export type RepairOutcome =
  | { status: "repaired"; view: RepairedView }
  | { status: "nothing" | "failed" }
  | { status: "integrity"; problem: string };

/** Lekta, as the page uses it; a test gives its own. Every part runs in this browser. */
export type Door = {
  profiles: () => ReportProfileInfo[];
  plan: (file: File, profileId: string, onProgress: (percent: number, text: string) => void, current?: () => boolean) => Promise<{ report: LektaReport; items: RepairItem[] }>;
  apply: (file: File, items: RepairItem[]) => Promise<RepairResult>;
  cancel: () => boolean;
  cancelled: (error: unknown) => boolean;
};
export const LEKTA: Door = {
  profiles: listProfiles,
  plan: (file, profileId, onProgress, current) => planRepair(file, profileId, { onProgress, ...(current ? { current } : {}) }),
  apply: applyRepair,
  cancel: cancelActiveAnalysis,
  cancelled: isAnalysisCancelled,
};

const scoreOf = (report: LektaReport): number | null => (typeof report.score === "number" ? report.score : null);
const tooLong = (error: unknown): boolean => error instanceof Error && /time|istek|predugo/i.test(`${error.name} ${error.message}`);

/** Reads the work and plans its repair through Lekta. A run stopped by the page returns null. */
export async function runPlan(
  file: File, profileId: string, door: Door = LEKTA, onProgress: (percent: number, text: string) => void = () => {}, current: () => boolean = () => true,
): Promise<PlanOutcome | null> {
  try {
    const { report, items } = await door.plan(file, profileId, (percent, text) => { if (current()) onProgress(percent, text); }, current);
    return current() ? { status: "planned", plan: { score: scoreOf(report), items, report } } : null;
  } catch (error) {
    if (door.cancelled(error) || !current()) return null;
    return { status: tooLong(error) ? "tooLong" : "failed" };
  }
}

/**
 * Repairs a copy of the work, then analyses the repaired copy again for the score after and for what was really solved. Nothing is offered when Lekta
 * made no change or when the repaired package would not be sound (then the original bytes come back and nothing was applied).
 */
export async function runRepair(
  file: File, profileId: string, plan: Plan, door: Door = LEKTA, current: () => boolean = () => true, onChecking: () => void = () => {},
): Promise<RepairOutcome | null> {
  try {
    const result = await door.apply(file, plan.items);
    if (!current()) return null;
    if (result.integrityFailure) return { status: "integrity", problem: result.integrityFailure.problem };
    if (result.changelog.length === 0) return { status: "nothing" };
    onChecking();
    let after: number | null = null;
    let checked: CheckedOutcome | null = null;
    try {
      const copy = new File([new Uint8Array(result.docxBytes)], file.name, { type: file.type });
      const { report } = await door.plan(copy, profileId, () => {}, current);
      after = scoreOf(report);
      if (plan.report?.checks && report.checks) checked = repairOutcome(plan.report, report, plan.items, result.skipped);
    } catch (error) {
      if (door.cancelled(error)) return null;
    }
    if (!current()) return null;
    const labels = [...new Set(result.changelog.map((c) => plan.items.find((i) => i.ruleId === c.ruleId)?.label ?? c.beforeLabel))];
    return { status: "repaired", view: { changed: labels, skipped: result.skipped.length, before: plan.score, after, checked, bytes: result.docxBytes } };
  } catch (error) {
    if (door.cancelled(error)) return null;
    return { status: "failed" };
  }
}
