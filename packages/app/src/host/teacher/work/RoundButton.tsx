"use client";

// ED-CIJELI D34 (mentor3.js:111-129 m3in): "Pregled runde" in the teacher's aside. The comment counts come from the
// threads the page has already read; the review flags and the origin shares have no read here, so the dialog says
// "nedostupno" for them (never a guess). The round number is 1: the comments route carries no round.
import { Button } from "@ductura/ui";

import type { CommentThread } from "@/client/comments";
import type { RoundSummary } from "@/components/editor/diff/SubmissionComparisonDialogs";
import { comparisonHr as t } from "@/components/editor/diff/messages.hr";

import { useMentorCompare } from "../../editor/right/MentorCompare";

/** Counts of the threads; null while they are not read. */
export function roundSummaryOf(threads: readonly CommentThread[] | null): RoundSummary {
  return {
    comments: threads === null ? null : {
      done: threads.filter((x) => x.state === "resolved").length,
      open: threads.filter((x) => x.state === "open").length,
      answered: threads.filter((x) => x.state === "answered").length,
      student: threads.filter((x) => x.comments[0]?.role === "student").length,
    },
    flags: null,
    origin: null,
  };
}

export function RoundButton({ documentId, replayHref, threads }: {
  documentId: string; replayHref: string; threads: readonly CommentThread[] | null;
}) {
  const cmp = useMentorCompare({ documentId, replayHref, round: { number: 1, summary: roundSummaryOf(threads) } });
  return <>
    {cmp.compare}
    <Button size="dense" tone="secondary" onClick={cmp.onRound}>{t.round}</Button>
    {cmp.dialogs}
  </>;
}
