// R4-USPOREDBA-PAR: which removed block became which added one, one rule for every comparison of versions. Between two unchanged blocks a comparison
// holds some removed blocks and some added ones; pairing them by their place says that a paragraph turned
// into its neighbour as soon as one of them is deleted. They are paired by the words they share instead.

/** Two blocks are one reworded block when at least half of their words are the same. */
const SAME_BLOCK = 0.5;
/** The most pairs looked at in one run; beyond it nothing is paired, which is longer but still true. */
export const MAX_BLOCK_PAIRS = 250_000;

type Bag = { readonly size: number; readonly counts: ReadonlyMap<string, number> };

function bagOf(text: string): Bag {
  const counts = new Map<string, number>();
  const words = text.toLocaleLowerCase("hr").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return { size: words.length, counts };
}

/** The share of words two blocks have in common, from 0 to 1; how often a word stands counts too. */
function likeness(a: Bag, b: Bag): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.counts.size <= b.counts.size ? [a, b] : [b, a];
  let shared = 0;
  for (const [word, count] of small.counts) shared += Math.min(count, large.counts.get(word) ?? 0);
  return (2 * shared) / (a.size + b.size);
}

/** A block as the comparisons know it: its text and, where the source tells it, its kind and heading level. */
export type PairedBlock = { readonly text: string; readonly kind?: string; readonly level?: number };

const sameKind = (a: PairedBlock, b: PairedBlock): boolean => a.kind === b.kind && a.level === b.level;

/**
 * The pairs [index in `removed`, index in `added`] of blocks of one place that are the same block reworded, in
 * order and never crossing. A block without a pair was only removed or only added. One removed and one added block
 * of the same kind are the same block, whatever its new words. Of several, those are paired that share the most
 * words; nothing is guessed for blocks that have less than half of their words in common.
 */
export function pairBlocks(removed: readonly PairedBlock[], added: readonly PairedBlock[], maxPairs = MAX_BLOCK_PAIRS): [number, number][] {
  const n = removed.length, m = added.length;
  if (n === 1 && m === 1) return sameKind(removed[0]!, added[0]!) ? [[0, 0]] : [];
  if (n === 0 || m === 0 || n * m > maxPairs) return [];
  const a = removed.map((block) => bagOf(block.text)), b = added.map((block) => bagOf(block.text));
  const like = new Float64Array(n * m);
  const best = new Float64Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const alike = sameKind(removed[i]!, added[j]!) ? likeness(a[i]!, b[j]!) : 0;
      like[i * m + j] = alike;
      const skip = Math.max(best[(i + 1) * (m + 1) + j]!, best[i * (m + 1) + j + 1]!);
      best[i * (m + 1) + j] = alike < SAME_BLOCK ? skip : Math.max(skip, alike + best[(i + 1) * (m + 1) + j + 1]!);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    const here = best[i * (m + 1) + j]!, alike = like[i * m + j]!;
    if (alike >= SAME_BLOCK && here === alike + best[(i + 1) * (m + 1) + j + 1]!) pairs.push([i++, j++]);
    else if (here === best[(i + 1) * (m + 1) + j]!) i++;
    else j++;
  }
  return pairs;
}

/** What stood before and what stands after at one place; an unchanged block is both. */
export type PairedRow<T> = { readonly before?: T; readonly after?: T };

/** The blocks of a server comparison as rows: unchanged ones, reworded ones with both texts, and the rest removed or added. */
export function pairedRows<T extends PairedBlock & { readonly change: "unchanged" | "removed" | "added" }>(blocks: readonly T[]): PairedRow<T>[] {
  const rows: PairedRow<T>[] = [];
  let removed: T[] = [], added: T[] = [];
  const flush = () => {
    let i = 0, j = 0;
    for (const [pairedRemoved, pairedAdded] of pairBlocks(removed, added)) {
      for (; i < pairedRemoved; i++) rows.push({ before: removed[i]! });
      for (; j < pairedAdded; j++) rows.push({ after: added[j]! });
      rows.push({ before: removed[i++]!, after: added[j++]! });
    }
    for (; i < removed.length; i++) rows.push({ before: removed[i]! });
    for (; j < added.length; j++) rows.push({ after: added[j]! });
    removed = [];
    added = [];
  };
  for (const block of blocks) {
    if (block.change === "removed") {
      // The server names the removed blocks of a place before its added ones: a removal after an addition is another place.
      if (added.length > 0) flush();
      removed.push(block);
    } else if (block.change === "added") added.push(block);
    else {
      flush();
      rows.push({ before: block, after: block });
    }
  }
  flush();
  return rows;
}

/** Only the changed blocks, as the text before and the text after. */
export function changedRows(blocks: Parameters<typeof pairedRows>[0]): { before?: string; after?: string }[] {
  return pairedRows(blocks).filter((row) => row.before !== row.after)
    .map(({ before, after }) => ({ ...(before && { before: before.text }), ...(after && { after: after.text }) }));
}
