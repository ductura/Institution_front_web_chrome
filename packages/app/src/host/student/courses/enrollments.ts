// WEB-STUDENT-KOLEGIJI: the courses a student is enrolled in (student.enrollments.get), also those without an
// assignment yet. student.assignments.get lists only courses that have a task, so "Moji kolegiji" and the home
// merge this list in by course id. The read never throws and never breaks a page: a failure is null and the
// pages stay as they were, built from the tasks alone.
import type { Group } from "./model";

export type Semester = "winter" | "summer" | "full_year";
/** KOL-WEB-SEMESTAR: semester and ECTS may be absent (an older server); absent is read as null. */
export type Enrollment = { courseId: string; courseName: string; academicYear: string; group: Group | null; enrolledAt: string; semester?: Semester | null; ects?: number | null };

/** What the read needs of createApi(): one route, its answers only. */
export type EnrollmentsCall = (
  id: "student.enrollments.get",
  input: { params: undefined; query: undefined; body: undefined },
) => Promise<{ ok: true; status: 200; body: { enrollments: Enrollment[] } } | { ok: false; status: number }>;

/** `getCall` is a function so that creating the client is inside the guard too. The enrolments, or null when the read failed or its answer is not a list (the caller then keeps the task-only courses). */
export async function readEnrollments(getCall: () => EnrollmentsCall): Promise<readonly Enrollment[] | null> {
  try {
    const r = await getCall()("student.enrollments.get", { params: undefined, query: undefined, body: undefined });
    return r.ok && Array.isArray(r.body?.enrollments) ? r.body.enrollments : null;
  } catch {
    return null;
  }
}

type Mergeable = { id: string; name: string; academicYear?: string; groups?: Group[]; semester?: Semester | null; ects?: number | null; assignments: readonly unknown[] };

/**
 * The courses of the tasks first, as they came, then every enrolled course they do not have (by id, so no course
 * twice), each with no assignments. A course the tasks already have keeps its own data; the year and the group are
 * filled from the enrolment only where the tasks did not give them, and the semester and ECTS (which only the
 * enrolment has) always come from it. Null enrolments change nothing.
 */
export function mergeEnrollments<C extends Mergeable>(courses: readonly C[], enrollments: readonly Enrollment[] | null): C[] {
  if (enrollments === null) return [...courses];
  const byId = new Map<string, Enrollment>();
  for (const e of enrollments) if (!byId.has(e.courseId)) byId.set(e.courseId, e);
  const known = new Set(courses.map((c) => c.id));
  const merged = courses.map((c) => {
    const e = byId.get(c.id);
    if (e === undefined) return c;
    const year = c.academicYear === undefined || c.academicYear === "" ? e.academicYear : c.academicYear;
    const groups = c.groups !== undefined && c.groups.length > 0 ? c.groups : e.group === null ? c.groups : [e.group];
    return { ...c, academicYear: year, ...(groups === undefined ? {} : { groups }), semester: e.semester ?? null, ects: e.ects ?? null };
  });
  for (const e of byId.values()) {
    if (known.has(e.courseId)) continue;
    // The one place a course is made here: only the fields of Mergeable, so it is a C for both callers (Course, MyCourse).
    merged.push({ id: e.courseId, name: e.courseName, academicYear: e.academicYear, groups: e.group === null ? [] : [e.group], semester: e.semester ?? null, ects: e.ects ?? null, assignments: [] } as unknown as C);
  }
  return merged;
}
