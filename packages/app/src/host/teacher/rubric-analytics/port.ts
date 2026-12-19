// NTE-NOV-3: the routes "Analitika rubrike" reads, through the shared client (no direct network calls). The roster
// (teacher.course-students.get) names the submitted works of the assignment and their groups; the rubric and each
// work's marks come from the routes the teacher's work page already uses. Nothing is written.
import type { createApi } from "@/client/api";

import type { Rubric, RubricCriterion } from "../rubric/rubric-model";
import type { AnalyticsWork, WorkMarks } from "./model";

export type Call = ReturnType<typeof createApi>;
export type AnalyticsRead =
  | { readonly kind: "ready"; readonly title: string | null; readonly rubricVersion: number; readonly rubric: Rubric; readonly works: readonly AnalyticsWork[] }
  /** The assignment has no rubric (version 0 or no criteria): there is nothing to count. */
  | { readonly kind: "noRubric"; readonly title: string | null }
  | { readonly kind: "notFound" }
  | { readonly kind: "signedOut" | "notTeacher" | "unavailable" };

/** How many marks reads run at once, so a course of a hundred works does not open a hundred requests together. */
export const PARALLEL = 6;
const none = { query: undefined, body: undefined } as const;

async function marksOf(call: Call, documentId: string): Promise<WorkMarks> {
  try {
    const r = await call("teacher.work-rubric.get", { params: { documentId }, ...none });
    if (!r.ok) return { kind: "unread" };
    return { kind: "marks", rubricVersion: r.body.rubricVersion, marks: r.body.marks.map((m) => ({ criterionId: m.criterionId, level: m.level })) };
  } catch {
    return { kind: "unread" };
  }
}

/** Runs `job` over `items`, at most `limit` at a time; results keep the items' order. */
export async function pooled<T, R>(items: readonly T[], limit: number, job: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await job(items[i]!); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export async function readRubricAnalytics(call: Call, courseId: string, assignmentId: string): Promise<AnalyticsRead> {
  try {
    const [roster, rubric] = await Promise.all([
      call("teacher.course-students.get", { params: { courseId }, ...none }),
      call("teacher.assignment-rubric.get", { params: { assignmentId }, ...none }),
    ]);
    if (!roster.ok) return { kind: roster.status === 401 ? "signedOut" : roster.status === 403 ? "notTeacher" : "unavailable" };
    if (!rubric.ok) return rubric.status === 404 ? { kind: "notFound" } : { kind: rubric.status === 401 ? "signedOut" : "unavailable" };
    const id = assignmentId.toLowerCase();
    const works = roster.body.students.flatMap((s) => s.assignments
      .filter((a) => a.assignmentId.toLowerCase() === id)
      .map((a) => ({ group: s.groupName, title: a.title ?? null, documentId: a.workState === "submitted" ? a.documentId : null })));
    // An assignment the roster does not list is not this course's: the same answer as a foreign one.
    if (works.length === 0) return { kind: "notFound" };
    const title = works.find((w) => w.title !== null)?.title ?? null;
    if (rubric.body.version === 0 || rubric.body.criteria.length === 0) return { kind: "noRubric", title };
    const criteria: RubricCriterion[] = [];
    for (const c of rubric.body.criteria) {
      const [a, b, d] = c.levels;
      if (a === undefined || b === undefined || d === undefined || c.levels.length !== 3) return { kind: "unavailable" };
      criteria.push({ id: c.id, title: c.title, levels: [a, b, d] });
    }
    const submitted = works.filter((w): w is typeof w & { documentId: string } => w.documentId !== null);
    const marks = await pooled(submitted, PARALLEL, (w) => marksOf(call, w.documentId));
    return { kind: "ready", title, rubricVersion: rubric.body.version, rubric: criteria, works: submitted.map((w, i) => ({ group: w.group, marks: marks[i]! })) };
  } catch {
    return { kind: "unavailable" };
  }
}
