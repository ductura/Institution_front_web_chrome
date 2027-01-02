import { editorWordCounts, lazyWordCounts } from "../chapter-length/chapter-length";
import { REVIEW_MARK } from "../../../../../../src/components/editor/citations/review-mark.ts";

type Block = {
  type: { name: string };
  textContent: string;
  forEach?(callback: (child: Block) => void): void;
};
type PmDoc = { toJSON(): unknown; forEach(callback: (node: Block) => void): void };

export const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Open "Za provjeru" marks under each heading (as the help's `holesOf` and the status bar), in heading order. */
export function chapterHoles(doc: Pick<PmDoc, "forEach">): readonly number[] {
  const counts: number[] = [];
  doc.forEach((node) => {
    if (node.type.name === "heading") counts.push(0);
    else if (counts.length > 0) counts[counts.length - 1] = (counts[counts.length - 1] ?? 0) + (node.textContent.match(REVIEW_MARK)?.length ?? 0);
  });
  return counts;
}

/**
 * Words per chapter, in heading order. The canonical conversion refuses a text that holds inline nodes it does
 * not know (a hole, a comment anchor), and then every chapter would read 0 words; this walks the editor's own
 * blocks instead, counting what stands under each heading until the next one.
 */
export function chapterWords(doc: PmDoc): readonly number[] {
  return workWordCounts(doc).words;
}

// Match documentWordCountV4 even when an editor-only atom prevents projection.
// Count a box paragraph by paragraph. A mark can split a word, an inline atom separates words.
const countedBlocks = new Set(["paragraph", "heading", "bulletItem", "orderedItem", "quote"]);
function approximateWords(block: Block): number {
  if (block.type.name === "box") {
    if (!block.forEach) return wordsIn(block.textContent);
    let total = 0;
    block.forEach(child => { total += approximateWords(child); });
    return total;
  }
  if (!countedBlocks.has(block.type.name)) return 0;
  if (!block.forEach) return wordsIn(block.textContent);
  let text = "";
  block.forEach(child => { text += child.type.name === "text" ? child.textContent : " "; });
  return wordsIn(text);
}

const estimates = new WeakMap<PmDoc, ReturnType<typeof lazyWordCounts>>();

export function workWordCounts(doc: PmDoc) {
  const canonical = editorWordCounts(doc);
  if (canonical) return canonical;
  // Best effort for editor-only nodes: keep the outline usable even when projection fails.
  const cached = estimates.get(doc);
  if (cached) return cached;
  const remaining: Block[] = [];
  const counts: number[] = [];
  doc.forEach((node) => {
    if (node.type.name === "heading") {
      remaining.push(node);
      counts.push(0);
    } else if (counts.length === 0) remaining.push(node);
    else counts[counts.length - 1] = (counts[counts.length - 1] ?? 0) + approximateWords(node);
  });
  const result = lazyWordCounts(counts, () => remaining.reduce((sum, node) => sum + approximateWords(node), 0));
  estimates.set(doc, result);
  return result;
}
