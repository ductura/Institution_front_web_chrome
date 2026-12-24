// Where the list of sources starts, for the advice (./advice.ts) and Sitnice. It imports nothing: the checks worker loads it.
const LIST_HEADINGS = new Set(["literatura", "popis literature", "izvori", "bibliografija", "references", "bibliography"]);
const headingKey = (text: string) => text.toLocaleLowerCase("hr").replace(/^[\d.\s]+/u, "").replace(/[.:]+$/u, "").trim();

/** The index of the reference list heading, or -1. */
export function referencesHeading(blocks: readonly { readonly kind: string; readonly text: string }[]): number {
  for (let i = blocks.length - 1; i >= 0; i -= 1) if (blocks[i]!.kind === "heading" && LIST_HEADINGS.has(headingKey(blocks[i]!.text))) return i;
  return -1;
}
