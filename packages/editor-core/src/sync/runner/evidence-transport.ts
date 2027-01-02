/**
 * F-8 3d-2a (DAN-285): the drain runner's transport and verifier for a
 * document with evidence, over the commit route of 3c.
 *
 * - The stored bytes of the segment and of the document go out exactly as the
 *   journal keeps them (`commitEvidence` base64-encodes them); nothing is
 *   serialised again, and the time of each step never leaves the browser (I4).
 * - A row that is not a segment is refused without a request.
 * - A receipt counts only when its `segmentHash` is the hash the journal stored
 *   with the row that was sent, never one taken from the answer (I5).
 * - DAN-595: the `Ductus-Protocol` state comes from the caller. The browser
 *   passes the tab's one state (`evidence-session-deps.ts`), so a 426 to "2"
 *   keeps every work opened in this tab on "1" until a reload and touches no
 *   other tab (QA c.6730803432). Without one, the transport keeps its own.
 * - WEB-429-SYNC: a 429 is `rate_limited` with the raw Retry-After of that
 *   answer, whatever its body; the runner stores the wait (`retry-after.ts`).
 */

import {
  commitEvidence,
  createCommitProtocol,
  type CommitProtocol,
  createReceiptVerifier,
  type FetchLike,
  type OpenedWork,
} from "../../../../../src/client/evidence-ingest";
import { browserTransport } from "../../../../../src/client/api";
import type { QueuedRow, SignedCommitReceiptVerifier } from "../drain";
import type { QueuedTransaction } from "../journal-types";
import type { CommitTransport } from "./drain-runner";
import { matchesWorkOpening, type VerifiedWorkOpening } from "../../serverSync/work-opening";

export function createEvidenceTransport(
  fetchImpl?: FetchLike,
  protocol: CommitProtocol = createCommitProtocol(),
  work?: VerifiedWorkOpening,
): CommitTransport<QueuedTransaction> {
  return async (documentId, tx) => {
    if (tx?.kind !== "EVIDENCE_SEGMENT") return { status: "invalid_document" };
    // Keep the bytes used by the verifier and the request identical.
    if (work) {
      tx = { ...tx, segment: new Uint8Array(tx.segment), document: new Uint8Array(tx.document) };
      if (!await matchesWorkOpening(work, documentId, tx)) return { status: "invalid_document" };
    }
    // The last answer's status and Retry-After, read before createApi takes the body.
    const seen: { status: number; retryAfter: string | null } = { status: 0, retryAfter: null };
    const base: FetchLike = fetchImpl ?? browserTransport;
    const watched: FetchLike = async (input, init) => {
      seen.status = 0;
      seen.retryAfter = null;
      const response = await base(input, init);
      seen.status = response?.status ?? 0;
      if (seen.status === 429) {
        try {
          seen.retryAfter = response.headers.get("retry-after");
        } catch {
          seen.retryAfter = null;
        }
      }
      return response;
    };
    const outcome = await commitEvidence({
      documentId,
      clientTransactionId: tx.clientTransactionId,
      baseRevision: tx.baseRevision,
      segment: tx.segment,
      document: tx.document,
      // KR-V4-RESOLUTION: the row's own resolution, the same one on every retry of it.
      ...(tx.resolution === undefined ? {} : { resolution: tx.resolution }),
      ...(tx.stepsNotReceived === undefined ? {} : { stepsNotReceived: tx.stepsNotReceived }),
      ...(tx.interruption === undefined ? {} : { interruption: tx.interruption }),
    }, watched, protocol);
    // A real HTTP error (including 5xx) must keep its own error indication.
    if (outcome.status === "transport_error" && seen.status === 0) return { ...outcome, unanswered: true };
    return seen.status === 429 ? { status: "rate_limited", retryAfter: seen.retryAfter } : outcome;
  };
}

/** `verifyFor` of the drain runner: each sent row with its own stored segment hash. */
export function evidenceVerifierFor(
  work: Pick<OpenedWork, "evidenceDomainId" | "receiptKeys">,
): (sent: QueuedRow) => SignedCommitReceiptVerifier {
  return (sent) => createReceiptVerifier(work, (clientTransactionId) =>
    sent.tx.kind === "EVIDENCE_SEGMENT" && sent.tx.clientTransactionId === clientTransactionId
      ? sent.tx.segmentHash
      : null);
}
