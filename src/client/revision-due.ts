/**
 * The student's read of the open rework round of a work (D53, B20, C-16): work.revision-due.get.
 * `returned` is null while the teacher has not sent the work back; otherwise the round number, the
 * date the rework is due (null when none was set) and when it was sent back. Any answer outside the
 * closed shape is `unavailable`.
 */
import { createApi } from "./api";

export type RevisionDue = { round: number; revisionDueAt: string | null; returnedAt: string };
export type RevisionDueResult = { kind: "ready"; returned: RevisionDue | null } | { kind: "signedOut" | "notFound" | "unavailable" };

export async function readRevisionDue(documentId: string, api = createApi()): Promise<RevisionDueResult> {
  try {
    const result = await api("work.revision-due.get", { params: { documentId }, query: undefined, body: undefined });
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : result.status === 404 ? "notFound" : "unavailable" };
    const r = result.body.returned;
    if (r === null) return { kind: "ready", returned: null };
    if (!Number.isSafeInteger(r.round) || r.round < 1 || typeof r.returnedAt !== "string") return { kind: "unavailable" };
    return { kind: "ready", returned: { round: r.round, revisionDueAt: r.revisionDueAt, returnedAt: r.returnedAt } };
  } catch {
    return { kind: "unavailable" };
  }
}
