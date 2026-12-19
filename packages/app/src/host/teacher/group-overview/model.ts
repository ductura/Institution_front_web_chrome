// Pure rules of "Pregled grupe" (FUN-GRUPA-WEB): one teacher's page of one group, built from the roster
// that teacher.course-students.get already gives the teacher of the group (N-04). Nothing here widens what
// is seen: it only gathers what the roster lists per student. No threshold hides a count or a name (Daniel,
// 29. 11. 2026.). Students are alphabetical by surname; no figure ranks anyone (D-249, U-2, D-135).
// This module makes no network call.
import { listedStudents, type RosterStudent, type RosterWork } from "../n04/model";
import { groupOverviewMessages as text } from "./messages.hr";

/** In words, never a colour: not started, in progress, submitted; `unknown` is a state the screen does not know. */
export type GroupWorkState = "notStarted" | "started" | "submitted" | "unknown";

export type GroupWork = { readonly assignmentId: string; readonly label: string; readonly state: GroupWorkState };
export type GroupStudent = { readonly studentId: string; readonly name: string; readonly works: readonly GroupWork[] };
export type GroupAssignment = {
  readonly assignmentId: string;
  readonly label: string;
  readonly submitted: number;
  readonly notSubmitted: number;
  /** A work whose state the roster does not say: counted in neither number, never guessed. */
  readonly unknown: number;
  /** The students of the group who have not submitted this assignment, alphabetical by surname. */
  readonly missing: readonly string[];
};
export type GroupOverview =
  | { readonly kind: "notFound" }
  | { readonly kind: "ready"; readonly group: string; readonly students: readonly GroupStudent[]; readonly assignments: readonly GroupAssignment[];
      /** True only when there is at least one assignment and every work of it is known and submitted. */
      readonly allSubmitted: boolean }

/** The page of one group; `group` is the decoded group name. */
export function groupPath(courseId: string, group: string): string {
  return `/nastavnik/moji-kolegiji/${encodeURIComponent(courseId)}/grupe/${encodeURIComponent(group)}`;
}

/** The route segment back to a group name; a malformed escape is no group. */
export function groupFromSegment(segment: string): string {
  try { return decodeURIComponent(segment); } catch { return ""; }
}

export function stateOf(work: RosterWork): GroupWorkState {
  switch (work.status) {
    case "submitted": return "submitted";
    case "writing": return "started";
    // "unconfirmed" is a work not yet started whose notice is not acknowledged (NAS-08).
    case "not_submitted":
    case "unconfirmed": return "notStarted";
    default: return "unknown";
  }
}

/** Without a title the assignment is shown as in N-04: by its type, else by the neutral word (C-23). */
export function assignmentLabel(work: RosterWork): string {
  return work.title || (work.workType !== null && text.workType[work.workType]) || text.fallbackWork;
}

export function stateWords(state: GroupWorkState): string {
  switch (state) {
    case "submitted": return text.state.submitted;
    case "started": return text.state.started;
    case "notStarted": return text.state.notStarted;
    default: return text.state.unknown;
  }
}

/** A student with no group is in no group; an unknown or empty group has no overview. */
export function groupOverview(students: readonly RosterStudent[], group: string): GroupOverview {
  if (group === "") return { kind: "notFound" };
  const inGroup = listedStudents(students.filter((s) => s.group === group), "", "", "surname");
  if (inGroup.length === 0) return { kind: "notFound" };

  const rows: GroupStudent[] = inGroup.map((s) => ({
    studentId: s.studentId,
    name: s.name ?? text.noName,
    works: s.works.map((w) => ({ assignmentId: w.assignmentId, label: assignmentLabel(w), state: stateOf(w) })),
  }));

  const order: string[] = [];
  const labels = new Map<string, string>();
  for (const row of rows) for (const w of row.works) if (!labels.has(w.assignmentId)) { order.push(w.assignmentId); labels.set(w.assignmentId, w.label); }
  const assignments = order.map((id): GroupAssignment => {
    const entries = rows.flatMap((r) => r.works.filter((w) => w.assignmentId === id).map((w) => ({ name: r.name, state: w.state })));
    return {
      assignmentId: id,
      label: labels.get(id) ?? text.fallbackWork,
      submitted: entries.filter((e) => e.state === "submitted").length,
      notSubmitted: entries.filter((e) => e.state === "notStarted" || e.state === "started").length,
      unknown: entries.filter((e) => e.state === "unknown").length,
      missing: entries.filter((e) => e.state === "notStarted" || e.state === "started").map((e) => e.name),
    };
  });
  const allSubmitted = assignments.length > 0 && assignments.every((a) => a.notSubmitted === 0 && a.unknown === 0);
  return { kind: "ready", group, students: rows, assignments, allSubmitted };
}
