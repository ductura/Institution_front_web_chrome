// WEB-V17-RUBRIC-MARK: the routes the marks use, through the shared client (no direct network calls).
import type { createApi } from "@/client/api";

import { sendWithKey } from "../../../shared/actions/request-key";
import { settleWrite } from "../../../shared/actions/write-outcome";
import type { Rubric, RubricCriterion } from "../../rubric/rubric-model";
import type { Level, Mark } from "./rubric-marks-model";

export type Call = ReturnType<typeof createApi>;
export type MarksRead =
  | { kind: "ready"; rubricVersion: number; currentVersion: number; rubric: Rubric; marks: readonly Mark[] }
  /** No custom rubric or no marks yet: only the text for the student can be published, against this version. */
  | { kind: "textOnly"; rubricVersion: number }
  | { kind: "signedOut" }
  | { kind: "notFound" }
  | { kind: "unavailable" };
export type MarkSave = { kind: "saved"; mark: Mark } | { kind: "signedOut" }
  /** The submission the mark was for is no longer the live one (409); nothing is written. */
  | { kind: "conflict" }
  | { kind: "gone" }
  | { kind: "failed" }
  /** A lost answer or a 5xx: the mark may be saved. */
  | { kind: "unconfirmed" };

const status = (s: number): { kind: "signedOut" } | { kind: "notFound" } | { kind: "unavailable" } =>
  s === 401 ? { kind: "signedOut" } : s === 404 ? { kind: "notFound" } : { kind: "unavailable" };

/**
 * Reads the work (for its assignment), the assignment's rubric and the work's marks. "textOnly" when the assignment has
 * no rubric (version 0 or no criteria) or the work has no marks. A foreign or unknown work is 404 on every route.
 */
export async function readRubricMarks(call: Call, documentId: string): Promise<MarksRead> {
  try {
    const work = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (!work.ok) return status(work.status);
    if (work.body.documentId !== documentId) return { kind: "unavailable" };
    const [rubric, marks] = await Promise.all([
      call("teacher.assignment-rubric.get", { params: { assignmentId: work.body.assignmentId }, query: undefined, body: undefined }),
      call("teacher.work-rubric.get", { params: { documentId }, query: undefined, body: undefined }),
    ]);
    if (!rubric.ok) return status(rubric.status);
    if (!marks.ok) return status(marks.status);
    if (rubric.body.version === 0 || rubric.body.criteria.length === 0 || marks.body.rubricVersion === 0) return { kind: "textOnly", rubricVersion: rubric.body.version };
    const criteria: RubricCriterion[] = [];
    for (const c of rubric.body.criteria) {
      const [a, b, d] = c.levels;
      if (a === undefined || b === undefined || d === undefined || c.levels.length !== 3) return { kind: "unavailable" };
      criteria.push({ id: c.id, title: c.title, levels: [a, b, d] });
    }
    return {
      kind: "ready", rubricVersion: marks.body.rubricVersion, currentVersion: rubric.body.version,
      rubric: criteria,
      marks: marks.body.marks.map((m) => ({ criterionId: m.criterionId, level: m.level, note: m.note })),
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * teacher.work-rubric-mark-for-submission.put for a submitted work, teacher.work-rubric-mark-for-draft.put for one that was
 * not submitted; the server refuses the second once the work is submitted. Only the first takes a request key. Saved only when the answer names the criterion that was sent.
 */
export async function saveMark(call: Call, documentId: string, criterionId: string, level: Level | null, note: string | null, expectedSubmissionId?: string): Promise<MarkSave> {
  const params = { documentId, criterionId };
  const sent = expectedSubmissionId === undefined
    ? await settleWrite(() => call("teacher.work-rubric-mark-for-draft.put", { params, query: undefined, body: { level, note } }), { expected: (r) => r.body.criterionId === criterionId })
    : await sendWithKey(`teacher.work-rubric-mark-for-submission.put:${documentId}:${criterionId}`, { level, note, expectedSubmissionId }, (requestKey) =>
      call("teacher.work-rubric-mark-for-submission.put", { params, query: undefined, body: { level, note, expectedSubmissionId, requestKey } }), { expected: (r) => r.body.criterionId === criterionId });
  if (sent.kind === "unconfirmed") return sent;
  if (sent.kind === "done") return { kind: "saved", mark: { criterionId, level: sent.result.body.level, note: sent.result.body.note } };
  return { kind: sent.status === 401 ? "signedOut" : sent.status === 404 ? "gone" : sent.status === 409 ? "conflict" : "failed" };
}
