"use client";

// ED-CIJELI D34 (mentor3.js:111-129 m3in): "Pregled runde" in the teacher's aside. The comment counts come from the
// threads the page has already read; the flags come from the page's own text elements and gaps; the origin shares have no read here, so the dialog says
// "nedostupno" for them (never a guess). The round number is 1: the comments route carries no round.
import { Button } from "@ductura/ui";

import type { CommentThread } from "@/client/comments";
import type { RoundSummary } from "@/components/editor/diff/SubmissionComparisonDialogs";
import { comparisonHr as t } from "@/components/editor/diff/messages.hr";

import { useMentorCompare } from "../../editor/right/MentorCompare";
import { useRound } from "../../editor/work/review/ReviewHost";
import { reviewHostHr } from "../../editor/work/review/messages.hr";
import { roundNotice } from "../../editor/work/review/review-model";
import type { Elements } from "../text-elements/model";

const plural = (n: number, one: string, few: string, many: string) => {
  const last = n % 10, tens = n % 100;
  return last === 1 && tens !== 11 ? one : last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? few : many;
};

/**
 * "Što je sustav označio" from what the teacher's page has already read: citations whose source the document does
 * not hold (the open places) and the gaps the process summary lists (marks left for checking). Null when neither
 * was read; the sections that need the check config or the provenance route stay out (never a guess).
 */
export function roundFlagsOf(elements: Elements | null, gaps: number | null): RoundSummary["flags"] {
  if (elements === null && gaps === null) return null;
  const open = elements ? elements.blocks.reduce((n, b) => n + b.pieces.filter((p) => p.kind === "open").length, 0) : 0;
  const rows: { count: number; text: string }[] = [
    { count: open, text: plural(open, "navod upućuje na izvor kojeg nema u popisu", "navoda upućuju na izvor kojeg nema", "navoda upućuje na izvor kojeg nema") },
    { count: gaps ?? 0, text: plural(gaps ?? 0, "mjesto je označeno za provjeru", "mjesta su označena za provjeru", "mjesta je označeno za provjeru") },
  ];
  return rows.filter((r) => r.count > 0);
}

/** Counts of the threads; null while they are not read. */
export function roundSummaryOf(threads: readonly CommentThread[] | null, flags: RoundSummary["flags"] = null): RoundSummary {
  return {
    comments: threads === null ? null : {
      done: threads.filter((x) => x.state === "resolved").length,
      open: threads.filter((x) => x.state === "open").length,
      answered: threads.filter((x) => x.state === "answered").length,
      student: threads.filter((x) => x.comments[0]?.role === "student").length,
    },
    flags,
    origin: null,
  };
}

export function RoundButton({ documentId, replayHref, threads, elements = null, gaps = null }: {
  documentId: string; replayHref: string; threads: readonly CommentThread[] | null;
  /** The text elements and the count of gaps the page has read; null while not read. */
  elements?: Elements | null; gaps?: number | null;
}) {
  // ED-CIJELI D35 (mentor3.js banner): the round number is the highest live revision request; 1 while none is read.
  const view = useRound(documentId);
  const notice = roundNotice(view, "teacher", reviewHostHr.roundNotice);
  const cmp = useMentorCompare({ documentId, replayHref, round: { number: view.kind === "none" ? 1 : view.round, summary: roundSummaryOf(threads, roundFlagsOf(elements, gaps)) } });
  return <>
    {notice && <p role="status"><strong>{notice}</strong> {reviewHostHr.roundNoticeHint}</p>}
    {cmp.compare}
    <Button size="dense" tone="secondary" onClick={cmp.onRound}>{t.round}</Button>
    {cmp.dialogs}
  </>;
}
