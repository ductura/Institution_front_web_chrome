// KOL-WEB-SEMESTAR (nacrt-kolegij, Daniel 6. 12.): "Moji kolegiji" by semester. The semester comes only from the
// enrolment; when no course has one (an older server, a failed enrolment read) there are no groups and the list
// stays as it was. A group with no course is not drawn.
import { numberHr } from "./courseRead";
import type { Semester } from "./enrollments";
import { coursesText as t } from "./messages.hr";

type Grouped = { semester?: Semester | null; ects?: number | null };

export type SemesterGroup<C> = { semester: Semester | null; courses: C[] };

const ORDER: readonly (Semester | null)[] = ["winter", "full_year", "summer", null];

/** The groups in the order winter, full year, summer, then the courses without a semester; null when none has one. */
export function bySemester<C extends Grouped>(courses: readonly C[]): SemesterGroup<C>[] | null {
  if (!courses.some((c) => c.semester !== undefined && c.semester !== null)) return null;
  return ORDER
    .map((semester) => ({ semester, courses: courses.filter((c) => (c.semester ?? null) === semester) }))
    .filter((g) => g.courses.length > 0);
}

/** "2 kolegija, 10 ECTS": the count, and the sum of the ECTS only when every course of the group has it (a part would mislead). */
export function groupSummary(courses: readonly Grouped[]): string {
  const n = courses.length;
  const unit = n % 10 === 1 && n % 100 !== 11 ? t.courseOne : t.courseMany;
  const known = courses.map((c) => c.ects).filter((e): e is number => typeof e === "number");
  if (known.length === 0 || known.length < n) return t.semesterCount.replace("{n}", String(n)).replace("{unit}", unit);
  const ects = known.reduce((a, b) => a + b, 0);
  return t.semesterCountEcts.replace("{n}", String(n)).replace("{unit}", unit).replace("{ects}", numberHr(ects));
}
