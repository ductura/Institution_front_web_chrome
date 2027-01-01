import type { CommentThread } from "@/client/comments";
import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { nodeText } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { resolveTextAnchor } from "@/domain/collaboration";

export type Range = { from: number; to: number };

/** The revision the record has reached at a raw step: only the last step of a segment completes its revision. */
export function reachedRevision(entries: readonly ReplayPlayerEntry[], step: number) {
  let reached = 0;
  let segment: number | null = null;
  for (const entry of entries) {
    if (entry.entry !== "change") continue;
    if (entry.change.index > step) return entry.change.segment === segment ? reached - 1 : reached;
    segment = entry.change.segment;
    reached = segment + 1;
  }
  return reached;
}

export type StepComment = { thread: CommentThread; placed: boolean };

/** The threads that exist at a revision. One is marked only where the text of the step holds its exact anchor. */
export function stepComments(threads: readonly CommentThread[], nodes: readonly DocumentNodeV3[], revision: number) {
  const byId = new Map(nodes.map(node => [node.id as string, node]));
  const ranges = new Map<string, Range[]>();
  const rows: StepComment[] = [];
  for (const thread of threads) {
    const first = thread.comments[0];
    if (!first?.body || first.deletedWindow !== null) continue;
    if (thread.revision !== null && thread.revision > revision) continue;
    const node = thread.revision === null || !thread.anchor ? undefined : byId.get(thread.anchor.nodeId);
    const place = node && resolveTextAnchor(thread.anchor!, node.id, nodeText(node));
    const placed = place?.status === "exact";
    if (placed) ranges.set(node!.id, [...ranges.get(node!.id) ?? [], { from: place.start, to: place.end }]);
    rows.push({ thread, placed });
  }
  // The sheet takes ordered ranges that do not cross.
  for (const [id, list] of ranges) {
    const merged: Range[] = [];
    for (const range of list.sort((a, b) => a.from - b.from)) {
      const last = merged.at(-1);
      if (last && range.from <= last.to) last.to = Math.max(last.to, range.to);
      else merged.push({ ...range });
    }
    ranges.set(id, merged);
  }
  return { ranges, rows: rows.sort((a, b) => a.thread.number - b.thread.number) };
}
