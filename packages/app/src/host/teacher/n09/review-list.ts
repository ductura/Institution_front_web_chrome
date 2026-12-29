import type { ReviewAnchor } from "./review-anchors";
import type { LookKind } from "./kinds";
import { kindMessages } from "./messages.hr";
import { madeMessages } from "./made/messages.hr";
import { reviewListMessages as t } from "./review-list.messages.hr";

export type ReviewList = {
  role: "student" | "teacher";
  revisions: readonly number[];
  total: number;
  kinds: ReadonlyMap<number, LookKind>;
  sources: readonly { index: number; number: number; added: boolean; citation?: object }[];
};

// Every distinct authorised revision must have its own displayed boundary.
// Never silently use an earlier comment when a later boundary was lost.
export function reviewBoundary(items: readonly ReviewAnchor[], list: ReviewList): number | null {
  if (!list.revisions.length || list.kinds.size !== list.total) return null;
  let latest = 0;
  let count = 0;
  for (const item of items) {
    if (!item.comment) continue;
    if (!Number.isSafeInteger(item.index) || item.index <= latest) return null;
    latest = item.index;
    count++;
  }
  if (count !== list.revisions.length || latest > list.total) return null;
  for (const { index, number } of list.sources) {
    if (!Number.isSafeInteger(index) || index < 1 || index > list.total || !Number.isSafeInteger(number) || number < 1) return null;
  }
  for (let i = latest + 1; i <= list.total; i++) if (!list.kinds.has(i)) return null;
  return latest;
}

// Use the same displayed step numbers, kinds and source numbers as the review.
// No comment bodies, work text, bibliographic fields or document identifiers.
export function reviewText(items: readonly ReviewAnchor[], list: ReviewList): string | null {
  const start = reviewBoundary(items, list);
  if (!start) return null;
  const lines = [t.start(start), t[list.role], t.limit, t.range, "", t.changes];
  if (start === list.total) lines.push(t.empty);
  for (let first = start + 1; first <= list.total;) {
    const kind = list.kinds.get(first);
    if (!kind) return null;
    let last = first;
    while (last < list.total && list.kinds.get(last + 1) === kind) last++;
    lines.push(t.span(first, last, kindMessages.title[kind]));
    first = last + 1;
  }
  lines.push("", t.sources, t.reference);
  const none = lines.length;
  for (const { index, number, added, citation } of list.sources) {
    if (index <= start) continue;
    lines.push(citation ? madeMessages.citationAction(number, index) : madeMessages.sourceAction(number, added, index));
  }
  if (none === lines.length) lines.push(t.noSources);
  return lines.join("\n");
}
