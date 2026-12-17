import type { N11Block } from "../n11/model";
import { wordsOf } from "./facts-model";

// Only the comparison's original blocks count. A paired edit contributes once on each side.
export function versionCounts(blocks: readonly N11Block[]) {
  let before = 0, after = 0;
  for (const block of blocks) {
    if (block.kind === "heading") continue;
    const words = wordsOf([block.text]);
    if (block.change !== "added") before += words;
    if (block.change !== "removed") after += words;
  }
  return { before, after };
}

// One comparison supplies both counts. If only one older version needs counting,
// pair it with the receipt so opening it for reading can reuse the result.
export function nextCountPair(visible: readonly number[], latest: number, known: ReadonlyMap<number, number | null>, hasCurrent: boolean) {
  const [newer, older] = visible.filter((v) => v < latest && !known.has(v));
  if (newer === undefined) return null;
  if (older === undefined || (!hasCurrent && !known.has(latest))) return { from: newer, to: latest };
  return { from: Math.min(older, newer), to: Math.max(older, newer) };
}
