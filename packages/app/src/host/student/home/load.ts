/**
 * STU-OPTERECENJE-WEB (Design Studio c.7858188688 t. 1, Daniel 19. 12.): the load of the semester by week, from the
 * deadlines the student already reads (student.my-assignments, model.ts flatRows), and a warning when deadlines
 * crowd: several in one week, or two within a short time of each other. It reads nothing new and claims nothing of
 * a work's state: a work whose state is not known still counts by its deadline, and a submitted one only as a
 * deadline. The plan of the week and the deadlines themselves never move.
 */
import type { TaskRow } from "./model";
import { addDays, weekStart, zagrebDayOf } from "./week";

/** This many open deadlines in one week (Monday to Sunday, Zagreb time) are a crowded week. */
export const CROWDED_WEEK_DEADLINES = 2;
/** Two open deadlines this close (in hours) are a clash, even across the end of a week. */
export const CLASH_HOURS = 48;
/** The load covers at most this many weeks from the current one. */
export const MAX_WEEKS = 26;

const HOUR = 3_600_000;

/** Every deadline of the week, and the work still to be handed in by it. */
export type WeekLoad = {
  /** Monday, `YYYY-MM-DD`. */
  readonly start: string;
  readonly deadlines: number;
  readonly open: number;
  readonly crowded: boolean;
};

export type Clash =
  | { readonly kind: "week"; readonly start: string; readonly rows: readonly TaskRow[] }
  | { readonly kind: "close"; readonly first: TaskRow; readonly second: TaskRow; readonly hours: number };

export type SemesterLoad = { readonly weeks: readonly WeekLoad[]; readonly clashes: readonly Clash[] };

/** Still to be handed in: anything not submitted (a work of unknown state too, by its deadline). */
const isOpen = (row: TaskRow): boolean => row.kind !== "predano";

/**
 * The weeks from the current one to the week of the last deadline still ahead (at most MAX_WEEKS, empty weeks
 * included), and the clashes among the open deadlines still ahead, nearest first.
 */
export function semesterLoad(rows: readonly TaskRow[], now: number): SemesterLoad {
  const today = zagrebDayOf(now);
  if (today === null) return { weeks: [], clashes: [] };
  const first = weekStart(today);
  const last = addDays(first, 7 * (MAX_WEEKS - 1));
  const dated = rows
    .map((row) => ({ row, at: Date.parse(row.dueAt), day: zagrebDayOf(row.dueAt) }))
    .filter((item): item is { row: TaskRow; at: number; day: string } => item.day !== null && Number.isFinite(item.at))
    .map((item) => ({ ...item, week: weekStart(item.day) }))
    .filter((item) => item.week >= first && item.week <= last);
  const ahead = dated.filter((item) => item.at >= now);
  if (ahead.length === 0) return { weeks: [], clashes: [] };

  const end = ahead.reduce((max, item) => (item.week > max ? item.week : max), first);
  const weeks: WeekLoad[] = [];
  for (let start = first; start <= end; start = addDays(start, 7)) {
    const inWeek = dated.filter((item) => item.week === start);
    const open = inWeek.filter((item) => isOpen(item.row) && item.at >= now).length;
    weeks.push({ start, deadlines: inWeek.length, open, crowded: open >= CROWDED_WEEK_DEADLINES });
  }

  const openAhead = ahead.filter((item) => isOpen(item.row)).sort((a, b) => a.at - b.at || a.row.id.localeCompare(b.row.id));
  const clashes: Clash[] = [];
  for (const week of weeks) {
    if (week.crowded) clashes.push({ kind: "week", start: week.start, rows: openAhead.filter((item) => item.week === week.start).map((item) => item.row) });
  }
  // A close pair is told only when it is not already inside one crowded week, so a clash is never said twice.
  for (let i = 1; i < openAhead.length; i += 1) {
    const a = openAhead[i - 1]!;
    const b = openAhead[i]!;
    const hours = (b.at - a.at) / HOUR;
    if (hours <= CLASH_HOURS && a.week !== b.week) clashes.push({ kind: "close", first: a.row, second: b.row, hours: Math.round(hours) });
  }
  const startOf = (clash: Clash): string => clash.kind === "week" ? clash.start : (zagrebDayOf(clash.first.dueAt) ?? "");
  clashes.sort((x, y) => startOf(x).localeCompare(startOf(y)));
  return { weeks, clashes };
}
