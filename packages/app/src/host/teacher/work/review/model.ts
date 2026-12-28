// Pure rules of "Pregled rada" (WEB-NUZ-PG; NF-5 PG-1, PG-4, PG-10). No network call here.
// A fact the server does not give is left out or said as unavailable, never invented (B-6).
import { DEFAULT_STAMP, type Stamp } from "../../../settings/region/region";
import { kindLabel } from "../../../shared/provenance/origin-model";
import type { MatchCounts, MatchRead } from "../../../shared/provenance/match-model";
import { shareOfBasis } from "../../../shared/provenance/origin-model";
import { isSubmitted, stateLine, type Facts } from "../../n06/model";
import { atEdge, measuredLine, type ThresholdRow } from "../../n10/model";
import { n10Messages as n10 } from "../../n10/messages.hr";
import { reviewMessages as t } from "./messages.hr";

export {  type TabId, DEFAULT_TAB,  tabOf, reviewPath } from "../../../shared/work-review/tabs";

export const WORK_TYPES = {
  short_paper: "Kratki rad",
  essay: "Esej",
  seminar_paper: "Seminarski rad",
  bachelor_thesis: "Završni rad",
  master_thesis: "Diplomski rad",
  specialist_thesis: "Specijalistički rad",
  doctoral_thesis: "Doktorski rad",
} as const;
export type WorkType = keyof typeof WORK_TYPES;

/** The assignment around the work, from teacher.courses.get; null when that read failed or does not list it. */
export type Context = {
  readonly course: string;
  readonly title: string;
  readonly workType: WorkType;
  readonly dueAt: string;
};

/** teacher.assignment-grade.get: eligible, a practice assignment (409), or not known. */
export type Grade = "eligible" | "practice" | "unknown";

export type Header = {
  readonly facts: Facts; readonly context: Context | null; readonly grade: Grade;
  /** The work is submitted and its receipt opens with the students' names; the review opens without it. */
  readonly withheld?: true;
};

/** „Kolegij A, zadatak „Naslov”, probni zadatak”. */
export function contextLine(h: Header): string {
  const parts = h.context === null ? [t.courseUnavailable, t.titleUnavailable] : [h.context.course, t.task(h.context.title)];
  return [...parts, ...(h.grade === "practice" ? [t.practice] : [])].join(", ");
}

/** „Student A, Seminarski rad „Naslov””, or „Student A, Rad” without the assignment. */
export function headingOf(h: Header): string {
  // ARH-S8c: a name that is not shown is not missing, so the heading names the work alone.
  if (h.withheld === true) return h.context === null ? t.workKind : t.headingOfWork(WORK_TYPES[h.context.workType], h.context.title);
  const student = h.facts.studentName ?? t.noName;
  return h.context === null ? t.heading(student, t.workKind, null) : t.heading(student, WORK_TYPES[h.context.workType], h.context.title);
}

/** The N-06 state line, with the deadline of the assignment when the receipt does not already name it. */
export function stateOf(h: Header, stamp: Stamp = DEFAULT_STAMP): string {
  const due = h.context === null ? t.dueUnavailable : t.due(stamp.deadline(h.context.dueAt));
  if (h.withheld === true) return t.stateWithheld(h.facts.state === "nakon_roka", due);
  const line = stateLine(h.facts, stamp);
  if (h.facts.receipt !== null && isSubmitted(h.facts)) return line;
  return `${line}, ${due}`;
}

/** PG-10: the grade stays in Merlin and Studomat; a practice assignment is not graded or exported. */
export function gradeNote(grade: Grade): { readonly strong: string; readonly note: string } {
  return grade === "practice" ? { strong: t.gradePractice, note: t.gradePracticeNote } : { strong: t.gradeExternal, note: t.gradeExternalNote };
}

/** „Natrag na zadatak” goes to the submissions of the assignment (N-04/PIL-D2), not only to the course list. */
export const taskPath = (assignmentId: string): string => `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/predaje`;

// ---- PG-4: one part of the summary; "not given" is not an error ----

/**
 * One part of the summary. `notGiven`: the server does not give this part for this work (404, 403); a retry
 * cannot help, so there is no button. `error`: the read failed (503, network); the part says so and offers a retry.
 */
export type Part<T> =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly value: T }
  | { readonly kind: "notGiven" }
  | { readonly kind: "error" }
  | { readonly kind: "signedOut" };

export type Outcome<T> = { readonly kind: "ok"; readonly value: T } | { readonly kind: "notFound" | "unavailable" | "signedOut" };

export function partOf<T>(outcome: Outcome<T>): Part<T> {
  switch (outcome.kind) {
    case "ok": return { kind: "ready", value: outcome.value };
    case "notFound": return { kind: "notGiven" };
    case "signedOut": return { kind: "signedOut" };
    default: return { kind: "error" };
  }
}

/** The match read of the provenance map as a part: "none" is a ready answer with no finding. */
export function matchPart(read: MatchRead): Part<{ readonly percent: number; readonly findings: number; readonly conversations: number; readonly counts?: MatchCounts }> {
  switch (read.kind) {
    case "none": return { kind: "ready", value: { percent: 0, findings: 0, conversations: 0 } };
    case "ready": return { kind: "ready", value: {
      percent: read.percent, findings: read.findings.length,
      conversations: new Set(read.findings.map((f) => f.conversationId)).size,
      ...(read.counts === undefined ? {} : { counts: read.counts }),
    } };
    case "notFound": return { kind: "notGiven" };
    case "signedOut": return { kind: "signedOut" };
    default: return { kind: "error" };
  }
}

/**
 * „Udio teksta koji se podudara: 4 % svih zabilježenih unosa u radu, 120 od 3 000 znakova, nije dokaz autorstva”;
 * the counts only when the answer has them (NF-NAS-6B); null without a share.
 */
export function matchShareLine(percent: number, counts?: MatchCounts): string | null {
  if (percent <= 0) return null;
  return `${t.matchShare(shareOfBasis({ percent, codePoints: counts?.characters ?? 1 }, counts?.basis))}, ${t.notProof}`;
}

/**
 * „Uvezeno iz datoteke: za pregled, izmjereno 24 % prema pravilu 20 %, nije dokaz autorstva”, in the closed order of
 * the server rows; X and Y only when the server sends them (NF-NAS-6B).
 */
export const ruleLines = (rows: readonly ThresholdRow[]): readonly string[] =>
  rows.map((row) => {
    const measured = measuredLine(row);
    return `${kindLabel(row.origin)}: ${t.ruleState[row.state]}${measured === null ? "" : `, ${measured}`}${atEdge(row) ? `. ${n10.rulesAtEdge}` : ""}`;
  });
