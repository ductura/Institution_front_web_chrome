// RUBRIKA-STATISTIKA-LOGIKA: the reads behind the teacher's statistics and change record, through the shared client
// (no direct network calls). Nothing is written. Each part has its own answer, so a failed change record does not hide the counts.
import type { createApi } from "@/client/api";

import type { Rubric, RubricCriterion } from "../rubric/rubric-model";
import type { ChangeBody, StatsBody } from "./model";

export type Call = ReturnType<typeof createApi>;
type Failure = { readonly kind: "notFound" | "signedOut" | "notTeacher" | "unavailable" };
export type HistoryRead =
  | { readonly kind: "ready"; readonly rubricVersion: number; readonly rubric: Rubric; readonly stats: StatsBody | null; readonly changes: readonly ChangeBody[] | null }
  /** The assignment has no rubric yet (version 0 or no criteria). */
  | { readonly kind: "noRubric" }
  | Failure;
const none = { query: undefined, body: undefined } as const;
const failure = (status: number): Failure["kind"] =>
  status === 401 ? "signedOut" : status === 403 ? "notTeacher" : status === 404 ? "notFound" : "unavailable";

export async function readRubricHistory(call: Call, assignmentId: string): Promise<HistoryRead> {
  try {
    const params = { assignmentId };
    const [rubric, stats, changes] = await Promise.all([
      call("teacher.assignment-rubric.get", { params, ...none }),
      call("teacher.assignment-rubric-stats.get", { params, ...none }).catch(() => null),
      call("teacher.assignment-rubric-changes.get", { params, ...none }).catch(() => null),
    ]);
    // The rubric decides the whole answer; a foreign assignment is the same 404 for all three reads.
    if (!rubric.ok) return { kind: failure(rubric.status) };
    if (rubric.body.version === 0 || rubric.body.criteria.length === 0) return { kind: "noRubric" };
    const criteria: RubricCriterion[] = [];
    for (const c of rubric.body.criteria) {
      const [a, b, d] = c.levels;
      if (a === undefined || b === undefined || d === undefined || c.levels.length !== 3) return { kind: "unavailable" };
      criteria.push({ id: c.id, title: c.title, levels: [a, b, d] });
    }
    return {
      kind: "ready", rubricVersion: rubric.body.version, rubric: criteria,
      stats: stats?.ok ? stats.body : null,
      changes: changes?.ok ? changes.body.changes : null,
    };
  } catch {
    return { kind: "unavailable" };
  }
}
