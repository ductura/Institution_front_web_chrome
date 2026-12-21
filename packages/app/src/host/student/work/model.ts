import { assignmentIdOf } from "../../../../../../src/components/editor/EditorPage.read.ts";

import { openRevision, type ReturnedWork } from "../home/model";
import { effectiveDue, type Submitted } from "../courses/model";

// WEB-2105: what "/student/nastavi-pisati" (the nav item "Radni prostor", E-7) does with the two
// reads of the server. Pure: the page passes the answers in.
type Answer<Body> = { readonly ok: true; readonly status: number; readonly body: Body } | { readonly ok: false; readonly status: number };
type AssignmentsBody = {
  readonly courses: readonly {
    readonly name: string;
    readonly assignments: readonly { readonly id: string; readonly title: string; readonly dueAt: string; readonly extendedDueAt?: string | null; readonly noticeFirst: boolean }[];
  }[];
};
type WorkBody = { readonly assignments: readonly { readonly assignmentId: string; readonly workState: string }[] };

export type WorkItem = { readonly id: string; readonly title: string; readonly course: string; readonly dueAt: string; readonly revision?: true; readonly previousReceipt?: true };

export type IndexRead =
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" }
  /** One place to go: `?zadatak=<id>` (the notice's link), or the only work in progress. */
  | { readonly kind: "go"; readonly assignmentId: string }
  | { readonly kind: "list"; readonly items: readonly WorkItem[] }
  | { readonly kind: "empty" };

/**
 * `?zadatak=` names the work to open, and nothing else decides then (a bad id
 * is simply not used). Otherwise the works in progress whose notice is
 * acknowledged: none → empty, one → straight to it, several → a list.
 * A failed read is never turned into "no work" (B-6).
 */
export function indexRead(assignments: Answer<AssignmentsBody>, work: Answer<WorkBody>, zadatak: string | null,
  returns?: ReadonlyMap<string, ReturnedWork> | null, submitted?: ReadonlyMap<string, Submitted>): IndexRead {
  if ((!assignments.ok && assignments.status === 401) || (!work.ok && work.status === 401)) return { kind: "signedOut" };
  if (!assignments.ok || assignments.status !== 200 || !work.ok || work.status !== 200) return { kind: "unavailable" };
  const named = zadatak === null ? null : assignmentIdOf(zadatak);
  if (named !== null) return { kind: "go", assignmentId: named };
  const states = new Map(work.body.assignments.map((w) => [w.assignmentId.toLowerCase(), w]));
  const items: WorkItem[] = [];
  for (const course of assignments.body.courses) {
    for (const a of course.assignments) {
      const id = a.id.toLowerCase();
      const state = states.get(id);
      if (!state || (a.noticeFirst && state.workState !== "submitted")) continue;
      const returned = returns?.get(id);
      const kind = state.workState === "submitted" ? "predano" : "rad";
      if (returned && (state.workState === "in_progress" || state.workState === "submitted") &&
          openRevision({ kind, submitted: submitted?.get(state.assignmentId) ?? null }, returned)) {
        items.push({ id, title: a.title, course: course.name, dueAt: returned.dueAt ?? "", revision: true,
          // openRevision requires a confirmed timestamp before the return for a submitted state.
          ...(kind === "predano" ? { previousReceipt: true as const } : {}) });
      } else if (state.workState === "in_progress") {
        items.push({ id, title: a.title, course: course.name, dueAt: effectiveDue(a.dueAt, a.extendedDueAt) });
      }
    }
  }
  if (items.length === 0) return { kind: "empty" };
  return items.length === 1 ? { kind: "go", assignmentId: items[0]!.id } : { kind: "list", items };
}
