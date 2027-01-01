// The headings of the list on "Moji zadaci": this week, then by month; submitted works by semester.
import { semesterWindow } from "./semester-axis";
import { isLate } from "./desk";
import { listHr, type ListWords } from "./list-words";
import type { TaskRow } from "./model";
import { weekStart, zagrebDayOf } from "./week";

export type Tab = "open" | "sent" | "draft";
export const tabOf = (row: Pick<TaskRow, "kind">): Tab => (row.kind === "predano" ? "sent" : "open");

const time = (iso: string): number => {
  const at = Date.parse(iso);
  return Number.isNaN(at) ? Number.POSITIVE_INFINITY : at;
};

/** Open tasks from the nearest deadline (the passed ones first), submitted ones from the newest; equal ones as read. */
export function ordered(rows: readonly TaskRow[], tab: Tab): TaskRow[] {
  const mine = rows.filter((row) => tabOf(row) === tab);
  const sentAt = (row: TaskRow) => time(row.submitted?.submittedAt ?? row.dueAt);
  const compare = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
  return tab === "sent" ? mine.sort((a, b) => compare(sentAt(b), sentAt(a))) : mine.sort((a, b) => compare(time(a.dueAt), time(b.dueAt)));
}

export function groupOf(row: TaskRow, now: number, { groups: w }: ListWords = listHr): string {
  const day = zagrebDayOf(row.dueAt);
  if (row.kind === "predano") {
    const at = zagrebDayOf(row.submitted?.submittedAt ?? row.dueAt);
    if (at === null) return w.submitted;
    const [y, m] = at.split("-").map(Number) as [number, number];
    // The academic year begins in October; its winter semester ends in February.
    const start = m >= 10 ? y : y - 1;
    return (m >= 10 || m <= 2 ? w.winter : w.summer).replace("{year}", w.year(start));
  }
  if (day === null) return w.noDue;
  if (isLate(row, now)) return w.late;
  // A work whose state is not known is never called late.
  if (time(row.dueAt) < now) return w.earlier;
  const today = zagrebDayOf(now)!;
  if (weekStart(day) === weekStart(today)) return w.week;
  const [y, m] = day.split("-").map(Number) as [number, number];
  return day < semesterWindow(today).to ? w.months[m - 1]! : w.monthYear(w.months[m - 1]!, y);
}

/** Consecutive rows under one heading; a heading never repeats, as the rows are in order. */
export function grouped<T>(items: readonly T[], heading: (item: T) => string): { heading: string; items: T[] }[] {
  const groups: { heading: string; items: T[] }[] = [];
  for (const item of items) {
    const name = heading(item);
    const group = groups.find((one) => one.heading === name);
    if (group) group.items.push(item);
    else groups.push({ heading: name, items: [item] });
  }
  return groups;
}

/** Whole days in Zagreb from now to the deadline; null for one that does not parse. */
export function daysTo(iso: string, now: number): number | null {
  const [day, today] = [zagrebDayOf(iso), zagrebDayOf(now)];
  return day === null || today === null ? null : (Date.parse(day) - Date.parse(today)) / 86_400_000;
}
