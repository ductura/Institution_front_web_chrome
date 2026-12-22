// Pure rules of the teacher's calendar (NF-N-KAL-WEB): the range of a view, the filters, the grouping by day
// and the link of each item. No network call; the port reads teacher.deadline-calendar.get.
// Within a day the order is the time, then the title alphabetically; the filter lists are alphabetical.
// Nothing is ranked, coloured or counted by lateness or activity (PRODUCT §5.2, §6.4).
import type { MigrationOperations } from "../../../../../../src/client/migration-contract-types.generated";
import { calendarText as t } from "./messages.hr";

export type CalendarItem = MigrationOperations["teacher.deadline-calendar.get"]["success"]["body"]["items"][number];
export type ItemKind = CalendarItem["kind"];

export const KINDS: readonly ItemKind[] = [
  "assignment_due", "milestone_due", "extension", "late_exception", "consultation", "mentorship_due", "mentorship_milestone",
];

export type ViewMode = "week" | "list";
/** Weeks the list covers. */
export const LIST_WEEKS = 8;
export const NO_COURSE = "none";

const DAY = 86_400_000;
const parse = (day: string): number => Date.parse(`${day}T00:00:00.000Z`);
const format = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** An optional calendar deep link must name a real date, including across year boundaries. */
export function calendarDay(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const ms = parse(value);
  return Number.isFinite(ms) && format(ms) === value && value >= "0001-01-01" && value <= "9998-12-31" ? value : "";
}

/** The Monday of the week of `day` (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const ms = parse(day);
  const weekday = (new Date(ms).getUTCDay() + 6) % 7;
  return format(ms - weekday * DAY);
}

export function addDays(day: string, days: number): string {
  return format(parse(day) + days * DAY);
}

/** The range asked of the server for a view anchored at a Monday: both ends are days in it. */
export function rangeOf(anchor: string, mode: ViewMode): { from: string; to: string } {
  return { from: anchor, to: addDays(anchor, (mode === "week" ? 7 : LIST_WEEKS * 7) - 1) };
}

/** Previous and next anchor: one week in the week view, a whole list span in the list. */
export function stepAnchor(anchor: string, mode: ViewMode, direction: -1 | 1): string {
  return addDays(anchor, direction * (mode === "week" ? 7 : LIST_WEEKS * 7));
}

/** `10. 12. 2026.` */
export function dayText(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d}. ${m}. ${y}.`;
}

const WEEKDAYS = ["Ponedjeljak", "Utorak", "Srijeda", "Četvrtak", "Petak", "Subota", "Nedjelja"] as const;
export function weekdayText(day: string): string {
  return WEEKDAYS[(new Date(parse(day)).getUTCDay() + 6) % 7]!;
}

/** `23:59` in Europe/Zagreb. */
export function timeText(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
}

export type Filters = { readonly course: string; readonly kind: string };
export const NO_FILTERS: Filters = { course: "", kind: "" };

export function applyFilters(items: readonly CalendarItem[], filters: Filters): readonly CalendarItem[] {
  return items.filter((item) => {
    if (filters.course !== "" && (filters.course === NO_COURSE ? item.courseId !== null : item.courseId !== filters.course)) return false;
    if (filters.kind !== "" && item.kind !== filters.kind) return false;
    return true;
  });
}

/** The courses of the items, alphabetically; items without a course give one "Bez kolegija" choice. */
export function courseOptions(items: readonly CalendarItem[]): readonly { value: string; label: string }[] {
  const named = new Map<string, string>();
  let none = false;
  for (const item of items) {
    if (item.courseId === null) none = true;
    else named.set(item.courseId, item.courseName ?? item.courseId);
  }
  const options = [...named].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "hr") || a.value.localeCompare(b.value));
  return none ? [...options, { value: NO_COURSE, label: t.filters.noCourse }] : options;
}

export function kindOptions(): readonly { value: string; label: string }[] {
  return [...KINDS].map((value) => ({ value, label: t.kinds[value] })).sort((a, b) => a.label.localeCompare(b.label, "hr"));
}

export type DayGroup = { readonly day: string; readonly items: readonly CalendarItem[] };

/** Items grouped by day, days in time order; inside a day by the time, then the title alphabetically. */
export function groupByDay(items: readonly CalendarItem[]): readonly DayGroup[] {
  const days = new Map<string, CalendarItem[]>();
  for (const item of items) days.set(item.day, [...(days.get(item.day) ?? []), item]);
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({
    day,
    items: [...list].sort((a, b) => a.at.localeCompare(b.at) || a.title.localeCompare(b.title, "hr") || a.kind.localeCompare(b.kind)),
  }));
}

/** The page the item points to: its assignment (submissions, or the extensions), or the mentored works. */
export function itemHref(item: CalendarItem): string {
  const assignment = `/nastavnik/zadatak/${encodeURIComponent(item.assignmentId)}`;
  switch (item.kind) {
    case "extension":
    case "late_exception":
      return `${assignment}/produljenje`;
    case "mentorship_due":
    case "mentorship_milestone":
      return "/nastavnik/radovi-uz-mentora";
    default:
      return `${assignment}/predaje`;
  }
}

/** The line under the title: the kind, the course, the state of an extension or a consultation, and the label. */
export function metaText(item: CalendarItem): string {
  const parts: string[] = [t.kinds[item.kind]];
  if (item.courseName !== null) parts.push(item.courseName);
  if (item.state !== null) parts.push(t.states[item.state]);
  if (item.label !== null) parts.push(item.label);
  return parts.join(", ");
}

/** Kinds that are a deadline of a course; consultations, extensions and exceptions are not. */
const DEADLINE_KINDS: readonly ItemKind[] = ["assignment_due", "milestone_due"];

export type BusyWeek = { readonly from: string; readonly to: string; readonly courses: readonly string[] };

/**
 * Weeks (Monday to Sunday) in which deadlines of two or more different courses fall. Only deadlines of named
 * courses count; the courses are listed alphabetically. A plain notice, never ranked or coloured (PRODUCT §5.2, §6.4).
 */
export function busyWeeks(items: readonly CalendarItem[]): readonly BusyWeek[] {
  const weeks = new Map<string, Map<string, string>>();
  for (const item of items) {
    if (!DEADLINE_KINDS.includes(item.kind) || item.courseId === null) continue;
    const start = weekStart(item.day);
    const courses = weeks.get(start) ?? new Map<string, string>();
    courses.set(item.courseId, item.courseName ?? item.courseId);
    weeks.set(start, courses);
  }
  return [...weeks]
    .filter(([, courses]) => courses.size >= 2)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([from, courses]) => ({ from, to: addDays(from, 6), courses: [...courses.values()].sort((a, b) => a.localeCompare(b, "hr")) }));
}
