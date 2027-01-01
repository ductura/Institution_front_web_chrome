import {
  analyzeReport, cancelActiveAnalysis, isAnalysisCancelled, listProfiles,
  type LektaReport, type ReportIssue, type ReportProfileInfo,
} from "../../../../../lekta/ductura/izvjestaj.mjs";

export type { LektaReport, ReportProfileInfo };

/** One file and at most this many bytes; read before anything is opened. */
export const MAX_FILE_MB = 25;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
/** Findings and checks listed at once; the rest is counted, never silently dropped. */
export const SHOWN_FINDINGS = 100;
export const SHOWN_CHECKS = 100;

export type Problem = { kind: "noFile" } | { kind: "notDocx"; fileName: string } | { kind: "tooBig"; fileName: string } | { kind: "noProfile" };

/** What stops the report before it starts, or null when it can run. */
export function problemOf(file: File | null, profileId: string): Problem | null {
  if (file === null) return { kind: "noFile" };
  if (!file.name.toLowerCase().endsWith(".docx")) return { kind: "notDocx", fileName: file.name };
  if (file.size > MAX_FILE_BYTES) return { kind: "tooBig", fileName: file.name };
  if (profileId === "") return { kind: "noProfile" };
  return null;
}

const RANK: Record<string, number> = { verified: 0, partial: 1, research: 2 };
const byName = (a: string, b: string) => a.localeCompare(b, "hr");

/** FAK-19: a faculty never stands in a list without its university. */
export function withUniversity(name: string, university: string | undefined): string {
  return university && university !== name ? `${name}, ${university}` : name;
}

/** Every faculty (unit) Lekta has a profile for, once, by name. */
export function unitsOf(profiles: readonly ReportProfileInfo[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const p of profiles) if (!seen.has(p.unitId)) seen.set(p.unitId, withUniversity(p.unitName, p.university));
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => byName(a.name, b.name));
}

/** The profiles of one unit, the verified ones first, then by study. */
export function profilesOfUnit(profiles: readonly ReportProfileInfo[], unitId: string): ReportProfileInfo[] {
  return profiles.filter((p) => p.unitId === unitId)
    .sort((a, b) => (RANK[a.status] ?? 3) - (RANK[b.status] ?? 3) || byName(a.programs.join(), b.programs.join()) || byName(a.id, b.id));
}

/** The unit to start with: the first with a verified profile, else the first. */
export function defaultUnit(profiles: readonly ReportProfileInfo[]): string {
  const verified = profiles.find((p) => p.status === "verified");
  return verified?.unitId ?? unitsOf(profiles)[0]?.id ?? "";
}

export type CategoryRow = { key: string; earned: number; max: number };
export type FindingRow = { severity: "error" | "warning" | "info"; title: string; detail: string; where: string };
export type CheckRow = { title: string; status: string; earned: number; max: number; scored: boolean; detail: string };
export type View = {
  fileName: string;
  profile: string;
  score: number | null;
  categories: CategoryRow[];
  stats: { key: string; value: number }[];
  findings: FindingRow[];
  findingsTotal: number;
  checks: CheckRow[];
  checksTotal: number;
};

const SEVERITY_ORDER = ["error", "warning", "info"] as const;
const severityOf = (s: string): FindingRow["severity"] => (s === "error" || s === "warning" ? s : "info");
const STAT_KEYS = ["words", "paragraphs", "headings", "references", "footnotes", "tables", "images"] as const;

/** Lekta joins the parts of a sentence with a middle dot, which Ductura's pages do not use. */
const DOT = String.fromCharCode(0xb7);
const plain = (text: string): string => text.split(DOT).map((part) => part.trim()).reduce((all, part) => `${all}${/[.!?:;]$/.test(all) ? "" : ","} ${part}`);

/** Lekta's report as the page shows it: findings grouped worst first (the order within a group is Lekta's own). */
export function toView(report: LektaReport): View {
  const issues: ReportIssue[] = Array.isArray(report.issues) ? report.issues : [];
  const findings = SEVERITY_ORDER.flatMap((severity) => issues.filter((i) => severityOf(i.severity) === severity)
    .map((i): FindingRow => ({ severity, title: plain(i.title), detail: plain(i.detail), where: plain(i.where ?? "") })));
  const checks = (Array.isArray(report.checks) ? report.checks : []).map((c): CheckRow => ({
    title: plain(c.title), status: c.status, earned: c.earned, max: c.max, scored: c.scored === true, detail: plain(c.detail),
  }));
  return {
    fileName: report.file.name,
    profile: plain(report.profile),
    score: report.score,
    categories: Object.entries(report.categories ?? {}).map(([key, v]) => ({ key, earned: v.earned, max: v.max })),
    stats: STAT_KEYS.map((key) => ({ key, value: Number(report.stats?.[key] ?? 0) })),
    findings: findings.slice(0, SHOWN_FINDINGS),
    findingsTotal: findings.length,
    checks: checks.slice(0, SHOWN_CHECKS),
    checksTotal: checks.length,
  };
}

export type Outcome = { status: "done"; view: View } | { status: "tooLong" | "failed" };

/** Lekta, as the page uses it; a test gives its own. Every part runs in this browser. */
export type Door = {
  profiles: () => ReportProfileInfo[];
  analyze: (file: File, profileId: string, onProgress: (percent: number, text: string) => void, current?: () => boolean) => Promise<LektaReport>;
  cancel: () => boolean;
  cancelled: (error: unknown) => boolean;
};
export const LEKTA: Door = {
  profiles: listProfiles,
  analyze: (file, profileId, onProgress, current) => analyzeReport(file, profileId, { onProgress, ...(current ? { current } : {}) }),
  cancel: cancelActiveAnalysis,
  cancelled: isAnalysisCancelled,
};

/**
 * Makes the report through Lekta. A run stopped by the page returns null; Lekta's own time limit has its outcome and
 * any other failure (a damaged file) is "failed". `current` says whether the page still wants this run.
 */
export async function runReport(
  file: File, profileId: string, door: Door = LEKTA, onProgress: (percent: number, text: string) => void = () => {}, current: () => boolean = () => true,
): Promise<Outcome | null> {
  try {
    const report = await door.analyze(file, profileId, (percent, text) => { if (current()) onProgress(percent, text); }, current);
    return current() ? { status: "done", view: toView(report) } : null;
  } catch (error) {
    if (door.cancelled(error) || !current()) return null;
    const name = error instanceof Error ? error.name : "";
    const message = error instanceof Error ? error.message : "";
    return { status: /time|istek|predugo/i.test(`${name} ${message}`) ? "tooLong" : "failed" };
  }
}
