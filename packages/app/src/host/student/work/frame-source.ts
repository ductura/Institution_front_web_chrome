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
