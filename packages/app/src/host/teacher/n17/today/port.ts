// NTE-PLO-1 "Što danas": what waits for the teacher across the courses. Reads only through src/client;
// a part that fails is said as missing, never counted as nothing. No names from a read that hides them.
import { readTeacherCourses } from "../../../../../../../src/components/index.ts";
import type { createApi } from "../../../../../../../src/client/api";
import { readDeadlineRequests } from "../../../../../../../src/client/deadline-requests";
import { readMentorshipRequests } from "../../../../../../../src/client/mentorship-requests";
import { readConversations } from "../../../../../../../src/client/messages";
import { readAssignmentOverview } from "../../../../../../../src/client/teacher-reads";
import { askWithheld } from "../../../../../../../src/client/withheld-reads";
import { withWorkCodes } from "../../anonymous-grading/names";

type Call = ReturnType<typeof createApi>;
export type TodayScope = { readonly course: string | null; readonly task: string | null };
export type Work = {
  readonly documentId: string; readonly assignment: string; readonly course: string;
  readonly name: string | null; readonly requestedMinute: string | null; readonly late: boolean | null;
};
export type Request = {
  readonly id: string; readonly assignmentId: string; readonly assignment: string; readonly name: string | null;
  readonly proposedAt: string; readonly createdAt: string;
};
export type Mentorship = { readonly id: string; readonly name: string | null; readonly requestedAt: string };
export type Question = { readonly id: string; readonly title: string | null; readonly unread: number };
export type Upcoming = { readonly id: string; readonly title: string; readonly course: string; readonly dueAt: string };
export type CourseCount = { readonly id: string; readonly name: string; readonly submitted: number; readonly total: number };
export type TodayRead =
  | { readonly kind: "signedOut" } | { readonly kind: "unavailable" }
  | {
    readonly kind: "ready"; readonly partial: boolean; readonly works: readonly Work[]; readonly requests: readonly Request[];
    readonly mentorships: readonly Mentorship[]; readonly questions: readonly Question[];
    readonly upcoming: readonly Upcoming[]; readonly courses: readonly CourseCount[];
  };
export type TodayPort = { read(): Promise<TodayRead> };

/** Oldest first; a withheld time goes last. */
const oldest = (a: string | null, b: string | null) => (a ?? "~").localeCompare(b ?? "~");

export function todayPort(scope: TodayScope, client: () => Call): TodayPort {
  return {
    async read(): Promise<TodayRead> {
      const call = client();
      const courses = await readTeacherCourses(call);
      if (courses.kind === "signedOut") return { kind: "signedOut" };
      if (courses.kind !== "ready") return { kind: "unavailable" };
      let partial = false;
      const miss = () => { partial = true; };
      const works: Work[] = [];
      const requests: Request[] = [];
      const counts: CourseCount[] = [];
      const chosen = courses.courses.filter((c) => scope.course === null || c.id === scope.course);

      await Promise.all(chosen.map(async (course) => {
        const tasks = course.assignments.filter((a) => scope.task === null || a.id === scope.task);
        if (tasks.length === 0) return;
        const students = await call("teacher.course-students.get", { params: { courseId: course.id }, query: undefined, body: undefined }).catch(() => null);
        const graded = students?.ok
          ? new Set(students.body.students.flatMap((s) => s.assignments.filter((w) => w.graded).map((w) => w.documentId)))
          : null;
        if (graded === null) miss();
        let submitted = 0, total = 0, counted = true;
        await Promise.all(tasks.map(async (a) => {
          const [answer, asked] = await Promise.all([
            askWithheld("teacher.submissions.get", { params: { assignmentId: a.id }, query: undefined, body: undefined }, call).catch(() => null),
            readDeadlineRequests(call, a.id),
          ]);
          if (!answer?.result.ok) { miss(); counted = false; }
          else {
            total += answer.result.body.submissions.length;
            submitted += answer.result.body.submissions.filter((s) => s.submitted !== false).length;
          }
          if (asked.kind !== "ready") miss();
          // Without the grades no work is offered as waiting: a graded one must not come back as new.
          const waiting = answer?.result.ok && graded !== null
            ? answer.result.body.submissions.filter((s) => s.submitted !== false && s.documentId !== null && !graded.has(s.documentId)) : [];
          const pending = asked.kind === "ready" ? asked.requests.filter((r) => r.state === "pending") : [];
          if (waiting.length === 0 && pending.length === 0) return;
          const overview = await readAssignmentOverview(call, a.id);
          if (overview.kind !== "ready") miss();
          const rows = overview.kind === "ready" ? await withWorkCodes(call, a.id, overview.rows) : [];
          const nameOf = new Map(rows.map((r) => [r.studentId, r.name]));
          for (const s of waiting) {
            works.push({
              documentId: s.documentId!, assignment: a.title, course: course.name, name: nameOf.get(s.studentId) ?? null,
              requestedMinute: s.requestedMinute ?? null, late: s.afterDeadline ?? null,
            });
          }
          for (const r of pending) {
            requests.push({ id: r.id, assignmentId: a.id, assignment: a.title, name: nameOf.get(r.studentId) ?? null, proposedAt: r.proposedAt, createdAt: r.createdAt });
          }
        }));
        // A course with an unread assignment says no count rather than a smaller one.
        if (counted && total > 0) counts.push({ id: course.id, name: course.name, submitted, total });
      }));

      const [mentorships, conversations] = await Promise.all([readMentorshipRequests(call), readConversations(call)]);
      if (mentorships.kind !== "ready") miss();
      if (conversations.kind !== "ok") miss();
      return {
        kind: "ready", partial,
        works: works.sort((a, b) => oldest(a.requestedMinute, b.requestedMinute)),
        requests: requests.sort((a, b) => oldest(a.createdAt, b.createdAt)),
        mentorships: mentorships.kind === "ready"
          ? mentorships.requests.map((m) => ({ id: m.requestId, name: m.studentName, requestedAt: m.requestedAt }))
            .sort((a, b) => oldest(a.requestedAt, b.requestedAt))
          : [],
        questions: conversations.kind === "ok"
          ? conversations.page.conversations.filter((c) => c.unreadCount > 0)
            .map((c) => ({ id: c.conversationId, title: c.title, unread: c.unreadCount }))
          : [],
        upcoming: chosen.flatMap((c) => c.assignments.filter((a) => (scope.task === null || a.id === scope.task) && Date.parse(a.dueAt) > Date.now())
          .map((a) => ({ id: a.id, title: a.title, course: c.name, dueAt: a.dueAt })))
          .sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 3),
        courses: counts.sort((a, b) => a.name.localeCompare(b.name, "hr")),
      };
    },
  };
}
