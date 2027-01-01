// STE-NOV-3: the feedback on one work through all its versions. A version is a submission from the student's own
// history; every return and the published assessment belong to the latest version submitted before them (feedback
// before the first submission stands on its own). Newest version first, its feedback oldest first, as it came.
// Nothing is guessed: a version without feedback says so, and no grade, percentage or rank is computed here.
import type { HistoryEvent } from "../submission/history/contract";
import type { ReturnItem } from "./contract";

export type FeedbackItem =
  | { readonly kind: "return"; readonly at: string; readonly comment: string; readonly dueAt: string | null }
  | { readonly kind: "assessment"; readonly at: string; readonly feedback: string | null; readonly corrected: boolean; readonly byCriterion?: boolean };

export type VersionFeedback = {
  /** 1 for the first submission, in the order the student submitted. */
  readonly n: number;
  readonly submittedAt: string;
  readonly afterDeadline: boolean;
  /** When the student withdrew this submission; null when it stands. */
  readonly withdrawnAt: string | null;
  readonly feedback: readonly FeedbackItem[];
};

export type FeedbackHistory = {
  readonly versions: readonly VersionFeedback[];
  /** Feedback sent before any submission (a return of a draft); empty when there is none. */
  readonly beforeFirst: readonly FeedbackItem[];
};

/** The published assessment as the history needs it; null before a publication. */
export type PublishedFeedback = { readonly at: string; readonly feedback: string | null; readonly corrected: boolean; readonly byCriterion?: boolean } | null;

const byTime = (a: { at: string }, b: { at: string }) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0);

export function feedbackHistory(events: readonly HistoryEvent[], returns: readonly ReturnItem[], published: PublishedFeedback): FeedbackHistory {
  const submissions = events.filter((e) => e.kind === "submission").slice().sort(byTime);
  const withdrawn = new Map(events.filter((e) => e.kind === "withdrawal").map((e) => [e.submissionId, e.at]));
  const items: FeedbackItem[] = [
    ...returns.map((r): FeedbackItem => ({ kind: "return", at: r.at, comment: r.comment, dueAt: r.dueAt })),
    ...(published === null ? [] : [{ kind: "assessment", at: published.at, feedback: published.feedback, corrected: published.corrected, ...(published.byCriterion ? { byCriterion: true } : {}) } as const]),
  ].sort(byTime);
  const buckets: FeedbackItem[][] = submissions.map(() => []);
  const beforeFirst: FeedbackItem[] = [];
  for (const item of items) {
    let owner = -1;
    for (let i = 0; i < submissions.length; i++) if ((submissions[i]?.at ?? "") <= item.at) owner = i;
    (owner < 0 ? beforeFirst : buckets[owner]!).push(item);
  }
  const versions = submissions.map((s, i): VersionFeedback => ({
    n: i + 1, submittedAt: s.at, afterDeadline: s.kind === "submission" && s.afterDeadline,
    withdrawnAt: withdrawn.get(s.submissionId) ?? null, feedback: buckets[i] ?? [],
  }));
  return { versions: versions.reverse(), beforeFirst };
}

/** True when there is no version and no feedback at all: the page shows its empty state. */
export const isEmpty = (h: FeedbackHistory): boolean => h.versions.length === 0 && h.beforeFirst.length === 0;
