// PORUKE-WEB: the names the page may show, read only from routes the person's role already has: a teacher's
// course students (teacher.courses.get, teacher.course-students.get) and a student's mentor candidates
// (mentorship.student-mentor-candidates.get). The contract has no directory of the institution, so anyone else
// stays "Sudionik" (listed in the PR as open for the owner). A refused read is an empty list, never an error line:
// who may write to whom is the server's, which answers 404 for anyone outside the caller's institution.
import type { createApi } from "@/client/api";

import { courseGroupsOf, type CourseGroup, type Directory, type Person } from "./model";
import { porukeMessages as t } from "./messages.hr";

type Api = ReturnType<typeof createApi>;

export type People =
  | { readonly kind: "ready"; readonly directory: Directory; readonly groups: readonly CourseGroup[] }
  | { readonly kind: "signedOut" }
  /** The read failed (not refused): the page says the list is partial. */
  | { readonly kind: "unavailable" };

/** At most this many courses are read for their students (a teacher's courses in one year). */
export const MAX_COURSES = 20;

async function attempt<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch {
    return null;
  }
}

const refused = (status: number) => status === 403 || status === 404;
const fullName = (given: string, family: string) => `${given} ${family}`.trim();

/** The people of the role's own reads; a role with none of these routes gets an empty directory. */
export async function readPeople(call: Api, role: "student" | "teacher" | "admin" | null): Promise<People> {
  if (role === "teacher") return readTeacherPeople(call);
  if (role === "student") return readStudentPeople(call);
  return { kind: "ready", directory: new Map(), groups: [] };
}

async function readTeacherPeople(call: Api): Promise<People> {
  const courses = await attempt(() => call("teacher.courses.get", { params: undefined, query: undefined, body: undefined }));
  if (courses === null) return { kind: "unavailable" };
  if (!courses.ok) {
    if (courses.status === 401) return { kind: "signedOut" };
    return refused(courses.status) ? { kind: "ready", directory: new Map(), groups: [] } : { kind: "unavailable" };
  }
  const list = courses.body.courses.slice(0, MAX_COURSES);
  const answers = await Promise.all(list.map((course) => attempt(() => call("teacher.course-students.get", { params: { courseId: course.id }, query: undefined, body: undefined }))));
  const directory = new Map<string, Person>();
  const read: { id: string; name: string; students: { studentId: string; groupName: string | null }[] }[] = [];
  let partial = false;
  answers.forEach((answer, i) => {
    const course = list[i];
    if (course === undefined) return;
    if (answer === null || !answer.ok) {
      if (answer === null || !refused(answer.status)) partial = true;
      return;
    }
    const students = answer.body.students.map((s) => ({ studentId: s.studentId.toLowerCase(), givenName: s.givenName, familyName: s.familyName, groupName: s.groupName }));
    for (const s of students) {
      // A student the server names no one for stays out of the directory (never an id as a name); the group still has them.
      if (s.givenName === null || s.familyName === null) continue;
      const known = directory.get(s.studentId);
      const where = s.groupName === null ? course.name : `${course.name} · ${s.groupName}`;
      directory.set(s.studentId, { id: s.studentId, name: fullName(s.givenName, s.familyName), detail: known?.detail ? `${known.detail}; ${where}` : `${t.start.student} · ${where}` });
    }
    read.push({ id: course.id, name: course.name, students });
  });
  if (partial && read.length === 0) return { kind: "unavailable" };
  return { kind: "ready", directory, groups: courseGroupsOf(read) };
}

async function readStudentPeople(call: Api): Promise<People> {
  const answer = await attempt(() => call("mentorship.student-mentor-candidates.get", { params: undefined, query: undefined, body: undefined }));
  if (answer === null) return { kind: "unavailable" };
  if (!answer.ok) {
    if (answer.status === 401) return { kind: "signedOut" };
    return refused(answer.status) ? { kind: "ready", directory: new Map(), groups: [] } : { kind: "unavailable" };
  }
  const directory = new Map<string, Person>();
  for (const c of answer.body.candidates) {
    // A candidate the server names no one for is left out: the page never shows an id as a name.
    if (c.name === null) continue;
    const id = c.teacherId.toLowerCase();
    directory.set(id, { id, name: fullName(c.name.givenName, c.name.familyName), detail: c.department === null ? t.start.teacher : `${t.start.teacher} · ${c.department}` });
  }
  return { kind: "ready", directory, groups: [] };
}
