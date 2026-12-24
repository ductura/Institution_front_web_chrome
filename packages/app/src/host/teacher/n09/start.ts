import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { sessionForTarget, type ReplayTarget } from "../../shared/replay-entry/entry";
import type { SessionSpan } from "./model";

type Start = { index: number; paragraph: string | null };

/** A target is a hint, never a new replay step. Only seek within verified changes.
 * A paragraph may have been deleted, so look it up in the record rather than the final sheet. */
export function replayStart(
  target: ReplayTarget | null,
  changes: readonly Pick<ReplayPlayerChange, "index" | "blockIds" | "segment">[],
  spans: readonly SessionSpan[],
): Start | null {
  if (target === null || changes.length === 0) return null;
  if (target.kind === "revision") {
    // Time machine revision r ends at segmentHashes[r - 1]. Each segment
    // may contain multiple verified steps, or none. Never round to a neighbour.
    if (!Number.isSafeInteger(target.revision) || target.revision < 1) return null;
    const last = changes.findLast(change => change.segment === target.revision - 1);
    return last ? { index: last.index, paragraph: null } : null;
  }
  if (target.kind === "paragraph") {
    // Show the latest wording for sentence review. Play then starts from this paragraph's first step.
    for (let i = changes.length - 1; i >= 0; i--) {
      const change = changes[i]!;
      if (change.blockIds.includes(target.id)) return { index: change.index, paragraph: target.id };
    }
    return null;
  }
  if (target.kind === "step") {
    if (target.index !== 0 && !changes.some((change) => change.index === target.index)) return null;
    return { index: target.index, paragraph: null };
  }
  const number = sessionForTarget(target, spans);
  const span = spans.find((s) => s.number === number);
  return span ? { index: span.first, paragraph: null } : null;
}
