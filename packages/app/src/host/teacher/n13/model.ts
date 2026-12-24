// Pure rules of N-13 "Produljenje roka" (WEB-2162; INVENTAR-nastavnik 3.13, PARITET N-13). The page reads the
// extensions, the students and (when it can) the task name, course and current deadline through a port in
// src/client; a part the read does not give is left out or said as unavailable, never guessed. No network call here.
import { dayHr, momentHr as formatDateTimeHr } from "../n12/model";
import { HIDDEN_TIME } from "../../../../../../src/client/hidden-time";
import { zagrebInstant, zagrebLocalMinute, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import { EXTENSION_REASONS, type DeadlineExtension, type ExtensionDraft, type ExtensionStudent, type RecordOutcome } from "../../../../../../src/client/deadline-extensions";
import { n13Messages as text } from "./messages.hr";

export type N13Context = { readonly task: string | null; readonly course: string | null; readonly dueAt: string | null };

/** One student's recorded submission of the assignment (teacher.assignment-submissions.post); only those with `submitted`. */
/** `requestedMinute` is null while the names of the assignment are hidden (ARH-S8c). */
export type ExtensionSubmission = { readonly studentId: string; readonly requestedMinute: string | null };

export type N13Data = {
  readonly context: N13Context;
  /** null: the list of extensions could not be read (shown as such, never as "none"). */
  readonly extensions: readonly DeadlineExtension[] | null;
  /** null: the students could not be read; only "all students" is then offered. */
  readonly students: readonly ExtensionStudent[] | null;
  /** null: the submissions could not be read; the page then says it cannot tell, never "nobody has submitted". */
  readonly submissions: readonly ExtensionSubmission[] | null;
};

export type N13Read = { readonly kind: "ready"; readonly data: N13Data } | { readonly kind: "signedOut" } | { readonly kind: "unavailable" };

export interface N13Port {
  read(assignmentId: string): Promise<N13Read>;
  record(assignmentId: string, draft: ExtensionDraft): Promise<RecordOutcome>;
}

export const unavailablePort: N13Port = {
  read: async () => ({ kind: "unavailable" }),
  record: async () => ({ kind: "nepoznato" }),
};

export async function loadN13(port: N13Port, assignmentId: string): Promise<N13Read> {
  try {
    return await port.read(assignmentId);
  } catch {
    return { kind: "unavailable" };
  }
}

/** A failed record is "unknown", never a success (B-6). */
export async function recordN13(port: N13Port, assignmentId: string, draft: ExtensionDraft): Promise<RecordOutcome> {
  try {
    return await port.record(assignmentId, draft);
  } catch {
    return { kind: "nepoznato" };
  }
}

export function leadText(context: N13Context): string {
  return text.lead(context.task, context.course, context.dueAt === null ? null : formatDateTimeHr(context.dueAt));
}

export type Note = { readonly tone: "status" | "alert"; readonly bold: string; readonly rest: string | null };

/** What the page says after a record: a success only from the server's answer (B-6). */
export function noteOf(outcome: RecordOutcome, students: readonly ExtensionStudent[] | null): Note | null {
  switch (outcome.kind) {
    case "zabiljezeno": {
      if (!outcome.existingSubmissionsUnchanged) return { tone: "status", bold: text.recorded, rest: text.recordedRest };
      const id = outcome.extension.studentId;
      const who = id === null ? null : (students ?? []).find((s) => s.studentId === id)?.name ?? null;
      return { tone: "status", bold: text.conflict(who), rest: text.conflictRest };
    }
    case "greska":
      return { tone: "alert", bold: outcome.code === "not_found" ? text.notFound : text.invalid, rest: null };
    case "nepoznato":
      return { tone: "alert", bold: text.unknown, rest: null };
    default:
      return null;
  }
}

/** The reasons the form offers: "all" only for all students. */
export function reasonOptions(scope: "one" | "all") {
  return EXTENSION_REASONS.filter((r) => scope === "all" || r !== "all").map((r) => ({ value: r, label: text.reasons[r] }));
}

export function whoText(extension: DeadlineExtension, students: readonly ExtensionStudent[] | null): string {
  if (extension.studentId === null) return text.allStudents;
  return (students ?? []).find((s) => s.studentId === extension.studentId)?.name ?? text.unnamed;
}

/** "razlog: …, zabilježio …": the old deadline has its own column; the reason of another teacher stays hidden. */
export function detailText(extension: DeadlineExtension): string {
  const reason = extension.reasonId === null ? text.reasonHidden : text.reasons[extension.reasonId];
  const by = extension.reasonId === null ? text.byOther : text.byYou;
  return `${text.reasonLabel}: ${reason}, ${text.recordedBy} ${by}, ${formatDateTimeHr(extension.createdAt)}`;
}

export function titleText(extension: DeadlineExtension, students: readonly ExtensionStudent[] | null): string {
  return `${whoText(extension, students)}, ${text.newDue} ${formatDateTimeHr(extension.dueAt)}`;
}

/** NZ-2: whether the assignment's own deadline has passed; false when the read does not give it. */
export function deadlinePassed(context: N13Context, now: number): boolean {
  if (context.dueAt === null) return false;
  const ms = Date.parse(context.dueAt);
  return Number.isFinite(ms) && ms < now;
}

/** NZ-6: the extensions that apply to one student (their own and those for all); "" is every extension. */
export function filterByStudent(extensions: readonly DeadlineExtension[], studentId: string): readonly DeadlineExtension[] {
  if (studentId === "") return extensions;
  return extensions.filter((e) => e.scope === "all" || e.studentId === studentId);
}

/**
 * NF-N13-POSTOJECE: the line under "Student" once one is chosen who already has an extension (their own or one for all):
 * the latest deadline among them. null when no student is chosen, the list could not be read (never "has none") or none applies.
 */
export function existingExtensionText(studentId: string, extensions: readonly DeadlineExtension[] | null): string | null {
  if (studentId === "" || extensions === null) return null;
  let latest: number | null = null;
  let latestIso = "";
  for (const e of filterByStudent(extensions, studentId)) {
    const ms = Date.parse(e.dueAt);
    if (Number.isFinite(ms) && (latest === null || ms > latest)) { latest = ms; latestIso = e.dueAt; }
  }
  return latest === null ? null : text.existingExtension(dayHr(latestIso));
}

/** NZ-6: what the student reads about this extension; the reason of another teacher is not ours to repeat. */
export function studentSeesText(extension: DeadlineExtension): string {
  const reason = extension.reasonId === null ? null : text.reasons[extension.reasonId];
  return text.studentSees(formatDateTimeHr(extension.previousDueAt), reason);
}

export type SubmissionWarning = { readonly tone: "status" | "alert"; readonly bold: string; readonly rest: string | null };

/**
 * NAS-R14 (NAS-26): before the extension is saved, what the teacher is told about submissions that already exist in the
 * scope, with the time each was requested. null when there is nothing to say (no student chosen yet, or nobody submitted).
 * Unreadable submissions are said as such (never "nobody has submitted").
 */
export function submissionWarning(
  scope: "one" | "all", studentId: string, students: readonly ExtensionStudent[] | null, submissions: readonly ExtensionSubmission[] | null,
): SubmissionWarning | null {
  if (scope === "one" && studentId === "") return null;
  if (submissions === null) return { tone: "status", bold: text.submissionsUnknown, rest: null };
  const nameOf = (id: string) => (students ?? []).find((s) => s.studentId === id)?.name ?? text.unnamed;
  const timeOf = (s: ExtensionSubmission) => (s.requestedMinute === null ? null : formatDateTimeHr(s.requestedMinute));
  if (scope === "one") {
    const found = submissions.find((s) => s.studentId === studentId);
    return found === undefined ? null : { tone: "status", bold: text.existingOne(nameOf(studentId), timeOf(found)), rest: text.existingRest };
  }
  if (submissions.length === 0) return null;
  const lines = submissions.map((s) => `${nameOf(s.studentId)} (${timeOf(s) ?? HIDDEN_TIME})`).join(", ");
  return { tone: "status", bold: text.existingAll(submissions.length), rest: `${lines}. ${text.existingRest}` };
}

/** The quick steps of the form: the new deadline is the one now in force plus this many days. */
export const QUICK_DAYS = [1, 3, 7] as const;

/**
 * The deadline that now applies to the chosen scope: the latest of the assignment's own deadline and of the extensions
 * that reach the scope (one student: their own and those for all; all students: those for all). null when the read gives
 * none of them, or when the extensions could not be read (null): a base from incomplete data would pass for the deadline
 * in force, so the quick steps are then not offered rather than guessed.
 */
export function currentDeadline(
  context: N13Context, extensions: readonly DeadlineExtension[] | null, scope: "one" | "all", studentId: string,
): string | null {
  if (extensions === null) return null;
  const instants = [context.dueAt, ...extensions
    .filter((e) => e.scope === "all" || (scope === "one" && e.studentId === studentId))
    .map((e) => e.dueAt)]
    .filter((v): v is string => v !== null && Number.isFinite(Date.parse(v)));
  if (instants.length === 0) return null;
  return instants.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a));
}

/**
 * The `datetime-local` value of `base` moved by whole days, keeping the Zagreb clock time (so a step over the clock
 * change does not shift the hour). A minute that does not exist in Zagreb falls back to 24 h per day. null for a bad base.
 */
export function shiftDeadline(base: string, days: number): string | null {
  const ms = Date.parse(base);
  if (!Number.isFinite(ms) || !Number.isInteger(days) || days < 1) return null;
  const w = zagrebWall(ms);
  const moved = new Date(Date.UTC(w.year, w.month - 1, w.day + days, w.hour, w.minute));
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const local = `${pad(moved.getUTCFullYear(), 4)}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}T${pad(moved.getUTCHours())}:${pad(moved.getUTCMinutes())}`;
  return zagrebInstant(local) === null ? zagrebLocalMinute(new Date(ms + days * 86_400_000).toISOString()) : local;
}
