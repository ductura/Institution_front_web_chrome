// The words two texts share and the ones only one of them has, one place for every screen that shows a difference.
export type WordPart = { readonly kind: "same" | "added" | "removed"; readonly text: string };

export const WORD_TOKEN = /\p{L}[\p{L}\p{N}'’-]*|\p{N}+|\s+|[^\s]/gu;
/** Above this many LCS cells the paragraph is shown as one removed and one added block (bounded memory and time). */
const MAX_CELLS = 4_000_000;

/** Word-by-word difference of two texts (longest common subsequence of words, spaces and punctuation); `null` over the size bound. */
export function wordDiff(before: string, after: string): readonly WordPart[] | null {
  const a = before.match(WORD_TOKEN) ?? [];
  const b = after.match(WORD_TOKEN) ?? [];
  if ((a.length + 1) * (b.length + 1) > MAX_CELLS) return null;
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * width + j] = a[i] === b[j] ? table[(i + 1) * width + j + 1]! + 1 : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!);
    }
  }
  const parts: { kind: WordPart["kind"]; text: string }[] = [];
  const push = (kind: WordPart["kind"], text: string): void => {
    const last = parts[parts.length - 1];
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { push("same", a[i]!); i++; j++; }
    else if (i < a.length && (j === b.length || table[(i + 1) * width + j]! >= table[i * width + j + 1]!)) { push("removed", a[i]!); i++; }
    else { push("added", b[j]!); j++; }
  }
  return parts;
}
