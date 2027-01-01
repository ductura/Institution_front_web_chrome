import { docParts } from "../ogl-alati/doc-parts";
import { countWorkWords, mainBlocks, type CountNode } from "../ogl-alati/word-count";

// The outline uses top-level headings. Keep the text before them separate,
// and use the same exclusions and footnotes as the statistics headline.
export function chapterStats(blocks: readonly CountNode[]) {
  const chapters: number[] = [];
  let start = 0;
  let before = 0;
  // Decided over the whole work, so a subsection of a left-out section is left out too.
  const kept = new Set(mainBlocks(blocks));
  function words(end: number) {
    const part = docParts({ content: blocks.slice(start, end).filter((b) => kept.has(b)) });
    return countWorkWords(part.blocks, part.footnotes).words;
  }
  let seen = false;
  blocks.forEach((block, i) => {
    if (block.type !== "heading") return;
    if (seen) chapters.push(words(i));
    else before = words(i);
    start = i;
    seen = true;
  });
  if (seen) chapters.push(words(blocks.length));
  else before = words(blocks.length);
  return { before, chapters };
}
