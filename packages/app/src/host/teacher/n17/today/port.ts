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
  readonly documentId: string; readonly assignment: string; readonly course: string; readonly courseId?:string;
  readonly name: string | null; readonly requestedMinute: string | null; readonly late: boolean | null; readonly gradeDraft?: boolean;
};
export type Request = {
  readonly id: string; readonly assignmentId: string; readonly assignment: string; readonly name: string | null;
  readonly proposedAt: string; readonly createdAt: string;
};
export type Mentorship = { readonly id: string; readonly name: string | null; readonly requestedAt: string };
export type Question = { readonly id: string; readonly title: string | null; readonly unread: number; readonly work?: boolean; readonly since?: string | null };
export type Upcoming = { readonly id: string; readonly title: string; readonly course: string; readonly dueAt: string };
export type CourseCount = { readonly id: string; readonly name: string; readonly submitted: number; readonly total: number };
/** Who has not submitted one assignment whose deadline has passed; a withheld name is `null`. */
export type Missing = { readonly assignmentId: string; readonly assignment: string; readonly course: string; readonly names: readonly (string | null)[] };
export type TodayRead =
  | { readonly kind: "signedOut" } | { readonly kind: "unavailable" }
  | {
    readonly kind: "ready"; readonly tasks?: readonly {id:string;label:string}[]; readonly partial: boolean; readonly works: readonly Work[]; readonly requests: readonly Request[];
    readonly mentorships: readonly Mentorship[]; readonly questions: readonly Question[];
    readonly upcoming: readonly Upcoming[]; readonly courses: readonly CourseCount[]; readonly missing: readonly Missing[];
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
      const open: { assignmentId: string; assignment: string; course: string; dueAt: string; studentIds: readonly string[] }[] = [];
      const collect = (course: string, a: { id: string; title: string; dueAt: string }, rows: readonly { studentId: string; submitted?: boolean }[]) => {
        const studentIds = rows.filter((r) => r.submitted === false).map((r) => r.studentId);
        if (studentIds.length > 0 && Date.parse(a.dueAt) < Date.now()) open.push({ assignmentId: a.id, assignment: a.title, course, dueAt: a.dueAt, studentIds });
      };
      const chosen = courses.courses.filter((c) => scope.course === null || c.id === scope.course);

      // Never reconstruct withheld names or times from a course roster when v2 is available.
      const summary = await call("teacher.pending-summary-second.get", { params: undefined, query: undefined, body: undefined }).catch(() => null);
      if (summary?.status === 401) return { kind: "signedOut" };
      if (summary?.status === 403) return { kind: "unavailable" };
      const pending = summary?.ok ? summary.body : null;
      const name = (person: { givenName: string; familyName: string } | null) =>
        person ? person.givenName + " " + person.familyName : null;
      const byAssignment = new Map(chosen.flatMap(c => c.assignments
        .filter(a => scope.task === null || a.id === scope.task).map(a => [a.id,c] as const)));
      const included = (id: string) => (scope.course === null && scope.task === null) || byAssignment.has(id);
      if (pending) {
        if (Object.values(pending).some(group => group.total > group.items.length)) miss();
        for (const w of pending.works.items) {
          if (!included(w.assignmentId)) continue;
          const course = byAssignment.get(w.assignmentId);
          works.push({ documentId: w.documentId, assignment: w.title, course: w.courseName ?? course?.name ?? "Bez kolegija",
            ...(course ? {courseId: course.id} : {}), name: name(w.student), requestedMinute: w.submittedAt,
            late: w.afterDeadline, gradeDraft: w.gradeDraft });
        }
        for (const r of pending.deadlineRequests.items) {
          if (included(r.assignmentId)) requests.push({ id: r.requestId, assignmentId: r.assignmentId,
            assignment: r.title, name: name(r.student), proposedAt: r.proposedAt, createdAt: r.requestedAt });
        }
        // Keep the submitted/total counters, without retrieving students' identities for the queue.
        await Promise.all(chosen.map(async course => {
          const tasks = course.assignments.filter(a => included(a.id));
          const totals = await Promise.all(tasks.map(a =>
            askWithheld("teacher.submissions.get", {params:{assignmentId:a.id}, query:undefined, body:undefined},call).catch(() => null)));
          totals.forEach((t, i) => { if (t?.result.ok) collect(course.name, tasks[i]!, t.result.body.submissions); });
          if (totals.some(t => !t?.result.ok)) { miss(); return; }
          const rows = totals.flatMap(t => t?.result.ok ? t.result.body.submissions.map(r => r.submitted !== false) : []);
          if (rows.length) counts.push({id:course.id,name:course.name,submitted:rows.filter(Boolean).length,total:rows.length});
        }));
      } else {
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
              collect(course.name, a, answer.result.body.submissions);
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
                documentId: s.documentId!, assignment: a.title, course: course.name, courseId:course.id, name: nameOf.get(s.studentId) ?? null,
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

      }
      // Names come from the overview of the teacher's own assignment; if it cannot be read, only the number is said.
      const missing = await Promise.all(open.sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map(async (m): Promise<Missing> => {
        const overview = await readAssignmentOverview(call, m.assignmentId);
        if (overview.kind !== "ready") miss();
        const rows = overview.kind === "ready" ? await withWorkCodes(call, m.assignmentId, overview.rows) : [];
        const gone = new Set(m.studentIds);
        const named = rows.filter((r) => gone.has(r.studentId)).map((r) => r.name);
        return { assignmentId: m.assignmentId, assignment: m.assignment, course: m.course,
          names: [...named, ...Array<null>(Math.max(0, gone.size - named.length)).fill(null)] };
      }));
      const [mentorships, conversations] = await Promise.all([pending ? null : readMentorshipRequests(call), readConversations(call)]);
      if (mentorships && mentorships.kind !== "ready") miss();
      if (conversations.kind !== "ok") miss();
      return {
        kind: "ready", partial,
        tasks: chosen.flatMap(c => c.assignments.filter(a => scope.task === null || a.id === scope.task).map(a => ({id:a.id,label:c.name + ", " + a.title}))),
        works: works.sort((a, b) => oldest(a.requestedMinute, b.requestedMinute)),
        requests: requests.sort((a, b) => oldest(a.createdAt, b.createdAt)),
        mentorships: pending ? pending.mentorshipRequests.items.map(m => ({ id: m.requestId, name: name(m.student), requestedAt: m.requestedAt }))
          .sort((a,b) => oldest(a.requestedAt,b.requestedAt)) : mentorships?.kind === "ready"
          ? mentorships.requests.map((m) => ({ id: m.requestId, name: m.studentName, requestedAt: m.requestedAt }))
            .sort((a, b) => oldest(a.requestedAt, b.requestedAt))
          : [],
        questions: [
          ...(pending?.questions.items.filter(q => included(q.assignmentId)).map(q => ({
            id: q.documentId, title: q.title, work: true, since: q.waitingSince, unread: 0,
          })) ?? []),
          ...conversations.kind === "ok"
          ? conversations.page.conversations.filter((c) => c.unreadCount > 0)
            .map((c) => ({ id: c.conversationId, title: c.title, unread: c.unreadCount }))
          : [],
        ],
        upcoming: chosen.flatMap((c) => c.assignments.filter((a) => (scope.task === null || a.id === scope.task) && Date.parse(a.dueAt) > Date.now())
          .map((a) => ({ id: a.id, title: a.title, course: c.name, dueAt: a.dueAt })))
          .sort((a, b) => a.dueAt.localeCompare(b.dueAt)).slice(0, 3),
        courses: counts.sort((a, b) => a.name.localeCompare(b.name, "hr")), missing,
      };
    },
  };
}
