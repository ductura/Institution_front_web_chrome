import type { createApi } from "../../../../../../src/client/api";
import type { MigrationOperations } from "../../../../../../src/client/migration-contract-types.generated";
import { MENTORED_GROUP_ID, withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments";
import { readMyAssignments, type MyCourse } from "../read/assignments";

type Api = ReturnType<typeof createApi>;
type OwnerBody = MigrationOperations["student.my-assignments.get"]["success"]["body"];
export type OwnerAssignment = OwnerBody["assignments"][number];
export type HomeWorkState = OwnerAssignment["workState"];

type Failure = { kind: "signedOut" } | { kind: "denied" } | { kind: "unavailable" };
export type HomeAssignmentsRead = Failure | {
  kind: "ready";
  courses: MyCourse[];
  ownerByAssignment: ReadonlyMap<string, OwnerAssignment>;
  states: ReadonlyMap<string, HomeWorkState>;
};

const NONE = { params: undefined, query: undefined, body: undefined } as const;
const unavailable = { ok: false, status: 0 } as const;

export async function readHomeAssignments(call: Api): Promise<HomeAssignmentsRead> {
  const [legacy, owner] = await Promise.all([
    readMyAssignments(withMentoredAssignments(call)),
    call("student.my-assignments.get", NONE).catch(() => unavailable),
  ]);
  if (legacy.kind === "signedOut" || (!owner.ok && owner.status === 401)) return { kind: "signedOut" };
  if (legacy.kind === "denied" || (!owner.ok && owner.status === 403)) return { kind: "denied" };
  if (legacy.kind !== "ready" || !owner.ok) return { kind: "unavailable" };

  const matchingMetadata = new Map(legacy.courses.filter((course) => course.id !== MENTORED_GROUP_ID)
    .map((course) => [course.id, new Map(course.assignments.map((assignment) => [assignment.id, assignment]))]));
  const ownerByAssignment = new Map<string, OwnerAssignment>();
  const states = new Map<string, HomeWorkState>();
  const courses = new Map<string, MyCourse>();

  // Only the owner list decides which course assignments are shown. The older
  // read still provides the notice and deadline history for the same course and id.
  for (const assignment of owner.body.assignments) {
    const { assignmentId, title, courseId, courseName, dueAt, workState } = assignment;
    if (ownerByAssignment.has(assignmentId)) return { kind: "unavailable" };
    ownerByAssignment.set(assignmentId, assignment);
    states.set(assignmentId, workState);
    const course = courses.get(courseId) ?? { id: courseId, name: courseName, assignments: [] };
    const metadata = matchingMetadata.get(courseId)?.get(assignmentId);
    course.assignments.push({
      ...metadata,
      id: assignmentId,
      title,
      dueAt: metadata?.dueAt ?? dueAt,
      noticeFirst: metadata?.noticeFirst ?? false,
      extendedDueAt: metadata?.extendedDueAt === dueAt ? dueAt : null,
    });
    courses.set(courseId, course);
  }
  for (const course of legacy.courses) {
    if (course.id !== MENTORED_GROUP_ID && course.assignments.length === 0 && !courses.has(course.id)) {
      courses.set(course.id, course);
    }
  }

  const mentor = legacy.courses.find(({ id }) => id === MENTORED_GROUP_ID);
  if (mentor) {
    const ids = new Set<string>();
    const assignments = mentor.assignments.filter(({ id }) => {
      if (ownerByAssignment.has(id) || ids.has(id)) return false;
      ids.add(id);
      return true;
    });
    if (ids.size > 0) {
      const mentored = await call("student.assignment-work.get", NONE).catch(() => unavailable);
      if (!mentored.ok && mentored.status === 401) return { kind: "signedOut" };
      if (!mentored.ok && mentored.status === 403) return { kind: "denied" };
      if (mentored.ok) {
        for (const { assignmentId, workState } of mentored.body.assignments) {
          if (ids.has(assignmentId)) states.set(assignmentId, workState);
        }
      }
      courses.set(mentor.id, { ...mentor, assignments });
    }
  }

  return { kind: "ready", courses: [...courses.values()], ownerByAssignment, states };
}
