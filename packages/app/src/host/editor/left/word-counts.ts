import { editorChapterWordCounts } from "../chapter-length/chapter-length";

type Block = { type: { name: string }; textContent: string };
type PmDoc = { toJSON(): unknown; forEach(callback: (node: Block) => void): void };

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

const HOLE = /\[(?:\?|izvor)\]/gu;

/** Open "Za provjeru" marks under each heading (as the help's `holesOf`), in heading order. */
export function chapterHoles(doc: Pick<PmDoc, "forEach">): readonly number[] {
  const counts: number[] = [];
  doc.forEach((node) => {
    if (node.type.name === "heading") counts.push(0);
    else if (counts.length > 0) counts[counts.length - 1] = (counts[counts.length - 1] ?? 0) + (node.textContent.match(HOLE)?.length ?? 0);
  });
  return counts;
}

/**
 * Words per chapter, in heading order. The canonical conversion refuses a text that holds inline nodes it does
 * not know (a hole, a comment anchor), and then every chapter would read 0 words; this walks the editor's own
 * blocks instead, counting what stands under each heading until the next one.
 */
export function chapterWords(doc: PmDoc): readonly number[] {
  const canonical = editorChapterWordCounts(doc);
  if (canonical.length > 0) return canonical;
  const counts: number[] = [];
  doc.forEach((node) => {
    if (node.type.name === "heading") counts.push(0);
    else if (counts.length > 0) counts[counts.length - 1] = (counts[counts.length - 1] ?? 0) + wordsIn(node.textContent);
  });
  return counts;
}
