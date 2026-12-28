import type { Highlight } from "./comparison";

const WORDS = /[\p{L}\p{N}]+/gu;
/** Words this short stand in two different sentences by chance. */
const SHORT_WORD = 4;
const CHANCE_WORDS = 2;
/** A neighbour with fewer changed words is a small correction, read well beside the word that stayed. */
const REWRITE_WORDS = 3;

/** One change: the characters it took from the earlier text and those it put in the later one. */
type Change = { readonly was: readonly [number, number]; readonly is: readonly [number, number] };

/** The changes in order, or null when text of the block went on in another one and the two texts do not part evenly. */
function changesOf(before: string, removed: readonly Highlight[], after: string, added: readonly Highlight[]): Change[] | null {
  const out: Change[] = [];
  let was = 0;
  let is = 0;
  let r = 0;
  let a = 0;
  while (r < removed.length || a < added.length) {
    const same = Math.min((removed[r]?.from ?? Infinity) - was, (added[a]?.from ?? Infinity) - is);
    if (before.slice(was, was + same) !== after.slice(is, is + same)) return null;
    was += same;
    is += same;
    const start = [was, is] as const;
    while (removed[r]?.from === was) was = removed[r++]!.to;
    while (added[a]?.from === is) is = added[a++]!.to;
    out.push({ was: [start[0], was], is: [start[1], is] });
  }
  return before.slice(was) === after.slice(is) ? out : null;
}

/** Changes with only a space, a mark or a word or two that stayed by chance between them become one, so a rewritten
 * sentence reads as the old words and then the new ones. `atoms` are the places of citations and notes in the later
 * text: what stands around one stays apart. */
export function joinRewrites(before: string, removed: readonly Highlight[], after: string, added: readonly Highlight[], atoms: readonly number[]) {
  const changes = changesOf(before, removed, after, added);
  if (changes === null || changes.length < 2) return { removed, added };
  const words = ({ was, is }: Change) => `${before.slice(...was)} ${after.slice(...is)}`.match(WORDS)?.length ?? 0;
  const joined = (list: readonly Change[], joins: (kept: readonly string[], a: Change, b: Change) => boolean) => {
    const out: Change[] = [];
    for (const next of list) {
      const last = out.at(-1);
      const kept = last && before.slice(last.was[1], next.was[0]);
      const both = last && next.was[1] - last.was[0] > kept!.length && next.is[1] - last.is[0] > kept!.length;
      if (last && both && !kept!.includes("\n") && !atoms.some((at) => at >= last.is[1] && at <= next.is[0]) && joins(kept!.match(WORDS) ?? [], last, next)) {
        out[out.length - 1] = { was: [last.was[0], next.was[1]], is: [last.is[0], next.is[1]] };
      } else out.push(next);
    }
    return out;
  };
  const near = joined(changes, (kept) => kept.length === 0);
  const whole = joined(near, (kept, a, b) => kept.length <= CHANCE_WORDS && kept.every((word) => word.length <= SHORT_WORD)
    && words(a) >= REWRITE_WORDS && words(b) >= REWRITE_WORDS);
  const ranges = (side: "was" | "is", kind: Highlight["kind"]): Highlight[] =>
    whole.filter((change) => change[side][1] > change[side][0]).map((change) => ({ from: change[side][0], to: change[side][1], kind }));
  return { removed: ranges("was", "removed"), added: ranges("is", "added") };
}
