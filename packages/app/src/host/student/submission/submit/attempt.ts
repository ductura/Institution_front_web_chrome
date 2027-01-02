import { SERVER_PREFIX, transportWithin } from "../../../../../../../src/client/api";
import { SUBMISSION_ATTEMPT_HEADER, type LocalCall, type SubmissionRead, type SubmitInput } from "../../../../../../../src/client/submission";

/** A second click after an uncertain send can race its first POST. Only retry that exact target. */
export function submissionAttempt(target: SubmitInput, retry: SubmitInput | null): SubmitInput {
  const attemptId = retry?.assignmentId === target.assignmentId && retry.documentId === target.documentId
    && retry.revision === target.revision ? retry.attemptId : undefined;
  return { ...target, attemptId: attemptId ?? crypto.randomUUID() };
}

/** An echoed attempt id does not replace checking the revision and the document. */
export function stateForAttempt(target: SubmitInput, state: SubmissionRead): SubmissionRead {
  if (state.kind === "ceka" && state.revision !== target.revision) return { kind: "nepoznato" };
  if (state.kind === "potvrdeno") {
    const { assignmentId, documentId, revision } = state.receipt.payload;
    if (assignmentId !== target.assignmentId.toLowerCase() || documentId !== target.documentId || revision !== target.revision) {
      return { kind: "nepoznato" };
    }
  }
  return state;
}

/** Recovery uses the same bounded, uncached student read as the sending step. */
export const answeredInTime = transportWithin(30_000);
export const submissionStateCall: LocalCall = async (_id, { params, attemptId }) => {
  const answer = await answeredInTime(new URL(`${SERVER_PREFIX}student/assignments/${encodeURIComponent(params.assignmentId)}/submission`, globalThis.location.origin), {
    method: "GET", credentials: "include", redirect: "manual", cache: "no-store",
    headers: { accept: "application/json", ...(attemptId ? { [SUBMISSION_ATTEMPT_HEADER]: attemptId } : {}) },
  });
  if (answer.status === 200 && answer.headers.get("content-type")?.startsWith("application/json")) {
    return { ok: true, status: 200, body: await answer.json(), attemptId: answer.headers.get(SUBMISSION_ATTEMPT_HEADER) };
  }
  return { ok: false, status: answer.status, code: "unavailable" };
};
