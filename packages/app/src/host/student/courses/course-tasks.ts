// The tasks of a course as the rows of "Moji zadaci", so a course shows them with the same states, sheet and links.
import { daysTo } from "../home/groups";
import { shortDate } from "../home/format";
import { homeText as home } from "../home/messages.hr";
import { flatRows, withRevisions, type ReturnedWork, type TaskRow } from "../home/model";
import type { CourseAssignment } from "./courseRead";
import { coursesText as t } from "./messages.hr";
import { yearLabel, type Submitted } from "./model";
import type { Course, WorkState } from "./read";
import { hrCount } from "@ductura/ui";

export type Returns = ReadonlyMap<string, ReturnedWork>;

export function courseRows(course: Course, states: ReadonlyMap<string, WorkState> | null, submitted: ReadonlyMap<string, Submitted> | undefined, revisions: Returns): TaskRow[] {
  const rows = flatRows([course], states, { submitted: submitted ?? new Map(), extensions: new Map() });
  return withRevisions(rows, new Map([...revisions].map(([id, one]) => [id.toLowerCase(), one])));
}

/** The same rows from the answer of the course's own page, which says itself that a work was returned. */
export function pageRows(assignments: readonly CourseAssignment[], returns: Returns): TaskRow[] {
  return assignments.map((a) => {
    const returned = a.workState === "returned";
    // A return whose deadline cannot be read has no deadline; the first one is never shown in its place.
    const revision = returned ? returns.get(a.assignmentId.toLowerCase()) ?? { dueAt: null, createdAt: "" } : undefined;
    return {
      id: a.assignmentId, title: a.title, course: a.courseName, typeLabel: "", practice: false, extended: false,
      originalDueAt: a.dueAt, dueAt: revision === undefined ? a.dueAt : revision.dueAt ?? "",
      kind: a.workState === "submitted" ? "predano" : a.workState === "not_started" ? "zadatak" : "rad",
      ...(revision === undefined ? {} : { revision }),
    };
  });
}

/** "za 3 dana", "danas", "rok je prošao"; nothing without a deadline or for a submitted work. */
export function dueIn(row: TaskRow, now: number): { text: string; soon: boolean } | null {
  const days = daysTo(row.dueAt, now);
  if (row.kind === "predano" || days === null) return null;
  if (Date.parse(row.dueAt) < now) return row.unknown ? null : { text: home.mz.endLate, soon: true };
  return { text: days === 0 ? home.mz.endToday : days === 1 ? home.mz.endTomorrow : home.mz.endDays.replace("{n}", hrCount(days, home.dayForms)), soon: days <= 3 };
}

/** One quiet line about a task: its state and its day. */
export function taskLine(row: TaskRow): string {
  const due = shortDate(row.dueAt);
  if (row.kind === "predano") {
    const at = row.submitted ? shortDate(row.submitted.submittedAt) : "";
    return [t.line.sent.replace("{date}", at).trim(), row.submitted?.afterDeadline ? home.mz.afterDeadline : null].filter(Boolean).join(", ");
  }
  const state = row.unknown ? home.mz.unknown : row.revision ? home.mz.onRevision : row.kind === "obavijest" ? home.mz.noticeFirst : null;
  const day = due === "" ? null : (row.revision ? t.line.revision : row.extended ? t.line.extended : t.line.due).replace("{date}", due);
  const line = [state, day].filter(Boolean).join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** The state alone, for a row that already has its day. */
export const stateLine = (row: TaskRow): string => (row.kind === "predano" ? home.mz.stamp : row.revision ? home.mz.onRevision : row.kind === "rad" ? t.line.started : home.mz.notStarted);

/** The course, its year and the like in one line; what the source does not give is left out. */
export const factsLine = (facts: readonly (string | null | undefined)[]): string => facts.filter(Boolean).join(", ");
export const yearOf = (year: string | undefined): string | null => (year ? yearLabel(year) : null);
