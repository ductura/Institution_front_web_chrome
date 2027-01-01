// STE-NOV-3: the reads behind "Povratne informacije", put together. The student's history of submissions gives the
// versions; the returns and the published assessment give the feedback. The work's document comes from a return
// when there is one, else from the signed receipt. Signed out anywhere is signed out; any read that fails makes the
// whole history "unavailable", never a shorter one.
import type { AssessmentRead } from "../rubric/assessment";
import type { HistoryRead } from "../submission/history/contract";
import type { ReturnsRead } from "./contract";
import { feedbackHistory, type FeedbackHistory, type PublishedFeedback } from "./model";

export type DocumentRead = { readonly kind: "ready"; readonly documentId: string | null } | { readonly kind: "signedOut" } | { readonly kind: "unavailable" };

export type FeedbackDeps = {
  readonly history: (assignmentId: string) => Promise<HistoryRead>;
  readonly returns: (assignmentId: string) => Promise<ReturnsRead>;
  /** The document of the submitted work, from its signed receipt; null when nothing is submitted. */
  readonly document: (assignmentId: string) => Promise<DocumentRead>;
  readonly published: (documentId: string) => Promise<AssessmentRead>;
};

export type FeedbackRead = { readonly kind: "ready"; readonly history: FeedbackHistory } | { readonly kind: "signedOut" } | { readonly kind: "unavailable" };

const SIGNED_OUT = { kind: "signedOut" } as const;
const UNAVAILABLE = { kind: "unavailable" } as const;

function publishedOf(read: AssessmentRead): PublishedFeedback | "signedOut" | "unavailable" {
  if (read.kind === "ready") {
    // The texts for single criteria are shown with the assessment itself; here only that there are some.
    const byCriterion = Array.isArray(read.written) && read.written.some((e) => e?.notApplicable === true || (typeof e?.explanation === "string" && e.explanation.trim() !== ""));
    return { at: read.publishedAt, feedback: read.feedback, corrected: read.corrected, ...(byCriterion ? { byCriterion } : {}) };
  }
  // No publication yet, or no work the teacher could assess: nothing published, nothing invented.
  if (read.kind === "empty" || read.kind === "notFound") return null;
  return read.kind;
}

export async function readFeedback(deps: FeedbackDeps, assignmentId: string): Promise<FeedbackRead> {
  try {
    const [history, returns] = await Promise.all([deps.history(assignmentId), deps.returns(assignmentId)]);
    if (history.kind === "session-expired" || returns.kind === "signedOut") return SIGNED_OUT;
    if (history.kind !== "ready" || returns.kind !== "ready") return UNAVAILABLE;
    const events = history.history.events;
    let documentId = returns.returns[0]?.documentId ?? null;
    if (documentId === null && events.some((e) => e.kind === "submission")) {
      const doc = await deps.document(assignmentId);
      if (doc.kind !== "ready") return doc.kind === "signedOut" ? SIGNED_OUT : UNAVAILABLE;
      documentId = doc.documentId;
    }
    let published: PublishedFeedback = null;
    if (documentId !== null) {
      const p = publishedOf(await deps.published(documentId));
      if (p === "signedOut") return SIGNED_OUT;
      if (p === "unavailable") return UNAVAILABLE;
      published = p;
    }
    return { kind: "ready", history: feedbackHistory(events, returns.returns, published) };
  } catch {
    return UNAVAILABLE;
  }
}
