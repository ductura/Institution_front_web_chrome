import { readUnconfirmedReceipt } from "../../../../../../../src/client/unconfirmed-receipt";
import type { SubmissionRead } from "../../../../../../../src/client/submission";
import type { Answer } from "./model";

/**
 * R-203: a submission whose record could not be confirmed stays `ceka` for good, yet it has a receipt of its own.
 * The check of the state then leads to it instead of asking the student to check again.
 */
export async function checkAnswer(assignmentId: string, state: SubmissionRead, read = readUnconfirmedReceipt, attemptId?: string): Promise<Answer> {
  if (state.kind !== "ceka") return { kind: "check", state, unconfirmed: null };
  const receipt = await (attemptId === undefined
    ? read(assignmentId, state.revision)
    : read(assignmentId, state.revision, undefined, attemptId)).catch(() => null);
  const unconfirmed = attemptId === undefined || receipt?.requestedAt === state.requestedAt ? receipt : null;
  return { kind: "check", state, unconfirmed };
}
