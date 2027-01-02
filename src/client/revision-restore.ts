import { createApi } from "./api";

export type RevisionRestoreResult =
  | { kind: "recorded"; revision: number }
  | { kind: "notMatched" | "rejected" | "signedOut" | "unavailable" };

/** What the server answered about one label, in the shape both routes share. */
function labelled(result: { ok: true; body: { outcome: string; revision?: number } } | { ok: false; status: number }, revision: number): RevisionRestoreResult {
  if (!result.ok) {
    // 404 (no such work) and 422 (an input it never takes) are final: asking again gets the same answer.
    return { kind: result.status === 401 ? "signedOut" : result.status === 404 || result.status === 422 ? "rejected" : "unavailable" };
  }
  if (result.body.outcome === "no_matching_revision") return { kind: "notMatched" };
  return result.body.revision === revision ? { kind: "recorded", revision } : { kind: "unavailable" };
}

const inOrder = (fromRevision: number, revision: number) =>
  Number.isSafeInteger(fromRevision) && fromRevision >= 1 && fromRevision < Number.MAX_SAFE_INTEGER &&
  Number.isSafeInteger(revision) && revision > fromRevision;

/** Record only the revision whose segment receipt was verified, never an earlier equal-text revision. */
export async function postRevisionRestore(
  documentId: string, fromRevision: number, revision: number, api = createApi(),
): Promise<RevisionRestoreResult> {
  if (!inOrder(fromRevision, revision)) return { kind: "unavailable" };
  try {
    return labelled(await api("work.restore.post", { params: { documentId }, query: undefined, body: { fromRevision, revision } }), revision);
  } catch {
    return { kind: "unavailable" };
  }
}

/** R-205: the same for one paragraph put back; the server checks that its text is the one of `fromRevision`. */
export async function postParagraphRestore(
  documentId: string, fromRevision: number, revision: number, blockId: string, api = createApi(),
): Promise<RevisionRestoreResult> {
  if (!inOrder(fromRevision, revision)) return { kind: "unavailable" };
  try {
    return labelled(await api("work.paragraph-restores.post", { params: { documentId }, query: undefined, body: { fromRevision, revision, blockId } }), revision);
  } catch {
    return { kind: "unavailable" };
  }
}
