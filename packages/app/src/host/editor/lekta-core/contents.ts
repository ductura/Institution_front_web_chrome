// Contents. The editor builds the table of contents from the headings, so the one thing worth saying is when a
// contents has been typed by hand: Lekta's `manualTocCandidates` (src/analysis/field-integrity.ts), which a page
// change would leave stale. A long work with enough headings is told that the automatic contents is available.
import type { CoreDoc, CoreFinding } from "./types";

const TITLE = /^\s*(?:sadr[žz]aj|contents|table of contents)\s*:?$/i;
const ENTRY = /(?:[.·…]{2,}\s*\d+\s*$)|(?:\t\s*\d+\s*$)/;
/** Headings from which a contents is useful. */
export const CONTENTS_FROM_HEADINGS = 4;

/** Lekta's manualTocCandidates over the blocks: the title, then at least one line that ends in a page number. */
export function manualContents(doc: CoreDoc): { block: number; entries: number } | null {
  const blocks = doc.blocks;
  for (let i = 0; i < blocks.length; i += 1) {
    const title = blocks[i];
    if (!title || !TITLE.test(title.text)) continue;
    let entries = 0;
    for (let j = i + 1; j < blocks.length; j += 1) {
      const next = blocks[j];
      if (!next || !next.text.trim() || (next.kind === "heading" && (next.level ?? 1) <= 1)) break;
      if (ENTRY.test(next.text)) entries += 1;
      else if (entries > 0) break;
    }
    if (entries > 0) return { block: title.index, entries };
  }
  return null;
}

export function checkContents(doc: CoreDoc): CoreFinding[] {
  const manual = manualContents(doc);
  if (manual) return [{ area: "contents", id: "contents-manual", status: "deviation", values: { n: manual.entries }, block: manual.block }];
  const headings = doc.blocks.filter((b) => b.kind === "heading" && !TITLE.test(b.text)).length;
  return headings >= CONTENTS_FROM_HEADINGS
    ? [{ area: "contents", id: "contents-auto", status: "info", values: { n: headings } }]
    : [{ area: "contents", id: "contents-short", status: "none", values: { n: headings } }];
}
