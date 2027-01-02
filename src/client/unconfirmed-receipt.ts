/**
 * R-203: the receipt of a submission whose record could not be confirmed (v4). Such a submission stays `ceka` in
 * student.submission.get. Null when there is none, when it is another submission's, or when nothing certain came back:
 * the page then goes on saying that the receipt is being prepared.
 */
import { browserTransport, createApi, type ApiResult } from "./api";
import { SUBMISSION_ATTEMPT_HEADER, validAttemptId, withAttempt } from "./submission-attempt";

type Call = ReturnType<typeof createApi>;
type Body = Extract<ApiResult<"student.submission-unconfirmed-receipt.get">, { ok: true }>["body"];

export type UnconfirmedReceipt = NonNullable<Body["receipt"]>["payload"];

export async function readUnconfirmedReceipt(
  assignmentId: string, revision: number, call?: Call, attemptId?: string,
): Promise<UnconfirmedReceipt | null> {
  try {
    if (attemptId !== undefined && !validAttemptId(attemptId)) return null;
    // A legacy injected call has no access to the response header. It cannot
    // vouch for a particular attempt, even if its receipt names the same revision.
    if (attemptId !== undefined && call !== undefined) return null;
    let echoedAttempt: string | null = null;
    const read = call ?? createApi({
      fetchImpl: async (url, init) => {
        const response = await browserTransport(url, withAttempt(init, attemptId));
        echoedAttempt = response.headers.get(SUBMISSION_ATTEMPT_HEADER);
        return response;
      },
    });
    const answer = await read("student.submission-unconfirmed-receipt.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (attemptId !== undefined && echoedAttempt !== attemptId) return null;
    const payload = answer.ok ? answer.body.receipt?.payload : undefined;
    if (!payload || payload.assignmentId !== assignmentId.toLowerCase() || payload.revision !== revision) return null;
    return [payload.requestedAt, payload.dueAt, payload.signedAt].every((time) => Number.isFinite(Date.parse(time))) ? payload : null;
  } catch {
    return null;
  }
}
