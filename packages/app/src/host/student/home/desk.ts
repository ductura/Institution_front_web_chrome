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

export type CourseGroup = { readonly course: string; readonly slot: number; readonly rows: readonly TaskRow[] };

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
