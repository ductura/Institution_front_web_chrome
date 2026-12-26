import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { annotationLabel } from "@/components/replay/replay-view";
import { kindTitle, type LookKind } from "./kinds";
import { n09Messages as m } from "./messages.hr";
import { sourceTag } from "./model";
import { quickReviewMessages as text } from "./quick-review/messages.hr";
import type { Submissions } from "./submissions";

export const CAPTION_SECONDS = 180;

// Use the same shown indices as the sheet. A change in the count of citations
// can also be a paragraph split. It does not establish a newly written citation.
export function captionReview(
  changes: readonly ReplayPlayerChange[],
  sources: readonly { index: number; citation?: unknown }[],
  sent: Submissions, gaps: readonly { beforeIndex: number }[], stopped: boolean,
) {
  const citations = new Set<number>();
  const references = new Set<number>();
  for (const event of sources) (event.citation ? citations : references).add(event.index);
  // A stopped reconstruction cannot place a pinned submission on its last readable change.
  const submissions = new Set([...sent.keys()].filter(index => !stopped || index < changes.length));
  const priority = [
    ...submissions,
    citations.values().next().value, references.values().next().value,
    changes.find(c => c.restore)?.index, changes.find(c => c.suggestion)?.index,
    changes.find(c => c.resolution)?.index,
  ].filter((index): index is number => index !== undefined);
  return { citations, references, submissions, priority, gaps: new Set(gaps.map(gap => gap.beforeIndex)) };
}

export type CaptionReview = ReturnType<typeof captionReview>;

/** Only facts attached to this change. A comment or a declaration cannot be placed by a nearby time. */
export function captionOf(review: CaptionReview, change: ReplayPlayerChange, kind: LookKind | undefined,
  session: number | undefined, gap: boolean): string {
  const { index } = change;
  const action = annotationLabel(change) ?? (change.resolution ? text.resolution
    : review.citations.has(index) ? text.citation
    : review.references.has(index) ? text.references
    : change.source !== "editor" ? sourceTag(change.source, change.pasteExternal).text
    : change.kind === "structure" && kind === "format" ? text.structure
    : kind ? kindTitle(kind) : null);
  return [
    session !== undefined && m.markerLabel(session),
    gap && m.sourceGap,
    action,
    review.submissions.has(index) && text.submitted,
  ].filter(Boolean).join(" – ");
}
