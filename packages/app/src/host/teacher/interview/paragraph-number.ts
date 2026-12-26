import type { TextBlock } from "../../shared/provenance/marked-text";

/** The number a reader would give the paragraph: non-empty paragraphs counted from 1, headings not counted. */
export function paragraphNumber(blocks: readonly TextBlock[], id: string): number | null {
  let n = 0;
  for (const block of blocks) {
    const counts = !block.heading && block.text.trim() !== "";
    if (counts) n += 1;
    if (block.id === id) return counts ? n : null;
  }
  return null;
}
