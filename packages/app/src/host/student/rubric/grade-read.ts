// NF-N-OCJENA-WEB: the one read of the student's grade card, through the contract only (student.work-grade.get).
// Before publication the server answers with no grade and the card shows nothing. A refusal is never an empty answer.
import type { createApi } from "@/client/api";

type Api = ReturnType<typeof createApi>;
export type GradeValue = "1" | "2" | "3" | "4" | "5" | "pass" | "fail";
export type Points = { readonly value: number; readonly max: number };
export interface PublishedGrade {
  readonly id: string; readonly grade: GradeValue; readonly previousGrade: GradeValue | null; readonly reason: string | null;
  readonly publishedAt: string; readonly points: Points | null;
}
/** What the list of works says of it (student-work.works.get). */
export type ListedGrade = Pick<PublishedGrade, "grade" | "points" | "publishedAt">;
export type GradeRead =
  | { readonly kind: "ready"; readonly grade: PublishedGrade; readonly history: readonly PublishedGrade[] }
  | { readonly kind: "none" } | { readonly kind: "notFound" } | { readonly kind: "signedOut" } | { readonly kind: "unavailable" };

type Row = { id: string; grade: GradeValue; previousGrade: GradeValue | null; reason: string | null; publishedAt: string; points?: Points | null };
const row = (r: Row): PublishedGrade => ({ id: r.id, grade: r.grade, previousGrade: r.previousGrade, reason: r.reason, publishedAt: r.publishedAt, points: r.points ?? null });

/** Newest first by the time of publication; never by grade. */
export const newestFirst = (rows: readonly PublishedGrade[]): PublishedGrade[] =>
  [...rows].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id));

export async function readGrade(call: Api, documentId: string): Promise<GradeRead> {
  let r;
  try {
    r = await call("student.work-grade.get", { params: { documentId }, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  if (r.ok) return r.body.grade === null ? { kind: "none" } : { kind: "ready", grade: row(r.body.grade), history: newestFirst(r.body.history.map(row)) };
  if (r.status === 401) return { kind: "signedOut" };
  return r.status === 404 ? { kind: "notFound" } : { kind: "unavailable" };
}
