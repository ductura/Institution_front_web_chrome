// NTE-PRD-1: what the filters of "Predaje" need beside the list of submissions: who has not submitted
// (teacher.assignment-overview.get) and which works are graded (teacher.course-students.get). Reads through
// src/client only; a failed read is null, never an empty list.
import { readTeacherCourses } from "../../../../../../../src/components/index.ts";
import type { createApi } from "../../../../../../../src/client/api";
import { readAssignmentOverview } from "../../../../../../../src/client/teacher-reads";

type Call = ReturnType<typeof createApi>;
export type Task = { readonly title: string; readonly course: string; readonly courseId: string; readonly dueAt: string };
export type FilterFacts = {
  /** The assignment and its course; absent when not read. */
  readonly task?: Task;
  /** studentIds without a submission; null when not read. */
  readonly missing: readonly string[] | null;
  /** documentIds with a grade; null when not read. */
  readonly graded: ReadonlySet<string> | null;
};
export type ReadFacts = (assignmentId: string) => Promise<FilterFacts>;

async function missingOf(call: Call, assignmentId: string): Promise<FilterFacts["missing"]> {
  const overview = await readAssignmentOverview(call, assignmentId);
  return overview.kind === "ready" ? overview.rows.filter((r) => !r.submitted).map((r) => r.studentId) : null;
}

type Course = Extract<Awaited<ReturnType<typeof readTeacherCourses>>, { kind: "ready" }>["courses"][number];

async function courseOf(call: Call, assignmentId: string): Promise<Course | undefined> {
  const courses = await readTeacherCourses(call);
  return courses.kind === "ready" ? courses.courses.find((c) => c.assignments.some((a) => a.id === assignmentId)) : undefined;
}

async function gradedOf(call: Call, assignmentId: string, course: Course | undefined): Promise<FilterFacts["graded"]> {
  if (course === undefined) return null;
  const answer = await call("teacher.course-students.get", { params: { courseId: course.id }, query: undefined, body: undefined }).catch(() => null);
  if (!answer?.ok) return null;
  return new Set(answer.body.students.flatMap((s) => s.assignments
    .filter((w) => w.assignmentId === assignmentId && w.graded && w.documentId !== null).map((w) => w.documentId!)));
}

export const factsReader = (call: Call): ReadFacts => async (assignmentId) => {
  const course = await courseOf(call, assignmentId).catch(() => undefined);
  const [missing, graded] = await Promise.all([
    missingOf(call, assignmentId).catch(() => null), gradedOf(call, assignmentId, course).catch(() => null),
  ]);
  const found = course?.assignments.find((a) => a.id === assignmentId);
  return { missing, graded, ...(course && found ? { task: { title: found.title, course: course.name, courseId: course.id, dueAt: found.dueAt } } : {}) };
};
