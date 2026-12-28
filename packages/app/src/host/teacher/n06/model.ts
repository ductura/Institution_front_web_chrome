// Pure rules of the N-06 frame (WEB-2150): heading, state line, "Slijed rada", links and banners.
// A fact the server does not give (task title, due date of an unsubmitted work, time of the last change)
// is left out or said as unavailable, never invented (B-6). No network call here.
import { inOrder } from "../../../../../../src/components/summary/steps-not-received";
import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import { workFrameMessages as text } from "./messages.hr";

export type ServerState = "predano" | "nije_predano" | "nakon_roka" | "ceka";

export type Facts = {
  readonly studentName: string | null;
  readonly assignmentId: string;
  readonly state: ServerState;
  readonly previousId: string | null;
  readonly nextId: string | null;
  /** F4-NAS-R16: the open return of the work (work.revision-due.get); null when there is none or it could not be read. */
  readonly revisionDue?: RevisionDue | null;
  /** Only for a signed receipt. */
  readonly receipt: {
    readonly submissionId?: string; readonly submittedAt: string; readonly dueAt: string; readonly afterDeadline: boolean;
    readonly version: number; readonly record: "continuous" | "with_gaps";
  } | null;
  /** ARH-S8c: handed in, but the server holds the receipt back while the names are hidden; record null while it waits for its signature. */
  readonly withheld?: { readonly version: number; readonly record: "continuous" | "with_gaps" | null };
};

/** The confirmed hand-in as the work page shows it: the version is always known, the time is null while it is withheld. */
export type HandIn = { readonly submissionId?: string; readonly version: number; readonly submittedAt: string | null };

/** The receipt, or the version alone while the server holds a signed receipt back. A receipt that still waits for its signature is neither. */
export const handInOf = ({ receipt, withheld }: Pick<Facts, "receipt" | "withheld">): HandIn | null =>
  receipt ?? (withheld && withheld.record !== null ? { version: withheld.version, submittedAt: null } : null);

/** The deadline of the work's open return for revision (per work and round, not per request); dueAt null = no deadline. */
export type RevisionDue = { readonly round: number; readonly dueAt: string | null };

export type ProcessGap = { readonly previousEndedAt: string; readonly nextStartedAt: string };

export const heading = (facts: Pick<Facts, "studentName">): string =>
  `${facts.studentName ?? text.noName}, ${text.workKind}`;

/** "Predano nakon roka": the server's state, or the signed receipt saying so (N-06 variant "nakon-roka"). */
export const isLate = (facts: Pick<Facts, "state" | "receipt">): boolean =>
  facts.state === "nakon_roka" || (isSubmittedState(facts.state) && facts.receipt?.afterDeadline === true);
const isSubmittedState = (state: ServerState): boolean => state === "predano" || state === "nakon_roka";

export const isSubmitted = (facts: Pick<Facts, "state">): boolean => facts.state === "predano" || facts.state === "nakon_roka";

export function stateLine(facts: Facts, stamp: Stamp = DEFAULT_STAMP): string {
  const { receipt } = facts;
  if (isSubmitted(facts)) {
    if (facts.withheld) return text.submittedWithheld(facts.state === "nakon_roka", facts.withheld.version, facts.withheld.record);
    if (receipt === null) return text.submittedBare(facts.state === "nakon_roka");
    return text.submitted(stamp.dateTime(receipt.submittedAt), stamp.deadline(receipt.dueAt), receipt.afterDeadline,
      receipt.version, receipt.record === "with_gaps");
  }
  if (facts.state === "ceka") return text.pending;
  // "nije_predano": the route does not say whether the deadline has passed, so the line is the live one.
  return text.live;
}

/** F4-NAS-R16: "Zatražena dorada, rok …" for an open return; "bez roka" when the server gives no deadline. */
export const revisionDueText = (due: RevisionDue, stamp: Stamp = DEFAULT_STAMP): string =>
  due.dueAt === null || !Number.isFinite(Date.parse(due.dueAt)) ? text.seqRevisionNoDue : text.seqRevision(stamp.deadline(due.dueAt));

/** "Slijed rada": only what the server states; the open return for revision comes after the submission (NAS-46). */
export function sequence(facts: Facts, stamp: Stamp = DEFAULT_STAMP): readonly string[] {
  const { receipt } = facts;
  return [
    ...(facts.withheld && isSubmitted(facts) ? [text.seqWithheld(facts.withheld.version)] : []),
    ...(receipt === null || !isSubmitted(facts) ? [] : [text.seqSubmitted(stamp.dateTime(receipt.submittedAt), receipt.version)]),
    ...(facts.revisionDue ? [revisionDueText(facts.revisionDue, stamp)] : []),
  ];
}

export type Link = { readonly key: string; readonly label: string; readonly path: string };

/** "Što je student predao" and "Usporedba verzija" only for a submitted work. */
export function links(facts: Facts, workPath: string): readonly Link[] {
  const submitted = isSubmitted(facts);
  return [
    ...(submitted ? [{ key: "submission", label: text.linkSubmission, path: `${workPath}/predaja` }] : []),
    { key: "summary", label: text.linkSummary, path: `${workPath}/sazetak` },
    { key: "replay", label: text.linkReplay, path: `${workPath}/reprodukcija` },
    ...(submitted ? [{ key: "compare", label: text.linkCompare, path: `${workPath}/usporedba` }] : []),
    { key: "interview", label: text.linkInterview, path: `${workPath}/priprema-razgovora` },
    { key: "consultations", label: text.linkConsultations, path: `${workPath}/konzultacije` },
  ];
}

export function gapsBanner(gaps: readonly ProcessGap[], stamp: Stamp = DEFAULT_STAMP): string | null {
  if (gaps.length === 0) return null;
  // A reversed pair cannot be part of a range, so the sentence without times is used.
  if (!gaps.every((g) => inOrder(g.previousEndedAt, g.nextStartedAt))) return text.gapsPlain;
  const from = gaps.map((g) => g.previousEndedAt).sort()[0]!;
  const to = gaps.map((g) => g.nextStartedAt).sort().at(-1)!;
  return text.gaps(stamp.dateTime(from), stamp.dateTime(to));
}

/** The "not submitted" banner needs the deadline to have passed; the route does not say it, so only on request. */
export const showNotSubmittedBanner = (facts: Pick<Facts, "state">, deadlinePassed: boolean | null): boolean =>
  facts.state === "nije_predano" && deadlinePassed === true;

export const extensionPath = (assignmentId: string): string => `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/produljenje`;

/**
 * NAS-R05: whether the assignment's deadline has passed, from the course list (teacher.courses.get). null when the
 * assignment is not in the list or its due date is not a date: unknown, never guessed.
 */
export function deadlinePassedFor(
  assignmentId: string, courses: readonly { readonly assignments: readonly { readonly id: string; readonly dueAt: string }[] }[], now: number,
): boolean | null {
  return duePassed(courses.flatMap((c) => c.assignments).find((a) => a.id === assignmentId)?.dueAt, now);
}

/** Whether a due date has passed; null when there is none or it is not a date (F4-NAS-R12 reads it with the title). */
export function duePassed(dueAt: string | undefined, now: number): boolean | null {
  const ms = dueAt === undefined ? Number.NaN : Date.parse(dueAt);
  return Number.isFinite(ms) ? ms < now : null;
}
