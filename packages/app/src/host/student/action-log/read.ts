// KONZ-STUDENT-WEB: the read of "Tko je gledao moj rad", through the contract only (student.action-log.get,
// GET /api/v1/student/action-log). A refusal is never an empty log: "signed out" and "unavailable" are states of their own.
import type { createApi } from "@/client/api";
import { rowsOf, windowOf, type ActionLogEntry, type ActionRow } from "./model";

type Api = ReturnType<typeof createApi>;
const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);

export type ActionLogRead =
  | { readonly kind: "ok"; readonly entries: readonly ActionLogEntry[]; readonly rows: ActionRow[]; readonly next: number | null }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

/** One page of the last 30 days; `after` is the `next` of the page before. */
export async function readActionLog(call: Api, now: Date, after: number | null): Promise<ActionLogRead> {
  const { from, to } = windowOf(now);
  try {
    const answer = await call("student.action-log.get", {
      params: undefined,
      query: after === null ? { from, to } : { from, to, after: String(after) },
      body: undefined,
    });
    if (!answer.ok) return SIGNED_OUT.has(answer.code) ? { kind: "signedOut" } : { kind: "unavailable" };
    const entries = answer.body.entries;
    return { kind: "ok", entries, rows: rowsOf(entries), next: answer.body.next };
  } catch {
    return { kind: "unavailable" };
  }
}
