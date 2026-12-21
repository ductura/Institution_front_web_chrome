import type { RememberedFrame } from "../../../../../../src/components/editor/offline-open";
import type { ApiResult } from "../../../../../../src/client/api";
import { withMentored } from "../../../../../../src/components/student/mentored-assignments";

/**
 * Decide before combining the lists. A failed membership request can otherwise
 * hide the fact that the other list did answer. A partial read can require a
 * notice or a retry, but it never replaces current facts with an old draft.
 */
export function frameSource(
  assignmentId: string,
  courses: ApiResult<"student.assignments.get">,
  mentored: ApiResult<"student.mentored-assignments.get">,
  work: ApiResult<"student.assignment-work.get">,
) {
  const offline = [courses, mentored, work].every((r) => !r.ok && r.status === 0 && r.code !== "client_rejected");
  // Keep the optional mentored route's legacy 404 semantics. Preserve a
  // refusal over a failed course read, but give session expiry priority.
  const assignments = !mentored.ok && (mentored.status === 401 || (mentored.status === 403 && courses.status !== 401))
    ? { ok: false, status: mentored.status } as const
    : withMentored(courses, mentored);
  const requiresNotice = (row: { id: string; noticeFirst: boolean }) => row.id.toLowerCase() === assignmentId && row.noticeFirst;
  const notice = (courses.ok && courses.body.courses.some((course) => course.assignments.some(requiresNotice)))
    || (mentored.ok && mentored.body.assignments.some(requiresNotice));
  const submitted = work.ok && work.body.assignments.some((row) => row.assignmentId === assignmentId && row.workState === "submitted");
  return { assignments, offline, notice, submitted };
}

// Storage also supports older, partial frames for the offline work list.
// Only promote a complete frame to the editor. Keep extra layout fields intact.
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type CachedAssignment = {
  id: string; title: string; dueAt: string; noticeFirst: boolean; workType?: string; extendedDueAt?: string | null;
};

function assignment(value: unknown): value is CachedAssignment {
  return record(value) && typeof value.id === "string" && typeof value.title === "string"
    && typeof value.dueAt === "string" && typeof value.noticeFirst === "boolean"
    && (value.workType === undefined || typeof value.workType === "string")
    && (value.extendedDueAt == null || typeof value.extendedDueAt === "string");
}

function course(value: unknown): value is { name: string; assignments: CachedAssignment[] } {
  return record(value) && typeof value.name === "string"
    && Array.isArray(value.assignments) && value.assignments.every(assignment);
}

function workRow(value: unknown): value is { assignmentId: string; workState: string } {
  return record(value) && typeof value.assignmentId === "string" && typeof value.workState === "string";
}

export function editorFrame(frame: RememberedFrame | null) {
  if (frame === null) return null;
  const { courses } = frame.assignments;
  const { assignments } = frame.work;
  if (!courses.every(course) || !assignments.every(workRow)) return null;
  return { assignments: { courses }, work: { assignments } };
}
