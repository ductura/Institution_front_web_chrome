import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";

import { blockStep } from "./block-step";

type Documents = { documentAt: (index: number) => unknown; documentBefore: (index: number) => unknown };
type Change = Pick<ReplayPlayerChange, "index" | "kind" | "studio" | "suggestion" | "restore">;

/**
 * The changes that added a new, empty paragraph and nothing else (decision of 22 December 2026). A change of the text, a mark
 * set on it and a change that already has a name of its own never ask for the documents.
 */
export function newParagraphs(changes: readonly Change[], texts: ReadonlyMap<number, { removed: string; inserted: string }>, documents: Documents): ReadonlySet<number> {
  const found = new Set<number>();
  for (const c of changes) {
    if (c.kind !== "structure" || c.studio !== undefined || c.suggestion !== undefined || c.restore !== undefined) continue;
    const text = texts.get(c.index);
    if (text !== undefined && (text.removed !== "" || text.inserted !== "")) continue;
    if (blockStep(documents.documentBefore(c.index), documents.documentAt(c.index)) === "paragraph") found.add(c.index);
  }
  return found;
}
