/**
 * R-203: whether the record of a work could be confirmed. Nothing is claimed without an answer: a refused, failed or
 * unexpected one is null. A 404 can also mean lost access. It never authorizes a replay.
 */
import { createApi, transportWithin, type ApiResult } from "./api";

type Call = ReturnType<typeof createApi>;
type Body = Extract<ApiResult<"work.record-state.get">, { ok: true }>["body"];

export type RecordState =
  | { readonly state: "not_submitted" | "checking" | "complete" | "unreadable" }
  | { readonly state: "incomplete"; readonly from: string; readonly to: string };

/** A span is named only with `incomplete`, and `incomplete` never without one. */
function stateOf({ state, affected }: Body): RecordState | null {
  if (state !== "incomplete") {
    return affected === null && (state === "checking" || state === "unreadable" || state === "complete" || state === "not_submitted")
      ? { state } : null;
  }
  return affected !== null && Date.parse(affected.from) <= Date.parse(affected.to) ? { state, from: affected.from, to: affected.to } : null;
}

export async function readRecordState(documentId: string, call: Call = createApi({ fetchImpl: transportWithin(30_000) })): Promise<RecordState | null> {
  try {
    const answer = await call("work.record-state.get", { params: { documentId }, query: undefined, body: undefined });
    return answer.ok ? stateOf(answer.body) : null;
  } catch {
    return null;
  }
}
