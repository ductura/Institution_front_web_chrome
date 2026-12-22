// PIL-D3-NASTAVNIK: the real port of the teacher's history and withdrawal switch, over the contract
// client's transport (createApi, passed in by the page). No network primitive here.
import type { HistoryCall } from "./contract";

/** The transport as createApi gives it. */
export type HistoryTransport = HistoryCall;

/**
 * A refused read (403) reads as "not found", as on the submissions table: another teacher learns
 * nothing about the assignment. A refused save keeps its 403, so the switch can say who may change it.
 */
export function clientHistoryCall(call: HistoryTransport): HistoryCall {
  return async (id, input) => {
    const result = await call(id, input);
    const read = id !== "teacher.submission-withdrawal.post";
    return read && !result.ok && result.status === 403 ? { ok: false, status: 404, code: "not_found" } : result;
  };
}
