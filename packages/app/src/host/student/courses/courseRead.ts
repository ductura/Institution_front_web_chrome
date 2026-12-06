// KOL-WEB-STRANICA (Daniel 6. 12., variant b): the course page of a student, over student.course.get. The read
// never throws: an answer is the page, a failure one of the shared states. The labels here turn the contract's
// values into the page's Croatian; every value the source does not state stays null and its line is left out.
import { coursePageText as t } from "./messages.hr";

export type Semester = "winter" | "summer" | "full_year";
export type Threshold = { value: number; unit: "points" | "percent" };
export type CourseHeader = {
  courseId: string; name: string; academicYear: string; ects: number | null; semester: Semester | null;
  status: "mandatory" | "elective" | null; holder: string | null; hours: { form: string; hours: number | null }[];
  links: { syllabus: string | null; merlin: string | null; studomat: string | null; examTerms: string | null };
  source: "isvu_public" | "teacher" | null; retrievedAt: string | null;
};
export type CourseWorkState = "not_started" | "in_progress" | "submitted" | "returned";
export type CourseAssignment = { assignmentId: string; title: string; courseId: string; courseName: string; opensAt: string; dueAt: string; workState: CourseWorkState };
export type PassingElement = { name: string | null; points: number | null; sharePercent: number | null; threshold: Threshold | null; week: number | null; date: string | null };
export type Grade = "5" | "4" | "3" | "2" | "1" | "pass" | "fail";
export type PassingRules = {
  elements: PassingElement[]; passThreshold: Threshold | null;
  signatureCondition: string | null; examCondition: string | null; partialValidity: string | null;
  gradeScale: { grade: Grade; minPoints: number | null }[];
  enteredByRole: "holder" | "teacher" | null; enteredAt: string | null;
};
export type CoursePageBody = { course: CourseHeader; assignments: CourseAssignment[]; passingRules: PassingRules | null };

/** What the read needs of createApi(): one route, its answers only. */
export type CoursePageCall = (
  id: "student.course.get",
  input: { params: { courseId: string }; query: undefined; body: undefined },
) => Promise<{ ok: true; status: 200; body: CoursePageBody } | { ok: false; status: number }>;

export type CoursePageRead =
  | { kind: "ready"; page: CoursePageBody }
  | { kind: "signedOut" }
  | { kind: "denied" }
  | { kind: "notFound" }
  | { kind: "unavailable" };

/** 401 is a lapsed session, 403 a missing role, 404 a course that is not the caller's (one answer for every reason). */
export async function readCoursePage(getCall: () => CoursePageCall, courseId: string): Promise<CoursePageRead> {
  try {
    const r = await getCall()("student.course.get", { params: { courseId }, query: undefined, body: undefined });
    if (r.ok) return r.body?.course ? { kind: "ready", page: r.body } : { kind: "unavailable" };
    return r.status === 401 ? { kind: "signedOut" } : r.status === 403 ? { kind: "denied" } : r.status === 404 ? { kind: "notFound" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

const number = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 2 });
/** "5", "16,5" */
export const numberHr = (n: number): string => number.format(n);

/** "15" for points, "50 %" for a percent. */
export function thresholdLabel(th: Threshold): string {
  return th.unit === "percent" ? `${numberHr(th.value)} %` : numberHr(th.value);
}

/** "30 P, 15 S"; a form without hours keeps only its name; null when there is no form. */
export function hoursLabel(hours: CourseHeader["hours"]): string | null {
  if (hours.length === 0) return null;
  return hours.map((h) => (h.hours === null ? h.form : `${numberHr(h.hours)} ${h.form}`)).join(", ");
}

/** A calendar date "2026-11-13" as "13. 11."; anything else is left out. */
export function calendarShort(date: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/u.exec(date);
  return m ? `${Number(m[2])}. ${Number(m[1])}.` : "";
}

/** "7. tjedan, 13. 11.", either part alone, or null. */
export function whenLabel(e: Pick<PassingElement, "week" | "date">): string | null {
  const parts = [e.week === null ? null : t.week.replace("{n}", String(e.week)), e.date === null ? null : calendarShort(e.date) || null];
  const shown = parts.filter((p): p is string => p !== null);
  return shown.length === 0 ? null : shown.join(", ");
}

/** The sum of the elements' points when every element has points, else null (no made-up total). */
export function pointsTotal(elements: readonly PassingElement[]): number | null {
  if (elements.length === 0 || elements.some((e) => e.points === null)) return null;
  return elements.reduce((sum, e) => sum + (e.points ?? 0), 0);
}
