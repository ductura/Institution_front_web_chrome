import type { CommentThread } from "@/client/comments";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import type { SubmissionEvent } from "./submissions";

type Timing = { threadId: string; commentId: string; revision: number };
type RecordView = Pick<Extract<ReplayPlayer, { ok: true }>, "entries" | "total" | "end">;
export type ReviewAnchor = { index: number; submission: boolean; comment: boolean };

/** A student's list dates only the opening comment. For a teacher require both authorised reads. */
export function commentRevisions(
  role: "student" | "teacher", threads: readonly CommentThread[], timings?: readonly Timing[],
): number[] {
  const values = new Set<number>();
  const visible = (comment: CommentThread["comments"][number] | undefined) =>
    comment?.deletedWindow === null && typeof comment.body === "string" && comment.body.trim().length > 0;
  if (role === "student") {
    for (const thread of threads) {
      if (thread.revision !== null && visible(thread.comments[0])) values.add(thread.revision);
    }
  } else {
    const byId = new Map(threads.map(thread => [thread.id, thread]));
    for (const row of timings ?? []) {
      const thread = byId.get(row.threadId);
      const comment = thread?.comments.find(item => item.id === row.commentId);
      if (!thread || !comment || !visible(comment)) continue;
      if (comment === thread.comments[0] && thread.revision !== row.revision) continue;
      values.add(row.revision);
    }
  }
  return [...values].filter(value => Number.isSafeInteger(value) && value > 0);
}

/** A revision ends at its own last step. Never round to another revision or across an unreadable interval. */
export function reviewAnchors(
  record: RecordView, documentId: string, submissions: readonly SubmissionEvent[],
  comments: readonly number[], shownOf: (step: number) => number,
): ReviewAnchor[] {
  if (record.end !== "complete" || record.total === 0 || !documentId) return [];
  const withdrawn = new Set(submissions.filter(s => s.kind === "withdrawal").map(s => s.submissionId));
  const sent = new Set(submissions.filter(s => s.kind === "submission" && s.submissionId && !withdrawn.has(s.submissionId)
    && s.documentId === documentId).map(s => s.revision));
  if (!sent.size && !comments.length) return [];
  const discussed = new Set(comments);
  const items: ReviewAnchor[] = [];
  let previous = 0;
  for (const entry of record.entries) {
    if (entry.entry === "gap" || entry.change.stepsNotReceived) return [];
    const { index, segment } = entry.change;
    previous += 1;
    if (index !== previous || !Number.isSafeInteger(segment) || segment < 0) return [];
    const next = record.entries[index];
    if (next?.entry === "change") {
      if (next.change.segment < segment) return [];
      if (next.change.segment === segment) continue;
    }
    const revision = segment + 1;
    const submission = sent.has(revision);
    const comment = discussed.has(revision);
    if (!submission && !comment) continue;
    const shown = shownOf(index);
    if (!Number.isSafeInteger(shown) || shown < 1 || shown > index) continue;
    if (index < record.total && shownOf(index + 1) === shown) continue;
    items.push({ index: shown, submission, comment });
  }
  return previous === record.total ? items : [];
}
