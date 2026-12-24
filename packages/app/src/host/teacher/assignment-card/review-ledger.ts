import { useContext } from "react";
import { ReturnContext } from "../../shared/return-state";

type Mark = { revision: number | null; at: number | null };
type Submission = { documentId: string | null; revision: number; requestedMinute: string | null };

/** A hint scoped to a single confirmed session. Never cache the body, name, or note.
 * A new submission or a different revision needs its own review. */
export function createReviewLedger() {
  const marks = new Map<string, Mark>();
  return {
    remember(documentId: string, revision: number | null, reviewedAt?: string | null) {
      marks.set(documentId, { revision, at: reviewedAt ? Date.parse(reviewedAt) : null });
    },
    status(work: Submission): "pending" | "reviewed" | "unknown" {
      const mark = work.documentId && marks.get(work.documentId);
      if (!mark) return "unknown";
      if (mark.revision === null || mark.revision < work.revision) return "pending";
      if (mark.revision !== work.revision || mark.at === null || !Number.isFinite(mark.at)) return "unknown";
      // The time is withheld with the names: nothing says which came first.
      if (work.requestedMinute === null) return "unknown";
      return mark.at >= Date.parse(work.requestedMinute) ? "reviewed" : "pending";
    },
  };
}

export type ReviewLedger = ReturnType<typeof createReviewLedger>;
const sessions = new WeakMap<object, ReviewLedger>();
export function useReviewLedger() {
  const session = useContext(ReturnContext);
  if (!session) return null;
  let ledger = sessions.get(session);
  if (!ledger) {
    ledger = createReviewLedger();
    sessions.set(session, ledger);
  }
  return ledger;
}
