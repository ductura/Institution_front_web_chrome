import { createApi } from "./api";

export type RevisionRestoreResult =
  | { kind: "recorded"; revision: number }
  | { kind: "notMatched" | "rejected" | "signedOut" | "unavailable" };

/** Record only the revision whose segment receipt was verified, never an earlier equal-text revision. */
export async function postRevisionRestore(
  documentId: string, fromRevision: number, revision: number, api = createApi(),
): Promise<RevisionRestoreResult> {
  if (!Number.isSafeInteger(fromRevision) || fromRevision < 1 || fromRevision >= Number.MAX_SAFE_INTEGER ||
      !Number.isSafeInteger(revision) || revision <= fromRevision) return { kind: "unavailable" };
  try {
    const result = await api("work.restore.post", { params: { documentId }, query: undefined, body: { fromRevision, revision } });
    if (!result.ok) {
      // 404 (no such work) and 422 (an input it never takes) are final: asking again gets the same answer.
      return { kind: result.status === 401 ? "signedOut" : result.status === 404 || result.status === 422 ? "rejected" : "unavailable" };
    }
    if (result.body.outcome === "no_matching_revision") return { kind: "notMatched" };
    return result.body.revision === revision ? { kind: "recorded", revision } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
