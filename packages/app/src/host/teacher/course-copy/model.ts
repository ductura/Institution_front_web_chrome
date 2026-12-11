import type { TeacherCourse } from "@/components/teacher/teacher-courses-read";
import { zagrebEpochMs, zagrebWall } from "@/lib/i18n/zagreb";

export const DEFAULT_SHIFT_DAYS = 364;
export const MAX_SHIFT_DAYS = 731;

export const courseCopyPath = (courseId: string) => "/nastavnik/moji-kolegiji/" + encodeURIComponent(courseId) + "/prijenos-zadataka";
export const newAssignmentPath = (assignmentId: string) => "/nastavnik/zadatak/" + encodeURIComponent(assignmentId) + "/uredi";

export function targetsOf(courses: readonly TeacherCourse[], sourceId: string): TeacherCourse[] {
  return courses.filter((course) => course.id !== sourceId)
    .sort((a, b) => b.academicYear.localeCompare(a.academicYear) || a.name.localeCompare(b.name, "hr"));
}

export function parseShiftDays(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const days = Number(value);
  return Number.isInteger(days) && days <= MAX_SHIFT_DAYS ? days : null;
}

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** The server adds Zagreb calendar days, with PostgreSQL's standard-time choice on a clock change. */
export function shiftDeadline(instant: string, days: number): string | null {
  const epoch = zagrebEpochMs(instant);
  if (epoch === null || !Number.isInteger(days) || days < 0 || days > MAX_SHIFT_DAYS) return null;
  if (days === 0) return new Date(epoch).toISOString();
  const wall = zagrebWall(epoch);
  const local = new Date(0);
  local.setUTCFullYear(wall.year, wall.month - 1, wall.day + days);
  local.setUTCHours(wall.hour, wall.minute, 0, 0);
  const standard = local.getTime() - HOUR_MS;
  const summer = standard - HOUR_MS;
  // When neither candidate maps back (a skipped spring hour), PostgreSQL still uses the standard offset.
  const summerMatches = zagrebWall(summer).hour === wall.hour;
  const standardMatches = zagrebWall(standard).hour === wall.hour;
  const milliseconds = ((epoch % MINUTE_MS) + MINUTE_MS) % MINUTE_MS;
  return new Date((!standardMatches && summerMatches ? summer : standard) + milliseconds).toISOString();
}
