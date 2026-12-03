import { zagrebWall } from "../../../../../../src/lib/i18n/zagreb.ts";
import type { TaskRow } from "./model";

// VIZ-MOJI-ZADACI: the logic of the glass list of the home, over the rows the home already builds.

/** The colour of a course: FNV-1a of its name, one of six muted hues, the same course always the same hue. */
export const COURSE_SLOTS = 6;

export function courseSlot(name: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % COURSE_SLOTS;
}

export type DeskFilter = "all" | "week" | "submitted";

const WEEK_MS = 7 * 86_400_000;

const plain = (text: string): string => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Search in the title, the course and the kind of work; case and diacritics do not matter. */
export function matchesQuery(row: Pick<TaskRow, "title" | "course" | "typeLabel">, query: string): boolean {
  const needle = plain(query.trim());
  if (needle === "") return true;
  return plain(`${row.title} ${row.course} ${row.typeLabel}`).includes(needle);
}

/** "Ovaj tjedan": not submitted, deadline within seven days or already passed. A deadline that does not parse is not this week. */
export function inWeek(row: Pick<TaskRow, "kind" | "dueAt">, now: number): boolean {
  if (row.kind === "predano") return false;
  const due = Date.parse(row.dueAt);
  return !Number.isNaN(due) && due <= now + WEEK_MS;
}

export function matchesFilter(row: Pick<TaskRow, "kind" | "dueAt">, filter: DeskFilter, now: number): boolean {
  if (filter === "week") return inWeek(row, now);
  if (filter === "submitted") return row.kind === "predano";
  return true;
}

export function counts(rows: readonly Pick<TaskRow, "kind" | "dueAt">[], now: number): Record<DeskFilter, number> {
  return {
    all: rows.length,
    week: rows.filter((row) => inWeek(row, now)).length,
    submitted: rows.filter((row) => row.kind === "predano").length,
  };
}

/**
 * How near an open deadline is, for the row's colour: passed, within two days, within the week. The words
 * stay those of `nearTag` and `deadlineTag`; a submitted row, a far or unreadable deadline has none.
 */
export type Urgency = "late" | "near" | "week";

const NEAR_MS = 2 * 86_400_000;

export function urgency(row: Pick<TaskRow, "kind" | "dueAt">, now: number): Urgency | null {
  if (row.kind === "predano") return null;
  const due = Date.parse(row.dueAt);
  if (Number.isNaN(due)) return null;
  if (due < now) return "late";
  if (due <= now + NEAR_MS) return "near";
  return due <= now + WEEK_MS ? "week" : null;
}

/** A course in the overview: its hue, how many tasks it has and how many of them are submitted. */
export type CourseStat = { readonly course: string; readonly slot: number; readonly total: number; readonly submitted: number };

export function courseStats(rows: readonly Pick<TaskRow, "course" | "kind">[]): CourseStat[] {
  const stats = new Map<string, { total: number; submitted: number }>();
  for (const row of rows) {
    const stat = stats.get(row.course) ?? { total: 0, submitted: 0 };
    stat.total += 1;
    if (row.kind === "predano") stat.submitted += 1;
    stats.set(row.course, stat);
  }
  return [...stats].map(([course, stat]) => ({ course, slot: courseSlot(course), ...stat }));
}

/** A month to draw, Monday first: `weeks` holds the day numbers, `null` outside the month. `month` is 1-based. */
export type MonthGrid = { readonly year: number; readonly month: number; readonly weeks: readonly (readonly (number | null)[])[] };

export function monthGrid(year: number, month: number): MonthGrid {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return { year, month, weeks };
}

/** The days of a month (Zagreb wall time) with an open deadline, each with its nearest urgency. */
export function deadlineDays(rows: readonly Pick<TaskRow, "kind" | "dueAt">[], year: number, month: number, now: number): Map<number, Urgency | "open"> {
  const order: readonly (Urgency | "open")[] = ["late", "near", "week", "open"];
  const days = new Map<number, Urgency | "open">();
  for (const row of rows) {
    if (row.kind === "predano") continue;
    const due = Date.parse(row.dueAt);
    if (Number.isNaN(due)) continue;
    const wall = zagrebWall(due);
    if (wall.year !== year || wall.month !== month) continue;
    const level = urgency(row, now) ?? "open";
    const was = days.get(wall.day);
    if (was === undefined || order.indexOf(level) < order.indexOf(was)) days.set(wall.day, level);
  }
  return days;
}

export type CourseGroup ={ readonly course: string; readonly slot: number; readonly rows: readonly TaskRow[] };

/** The rows by course, courses in the order the read gives them (first appearance), rows in their own order. */
export function groupByCourse(rows: readonly TaskRow[]): CourseGroup[] {
  const groups = new Map<string, TaskRow[]>();
  for (const row of rows) {
    const list = groups.get(row.course);
    if (list === undefined) groups.set(row.course, [row]);
    else list.push(row);
  }
  return [...groups].map(([course, list]) => ({ course, slot: courseSlot(course), rows: list }));
}
