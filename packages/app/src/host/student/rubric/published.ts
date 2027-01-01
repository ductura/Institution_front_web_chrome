// What the teacher has published on a submitted work: the grade, or the explanation while there is no grade.
// Both reads answer the student with published records only, so a grade that is still a draft is never hinted at.
import type { createApi } from "@/client/api";

import { consultHr } from "../../editor/work/consult/messages.hr";
import { readPublishedAssessment } from "./assessment";
import { readGrade, type ListedGrade } from "./grade-read";
import { studentGradeHr } from "./messages.hr";

export type Published = {
  readonly kind: "grade" | "explanation";
  readonly publishedAt: string;
  /** The grade in words, with its points; null while only the explanation is published. */
  readonly grade: string | null;
};
export type PublishedRead = { readonly kind: "ready"; readonly published: Published | null } | { readonly kind: "signedOut" | "unavailable" };

export const PUBLISHED_TITLE = { grade: "Ocjena je objavljena", explanation: "Obrazloženje je objavljeno" } as const;
export const READ_EXPLANATION = "Pročitaj obrazloženje";
/** Says nothing of whether there is a grade. */
export const PUBLISHED_UNREAD = "Trenutačno nije moguće provjeriti je li ocjena objavljena.";
/** In the address of the submitted work: open what the teacher published at once. */
export const PUBLISHED_QUERY = "ocjena";

const gradeText = (g: ListedGrade): string =>
  [studentGradeHr.gradeNames[g.grade] ?? g.grade, ...(g.points ? [studentGradeHr.points(g.points.value, g.points.max)] : [])].join(", ");

/**
 * `since` is the time of the submission in force: what was published before it belongs to an earlier round.
 * `listed` is the grade the list of works already said (null: none is published); without it the grade is read on its own.
 */
export async function readPublished(call: ReturnType<typeof createApi>, documentId: string, since?: string, listed?: ListedGrade | null): Promise<PublishedRead> {
  const current = (at: string) => since === undefined || !(Date.parse(at) < Date.parse(since));
  const grade = listed === undefined ? await readGrade(call, documentId) : listed === null ? { kind: "none" as const } : { kind: "ready" as const, grade: listed };
  if (grade.kind === "signedOut" || grade.kind === "unavailable") return { kind: grade.kind };
  if (grade.kind === "ready" && current(grade.grade.publishedAt)) {
    return { kind: "ready", published: { kind: "grade", publishedAt: grade.grade.publishedAt, grade: gradeText(grade.grade) } };
  }
  // The names of the criteria are not shown from this read, so their language does not matter.
  const said = await readPublishedAssessment(call, documentId, consultHr.criteria);
  if (said.kind === "signedOut" || said.kind === "unavailable") return { kind: said.kind };
  return { kind: "ready", published: said.kind === "ready" && current(said.publishedAt) ? { kind: "explanation", publishedAt: said.publishedAt, grade: null } : null };
}
