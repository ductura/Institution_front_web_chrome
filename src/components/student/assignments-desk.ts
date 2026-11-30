// VIZ-MOJI-ZADACI: the logic of the glass list on /zadaci, apart from the markup so
// it can be tested without a renderer: the colour a course gets, the filter, the two
// groupings and the deadline wording. Only what student.assignments.get returns: the
// deadline (the extended one when there is one), the notice state, the kind of work.
// No progress, submitted state or start time exists in the read yet, so none is invented.

import { zagrebEpochMs, zagrebWall } from "../../lib/i18n/zagreb.ts";

import type { CourseTeacher, MyCourse } from "./my-assignments-read";

const DAY_MS = 86_400_000;
/** A deadline closer than this is urgent (token "hitno"). */
export const URGENT_DAYS = 3;
/** "Ovaj tjedan": the next seven days. */
export const WEEK_DAYS = 7;

/** The six muted course colours of the Prijedlog palette (tokens --k1 to --k6). */
export const COURSE_SLOTS = 6;
export type CourseSlot = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * A course keeps its colour on every visit and every device: FNV-1a of its id,
 * modulo the six colours. Two courses may share a colour; the dot is never the
 * only sign, the name is always written beside it.
 */
export function courseSlot(courseId: string): CourseSlot {
  let hash = 0x811c9dc5;
  for (let i = 0; i < courseId.length; i += 1) {
    hash ^= courseId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ((hash % COURSE_SLOTS) + 1) as CourseSlot;
}

/** A state the read model does not give yet (SRV); the list is ready for it, and the Predano filter stays off until it comes. */
export type TaskState = "submitted" | "returned" | "graded";

export type DeskTask = {
  id: string;
  title: string;
  courseId: string;
  courseName: string;
  slot: CourseSlot;
  /** The deadline in force, epoch milliseconds: the extended one when the teacher gave one. */
  dueMs: number | null;
  dueIso: string;
  /** The original deadline, when an extended one replaces it. */
  originalDueIso: string | null;
  noticeFirst: boolean;
  workType: string | null;
  state: TaskState | null;
};

export type DeskCourse = {
  id: string;
  name: string;
  slot: CourseSlot;
  teachers: readonly CourseTeacher[];
  /** As the read gives it (2026/2027), or null. */
  academicYear: string | null;
  tasks: readonly DeskTask[];
};

/** The courses of the read as list courses, tasks in deadline order (no deadline last, then by title). */
export function deskCourses(courses: readonly MyCourse[]): DeskCourse[] {
  return courses.map((course) => {
    const slot = courseSlot(course.id);
    const tasks = course.assignments.map((a): DeskTask => {
      const extended = typeof a.extendedDueAt === "string" && a.extendedDueAt !== "" ? a.extendedDueAt : null;
      const dueIso = extended ?? a.dueAt;
      return {
        id: a.id,
        title: a.title,
        courseId: course.id,
        courseName: course.name,
        slot,
        dueMs: zagrebEpochMs(dueIso),
        dueIso,
        originalDueIso: extended === null ? null : a.dueAt,
        noticeFirst: a.noticeFirst,
        workType: a.workType ?? null,
        state: null,
      };
    });
    tasks.sort(byDue);
    return { id: course.id, name: course.name, slot, teachers: course.teachers ?? [], academicYear: course.academicYear ?? null, tasks };
  });
}

export function byDue(a: DeskTask, b: DeskTask): number {
  if (a.dueMs === null || b.dueMs === null) return a.dueMs === b.dueMs ? a.title.localeCompare(b.title, "hr") : a.dueMs === null ? 1 : -1;
  return a.dueMs - b.dueMs || a.title.localeCompare(b.title, "hr");
}

export type DeskFilter = "all" | "week" | "submitted";
export type DeskGrouping = "course" | "due";

/** Lower case, without diacritics (and đ as d), so "pocetak" finds "Početak". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
}

/** Days from now to the deadline; negative: past. */
function daysTo(task: DeskTask, now: number): number | null {
  return task.dueMs === null ? null : (task.dueMs - now) / DAY_MS;
}

export function isUrgent(task: DeskTask, now: number): boolean {
  const d = daysTo(task, now);
  return d !== null && d >= 0 && d < URGENT_DAYS && task.state === null;
}

export function isThisWeek(task: DeskTask, now: number): boolean {
  const d = daysTo(task, now);
  return d !== null && d >= 0 && d < WEEK_DAYS;
}

export type DeskQuery = { filter: DeskFilter; courseId: string | null; query: string };

/** Course and search narrow the list; the three counts of the capsule are taken after them, before the capsule's own filter. */
export function narrow(tasks: readonly DeskTask[], courseId: string | null, query: string, courses: readonly DeskCourse[]): DeskTask[] {
  const q = fold(query.trim());
  const names = new Map(courses.map((c) => [c.id, c.teachers.map((t) => `${t.givenName} ${t.familyName}`).join(" ")]));
  return tasks.filter((task) => {
    if (courseId !== null && task.courseId !== courseId) return false;
    if (q === "") return true;
    return fold(`${task.title} ${task.courseName} ${names.get(task.courseId) ?? ""}`).includes(q);
  });
}

export function matchesFilter(task: DeskTask, filter: DeskFilter, now: number): boolean {
  if (filter === "week") return isThisWeek(task, now);
  if (filter === "submitted") return task.state !== null;
  return true;
}

export type DeskCounts = Record<DeskFilter, number>;

export function counts(narrowed: readonly DeskTask[], now: number): DeskCounts {
  return {
    all: narrowed.length,
    week: narrowed.filter((t) => isThisWeek(t, now)).length,
    submitted: narrowed.filter((t) => t.state !== null).length,
  };
}

/** Courses in the order the read gave them, each with the tasks left; an emptied course is dropped. */
export function groupByCourse(tasks: readonly DeskTask[], courses: readonly DeskCourse[]): { course: DeskCourse; tasks: DeskTask[] }[] {
  return courses
    .map((course) => ({ course, tasks: tasks.filter((t) => t.courseId === course.id).sort(byDue) }))
    .filter((group) => group.tasks.length > 0);
}

export type Bucket = "urgent" | "week" | "later" | "past";
export const BUCKETS: readonly Bucket[] = ["urgent", "week", "later", "past"];

export function bucketOf(task: DeskTask, now: number): Bucket {
  const d = daysTo(task, now);
  if (d === null) return "later";
  if (d < 0) return "past";
  if (d < URGENT_DAYS) return "urgent";
  return d < WEEK_DAYS ? "week" : "later";
}

/** Grouped by the nearness of the deadline, in deadline order inside; empty buckets are dropped. */
export function groupByDue(tasks: readonly DeskTask[], now: number): { bucket: Bucket; tasks: DeskTask[] }[] {
  const sorted = [...tasks].sort(byDue);
  return BUCKETS.map((bucket) => ({ bucket, tasks: sorted.filter((t) => bucketOf(t, now) === bucket) })).filter((g) => g.tasks.length > 0);
}

/** The nearest deadline that has not passed, for the "Sljedeći rok" line. */
export function nextDeadline(tasks: readonly DeskTask[], now: number): DeskTask | null {
  return [...tasks].sort(byDue).find((t) => t.dueMs !== null && t.dueMs >= now) ?? null;
}

type Words = {
  today: string;
  tomorrow: string;
  inDays: string;
  pastDue: string;
  weekdays: readonly string[];
};

const pad2 = (n: number) => String(n).padStart(2, "0");
const dayNumber = (w: { year: number; month: number; day: number }) => Math.floor(Date.UTC(w.year, w.month - 1, w.day) / DAY_MS);

/** "sutra u 23:59", "za 6 dana", "rok istekao": by Zagreb calendar days, not by 24-hour spans. */
export function relativeDue(task: DeskTask, now: number, words: Words): string {
  if (task.dueMs === null) return "";
  const due = zagrebWall(task.dueMs);
  const diff = dayNumber(due) - dayNumber(zagrebWall(now));
  const time = `${pad2(due.hour)}:${pad2(due.minute)}`;
  if (task.dueMs < now) return words.pastDue;
  if (diff === 0) return words.today.replace("{time}", time);
  if (diff === 1) return words.tomorrow.replace("{time}", time);
  return words.inDays.replace("{n}", String(diff));
}

/** "utorak 1. 12.": the day of the deadline in Zagreb, short. */
export function shortDay(task: DeskTask, words: Pick<Words, "weekdays">): string {
  if (task.dueMs === null) return "";
  const due = zagrebWall(task.dueMs);
  const weekday = new Date(Date.UTC(due.year, due.month - 1, due.day)).getUTCDay();
  return `${words.weekdays[weekday]} ${due.day}. ${due.month}.`;
}

/** Where an assignment opens: the one address StudentHome's cards use (WEB-09); /rad sends an unacknowledged notice first. */
export const workHref = (assignmentId: string): string => `/rad/${encodeURIComponent(assignmentId)}`;

/** The contract's `2026/2027` as written in Croatian, `2026./2027.`; anything else as it came. */
export function academicYearHr(year: string): string {
  const match = /^(\d{4})\/(\d{4})$/.exec(year);
  return match === null ? year : `${match[1]}./${match[2]}.`;
}

/** `Iva Horvat (nositelj), Ana Kovač (suradnik)`, in the order the read returns them. */
export function teacherLine(teachers: readonly CourseTeacher[], roles: Record<CourseTeacher["role"], string>): string {
  return teachers.map((t) => `${t.givenName} ${t.familyName} (${roles[t.role]})`).join(", ");
}