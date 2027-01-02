/**
 * R-203: the receipt of a submission whose record could not be confirmed (v4). Such a submission stays `ceka` in
 * student.submission.get. Null when there is none, when it is another submission's, or when nothing certain came back:
 * the page then goes on saying that the receipt is being prepared.
 */
import { createApi, type ApiResult } from "./api";

type Call = ReturnType<typeof createApi>;
type Body = Extract<ApiResult<"student.submission-unconfirmed-receipt.get">, { ok: true }>["body"];

export type UnconfirmedReceipt = NonNullable<Body["receipt"]>["payload"];

export async function readUnconfirmedReceipt(assignmentId: string, revision: number, call: Call = createApi()): Promise<UnconfirmedReceipt | null> {
  try {
    const answer = await call("student.submission-unconfirmed-receipt.get", { params: { assignmentId }, query: undefined, body: undefined });
    const payload = answer.ok ? answer.body.receipt?.payload : undefined;
    if (!payload || payload.assignmentId !== assignmentId.toLowerCase() || payload.revision !== revision) return null;
    return [payload.requestedAt, payload.dueAt, payload.signedAt].every((time) => Number.isFinite(Date.parse(time))) ? payload : null;
  } catch {
    return null;
  }
}
