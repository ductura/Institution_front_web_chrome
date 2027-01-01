// NTE-PRD-1: what the filters of "Predaje" need beside the list of submissions: who has not submitted
// (teacher.assignment-overview.get) and where each work stands in grading (teacher.course-work-grades.get, and
// teacher.course-students.get while the names are hidden). Reads through src/client only; a failed read is null, never an empty list.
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
  /** documentIds with a published grade (with any grade while the names are hidden); null when not read. */
  readonly graded: ReadonlySet<string> | null;
  /** documentIds whose latest grade is not published; absent when the states cannot be told apart. */
  readonly drafts?: ReadonlySet<string>;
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

type Grades = Pick<FilterFacts, "graded" | "drafts">;

/** While the names are hidden the course's grades leave the assignment out, so only "has a grade" is known. */
async function hiddenGradedOf(call: Call, assignmentId: string, courseId: string): Promise<Grades> {
  const answer = await call("teacher.course-students.get", { params: { courseId }, query: undefined, body: undefined });
  if (!answer.ok) return { graded: null };
  return { graded: new Set(answer.body.students.flatMap((s) => s.assignments
    .filter((w) => w.assignmentId === assignmentId && w.graded && w.documentId !== null).map((w) => w.documentId!))) };
}

async function gradesOf(call: Call, assignmentId: string, course: Course | undefined): Promise<Grades> {
  if (course === undefined) return { graded: null };
  const answer = await call("teacher.course-work-grades.get", { params: { courseId: course.id }, query: undefined, body: undefined });
  if (!answer.ok) return { graded: null };
  if (answer.body.anonymousAssignmentIds.includes(assignmentId)) return hiddenGradedOf(call, assignmentId, course.id);
  const rows = answer.body.grades.filter((g) => g.assignmentId === assignmentId);
  const ids = (published: boolean) => new Set(rows.filter((g) => g.published === published).map((g) => g.documentId));
  return { graded: ids(true), drafts: ids(false) };
}

export const factsReader = (call: Call): ReadFacts => async (assignmentId) => {
  const course = await courseOf(call, assignmentId).catch(() => undefined);
  const [missing, grades] = await Promise.all([
    missingOf(call, assignmentId).catch(() => null), gradesOf(call, assignmentId, course).catch((): Grades => ({ graded: null })),
  ]);
  const found = course?.assignments.find((a) => a.id === assignmentId);
  return { missing, ...grades, ...(course && found ? { task: { title: found.title, course: course.name, courseId: course.id, dueAt: found.dueAt } } : {}) };
};
