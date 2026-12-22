// The real port of "changes since the last review" (WEB-1704): the generated client of src/client
// (createApi over the contract extract). It reads always; it marks reviewed only when the contract
// has the review route, otherwise markReviewed is absent and the card hides the action.
import { createApi, RESPONSES } from "../../../../../../src/client/api.ts";

import type { ChangesPort, ChangesRead, ReviewMark } from "./model";

type Call = ReturnType<typeof createApi>;

const READ_ROUTE = "work.changes-since-review.get";
const STRUCTURED_ROUTE = "work.changes-since-review-structured.get";
const REVIEW_ROUTE = "work.review.post";
const SEEN_REVIEW_ROUTE = "work.review-second.post";

export async function readChanges(documentId: string, call: Call = createApi()): Promise<ChangesRead> {
  try {
    const answer = await call(READ_ROUTE, { params: { documentId }, query: undefined, body: undefined });
    if (answer.ok) return { kind: "ready", snapshot: answer.body };
    return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Marks the revision the teacher saw. Only a 404 falls back to the older route, which has no body and marks
 *  the current revision: that is a server without the new route, and a work the caller may not review is a 404
 *  there too. Any other refusal is final: sent again without the revision, it could mark one nobody has seen. */
export async function markChangesReviewed(documentId: string, seenRevision: number, call: Call = createApi()): Promise<ReviewMark> {
  try {
    const params = { documentId };
    const seen = await call(SEEN_REVIEW_ROUTE, { params, query: undefined, body: { reviewedRevision: seenRevision } });
    const answer = !seen.ok && seen.status === 404 ? await call(REVIEW_ROUTE, { params, query: undefined, body: undefined }) : seen;
    if (answer.ok) return { kind: "marked", reviewedRevision: answer.body.reviewedRevision, reviewedAt: answer.body.reviewedAt };
    if (answer.status === 401) return { kind: "signedOut" };
    // A refused request (4xx) was not recorded; a 5xx or no answer leaves it unknown.
    return answer.status >= 400 && answer.status < 500 ? { kind: "rejected" } : { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

async function readStructuredChanges(documentId: string, call: Call): Promise<ChangesRead> {
  try {
    const answer = await call(STRUCTURED_ROUTE, { params: { documentId }, query: undefined, body: undefined });
    if (answer.ok) return { kind: "ready", snapshot: answer.body };
    if (answer.status === 404) return readChanges(documentId, call);
    return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Builds the port; the review action exists only when the contract knows its route. */
export function changesPortFor(
  call: () => Call = () => createApi(),
  hasRoute: (id: string) => boolean = (id) => RESPONSES.has(id),
  { structured = false }: { structured?: boolean } = {},
): ChangesPort {
  const read = structured && hasRoute(STRUCTURED_ROUTE)
    ? (documentId: string) => readStructuredChanges(documentId, call())
    : (documentId: string) => readChanges(documentId, call());
  if (!hasRoute(REVIEW_ROUTE)) return { read };
  return { read, markReviewed: (documentId, seenRevision) => markChangesReviewed(documentId, seenRevision, call()) };
}

export const changesPort: ChangesPort = changesPortFor();
export const teacherDetailChangesPort: ChangesPort = changesPortFor(undefined, undefined, { structured: true });
