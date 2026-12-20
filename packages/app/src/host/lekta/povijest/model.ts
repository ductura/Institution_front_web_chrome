import {
  analyzeVersion, cancelActiveAnalysis, compareFindingRevisions, documentProgress, isAnalysisCancelled, linkVerdict, listProfiles,
  markAddressed, readCommentTasks,
  type CommentTask, type DocumentProgress, type HistoryEntry, type LinkVerdict, type ReportProfileInfo, type RevisionDelta, type VersionResult,
} from "../../../../../lekta/ductura/povijest.mjs";

export type { CommentTask, DocumentProgress, LinkVerdict, ReportProfileInfo, RevisionDelta, VersionResult };
// The faculty and study choice is the same as in Lekta's report; one implementation.
export { defaultUnit, profilesOfUnit, unitsOf } from "../izvjestaj/model";

/** Versions and file size, checked before anything is opened. */
export const MIN_VERSIONS = 2;
export const MAX_VERSIONS = 10;
export const MAX_FILE_MB = 25;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
/** Findings listed per group and tasks listed at once; the rest is counted, never silently dropped. */
export const SHOWN_ROWS = 100;
export const SHOWN_TASKS = 200;

export type Problem =
  | { kind: "noFile" } | { kind: "tooFew" } | { kind: "tooMany" } | { kind: "noProfile" }
  | { kind: "notDocx"; fileName: string } | { kind: "tooBig"; fileName: string };

const isDocx = (file: File) => file.name.toLowerCase().endsWith(".docx");

/** Oldest first by the file's last change, then by name: the order the versions are measured and compared in. */
export function orderVersions(files: readonly File[]): File[] {
  return [...files].sort((a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name, "hr"));
}

/** What stops the comparison before it starts, or null when it can run. */
export function problemOf(files: readonly File[], profileId: string): Problem | null {
  if (files.length === 0) return { kind: "noFile" };
  if (files.length > MAX_VERSIONS) return { kind: "tooMany" };
  for (const f of files) {
    if (!isDocx(f)) return { kind: "notDocx", fileName: f.name };
    if (f.size > MAX_FILE_BYTES) return { kind: "tooBig", fileName: f.name };
  }
  if (files.length < MIN_VERSIONS) return { kind: "tooFew" };
  if (profileId === "") return { kind: "noProfile" };
  return null;
}

/** The one file that carries the mentor's comments. */
export function commentsProblemOf(file: File | null): Problem | null {
  if (file === null) return { kind: "noFile" };
  if (!isDocx(file)) return { kind: "notDocx", fileName: file.name };
  if (file.size > MAX_FILE_BYTES) return { kind: "tooBig", fileName: file.name };
  return null;
}

export type PairView = {
  from: number;
  to: number;
  verdict: LinkVerdict;
  /** Whether the two versions count as one work: a strong match, or a weak one the student confirmed. */
  linked: boolean;
  delta: RevisionDelta | null;
  reason: "profile" | "rules" | "contract" | "other" | null;
};
export type Groups = { key: "resolved" | "persisting" | "introduced" | "uncertain"; rows: string[]; total: number }[];
export type Comparison = { versions: VersionResult[]; pairs: PairView[]; progress: DocumentProgress | null };

function reasonOf(text: string | null): PairView["reason"] {
  if (text === null) return null;
  if (/profil/.test(text)) return "profile";
  if (/pravila/.test(text)) return "rules";
  if (/ugovor/.test(text)) return "contract";
  return "other";
}

/** One pair of neighbouring versions. A different work, or a weak match nobody confirmed, is not compared. */
export function comparePair(versions: readonly VersionResult[], from: number, confirmed: ReadonlySet<number>): PairView {
  const a = versions[from]!;
  const b = versions[from + 1]!;
  const verdict = linkVerdict(a.fingerprint, b.fingerprint);
  const linked = verdict === "same" || (verdict === "weak" && confirmed.has(from));
  const delta = linked ? compareFindingRevisions(a.snapshot, b.snapshot) : null;
  return { from, to: from + 1, verdict, linked, delta, reason: delta && !delta.comparable ? reasonOf(delta.reason) ?? "other" : null };
}

/**
 * The score through the versions, only when every neighbouring pair is one work under one set of rules and every
 * version has a score; otherwise null (a score is not progress across different works or different rules).
 */
export function progressOf(versions: readonly VersionResult[], pairs: readonly PairView[]): DocumentProgress | null {
  if (versions.length < 2 || pairs.some((p) => !p.linked || !p.delta?.comparable)) return null;
  if (versions.some((v) => v.score === null || !Number.isFinite(v.score))) return null;
  const entries: HistoryEntry[] = versions.map((v, i) => ({
    id: String(i), generatedAt: new Date(i * 1000).toISOString(), fileName: v.fileName, score: v.score as number,
  })).reverse();
  return documentProgress(entries);
}

export function compare(versions: readonly VersionResult[], confirmed: ReadonlySet<number> = new Set()): Comparison {
  const pairs = versions.slice(1).map((_, i) => comparePair(versions, i, confirmed));
  return { versions: [...versions], pairs, progress: progressOf(versions, pairs) };
}

/** The title of a check from either version, else its id; the key is `ruleId@document`. */
export function titleOf(key: string, versions: readonly VersionResult[]): string {
  const id = key.replace(/@document$/, "");
  for (const v of versions) if (v.checkTitles[id]) return v.checkTitles[id]!;
  return id;
}

/** The four groups of a pair with their titles, each cut to what is shown and counted in full. */
export function groupsOf(pair: PairView, versions: readonly VersionResult[]): Groups {
  if (!pair.delta?.comparable) return [];
  const d = pair.delta;
  return (["resolved", "persisting", "introduced", "uncertain"] as const).map((key) => {
    const titles = d[key].map((k) => titleOf(k, versions)).sort((x, y) => x.localeCompare(y, "hr"));
    return { key, rows: titles.slice(0, SHOWN_ROWS), total: titles.length };
  });
}

export type Outcome =
  | { status: "done"; versions: VersionResult[] }
  | { status: "tooLong" | "failed"; fileName: string };

/** Lekta, as the page uses it; a test gives its own. Every part runs in this browser. */
export type Door = {
  profiles: () => ReportProfileInfo[];
  analyze: (file: File, profileId: string, onProgress: (percent: number, text: string) => void, current?: () => boolean) => Promise<VersionResult>;
  readComments: (file: File) => Promise<CommentTask[] | null>;
  cancel: () => boolean;
  cancelled: (error: unknown) => boolean;
};
export const LEKTA: Door = {
  profiles: listProfiles,
  analyze: (file, profileId, onProgress, current) => analyzeVersion(file, profileId, { onProgress, ...(current ? { current } : {}) }),
  readComments: readCommentTasks,
  cancel: cancelActiveAnalysis,
  cancelled: isAnalysisCancelled,
};

/**
 * Measures the versions one after another through Lekta. A run stopped by the page returns null; Lekta's own time limit
 * has its outcome and any other failure (a damaged file) is "failed", both naming the file. `current` says whether the
 * page still wants this run.
 */
export async function runVersions(
  files: readonly File[], profileId: string, door: Door = LEKTA,
  onProgress: (index: number, percent: number, text: string) => void = () => {}, current: () => boolean = () => true,
): Promise<Outcome | null> {
  const versions: VersionResult[] = [];
  for (const [index, file] of orderVersions(files).entries()) {
    try {
      versions.push(await door.analyze(file, profileId, (percent, text) => { if (current()) onProgress(index, percent, text); }, current));
    } catch (error) {
      if (door.cancelled(error) || !current()) return null;
      const name = error instanceof Error ? error.name : "";
      const message = error instanceof Error ? error.message : "";
      return { status: /time|istek|predugo/i.test(`${name} ${message}`) ? "tooLong" : "failed", fileName: file.name };
    }
    if (!current()) return null;
  }
  return { status: "done", versions };
}

export type CommentsOutcome =
  | { status: "tasks"; tasks: CommentTask[] } | { status: "none" } | { status: "failed"; fileName: string };

/** The mentor's comments of one file as tasks, in this browser. A file that cannot be read is "failed", never an empty list. */
export async function readComments(file: File, door: Door = LEKTA, current: () => boolean = () => true): Promise<CommentsOutcome | null> {
  try {
    const tasks = await door.readComments(file);
    if (!current()) return null;
    return tasks === null || tasks.length === 0 ? { status: "none" } : { status: "tasks", tasks };
  } catch {
    return current() ? { status: "failed", fileName: file.name } : null;
  }
}

/** The student's own mark on one task; a task Lekta does not interpret cannot be marked. Never a machine check. */
export function setAddressed(tasks: readonly CommentTask[], id: string, addressed: boolean): CommentTask[] {
  return tasks.map((t) => {
    if (t.id !== id || t.unsupported) return t;
    return addressed ? markAddressed(t) : { ...t, userStatus: "open" };
  });
}
