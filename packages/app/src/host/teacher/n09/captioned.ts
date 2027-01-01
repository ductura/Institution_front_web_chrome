import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { annotationLabel, fill } from "@/components/replay/replay-view";
import { eventMessages } from "./event.messages.hr";
import { kindTitle, type LookKind } from "./kinds";
import { n09Messages as m } from "./messages.hr";
import { sourceTag } from "./model";
import { quickReviewMessages as text } from "./quick-review/messages.hr";
import { reportedNote } from "./reported-note";
import type { Submissions } from "./submissions";

export const CAPTION_SECONDS = 180;

// Use the same shown indices as the sheet. A change in the count of citations
// can also be a paragraph split. It does not establish a newly written citation.
export function captionReview(
  changes: readonly ReplayPlayerChange[],
  sources: readonly Source[],
  sent: Submissions, gaps: readonly { beforeIndex: number }[], stopped: boolean,
  placed: Placed = {},
) {
  const citations = new Set<number>();
  const references = new Set<number>();
  for (const event of sources) (event.citation ? citations : references).add(event.index);
  // A stopped reconstruction cannot place a pinned submission on its last readable change.
  const submissions = new Set([...sent.keys()].filter(index => !stopped || index < changes.length));
  const moments = new Map<number, string[]>();
  const say = (index: number, sentence: string) => moments.set(index, [...moments.get(index) ?? [], sentence]);
  // One sentence per kind and change, always in this order; the submission is said last.
  const added = addedCitations(sources);
  for (const [index, count] of added) say(index, text.cited(count));
  // A stopped reconstruction cannot place what names its last readable change or one after it.
  const readable = (index: number) => !stopped || index < changes.length;
  const comments = new Map<number, Comment[]>();
  for (const comment of placed.comments ?? []) {
    if (readable(comment.index)) comments.set(comment.index, [...comments.get(comment.index) ?? [], comment]);
  }
  for (const [index, row] of comments) say(index, text.commented(row));
  const declarations = (placed.declarations ?? []).filter(readable);
  for (const index of declarations) say(index, text.declared);
  for (const index of submissions) say(index, text.submitted);
  // A browser report does not imply a pause or a broken chain. Sample
  // reports across the whole record, and title every one actually shown.
  const reported = changes.filter(c => c.stepsNotReceived).map(c => c.index);
  const priority = [
    ...submissions, ...declarations, ...spread(reported, 12),
    ...[...comments.keys()].sort((a, b) => a - b),
    ...spread([...added.keys()].sort((a, b) => a - b), 12),
    citations.values().next().value, references.values().next().value,
    changes.find(c => c.restore)?.index, changes.find(c => c.suggestion)?.index,
    changes.find(c => c.resolution)?.index,
  ].filter((index): index is number => index !== undefined);
  return { citations, references, submissions, moments, priority, beforeFirst: placed.beforeFirst, gaps: new Set(gaps.map(gap => gap.beforeIndex)) };
}

type Source = { index: number; source?: string; citation?: { beforeCount?: number; afterCount?: number } | undefined };
/** What the server's other reads say about the work, already placed on the record's shown changes. */
export type Placed = { beforeFirst?: boolean; comments?: readonly Comment[]; declarations?: readonly number[] };
type Comment = { index: number; role: "teacher" | "student"; reply?: boolean };

/** Citations gained in one change, per source. A split paragraph takes from one row and gives to another, so it adds none. */
export function addedCitations(sources: readonly Source[]): Map<number, number> {
  const net = new Map<string, { index: number; count: number }>();
  for (const { index, source, citation } of sources) {
    const count = (citation?.afterCount ?? 0) - (citation?.beforeCount ?? 0);
    if (!count) continue;
    const key = JSON.stringify([index, source]);
    net.set(key, { index, count: count + (net.get(key)?.count ?? 0) });
  }
  const added = new Map<number, number>();
  for (const { index, count } of net.values()) if (count > 0) added.set(index, count + (added.get(index) ?? 0));
  return added;
}

/** An even sample across the record, so a long one is not all moments from its start. */
function spread(indices: number[], limit: number): number[] {
  if (indices.length <= limit) return indices;
  return Array.from({ length: limit }, (_, i) => indices[Math.floor((i + 0.5) * indices.length / limit)]!);
}

export type CaptionReview = ReturnType<typeof captionReview>;

/** Only facts attached to this change. A comment or a declaration cannot be placed by a nearby time. */
export function captionOf(review: CaptionReview, change: ReplayPlayerChange, kind: LookKind | undefined,
  session: number | undefined, gap: boolean): string {
  const { index } = change;
  const moments = review.moments.get(index) ?? [];
  const counted = moments.some(sentence => sentence === text.cited(1) || sentence === text.cited(2));
  const action = annotationLabel(change) ?? (change.resolution ? text.resolution
    : counted ? null
    : review.citations.has(index) ? text.citation
    : review.references.has(index) ? text.references
    : change.source !== "editor" ? sourceTag(change.source, change.pasteExternal).text
    : change.kind === "structure" && kind === "format" ? text.structure
    : kind ? kindTitle(kind) : null);
  const reported = change.stepsNotReceived &&
    fill(messagesHr.replay.stepsNotReceivedText, { n: index }) + " " + reportedNote(change.interruption);
  return sentences([index === 1 && review.beforeFirst && text.beforeFirst, session !== undefined && m.markerLabel(session),
    gap && m.sourceGap, reported, action, ...moments]);
}

/** Whole sentences, one after another, with no dash or dot between them. */
export function sentences(parts: readonly (string | false | null | undefined)[]): string {
  return parts.flatMap(part => part ? [eventMessages.sentence(part)] : []).join(" ");
}
