// A saved slides revision as both sides read it: the document is shown only from the exact bytes the server sent
// (verifySlidesSnapshot), and a slide is named in the list by its first text.
import { verifySlidesSnapshot, type Slide, type SlidesDocument } from "../../../../../editor-core/src/slides/index.ts";

export type ReadRevision =
  | { readonly kind: "ready"; readonly revision: number; readonly document: SlidesDocument }
  | { readonly kind: "invalid" };

/** A revision's `document` text (canonical JSON from the server) becomes a slides document, or "invalid". */
export async function parseRevisionDocument(revision: number, text: string): Promise<ReadRevision> {
  const verified = await verifySlidesSnapshot(new TextEncoder().encode(text));
  return verified.ok ? { kind: "ready", revision, document: verified.document } : { kind: "invalid" };
}

/** The first text of a slide (its title block, else the first text found), for the list; null when it has none. */
export function slideTitle(slide: Slide): string | null {
  const text = (block: Slide["blocks"][number]): string | null =>
    block.type === "heading" || block.type === "paragraph" ? block.text : block.type === "list" ? (block.items[0] ?? null) : null;
  const titled = slide.blocks.find((block) => block.slot === "title");
  const found = (titled !== undefined ? text(titled) : null) ?? slide.blocks.map(text).find((value) => value !== null && value !== "") ?? null;
  return found === null || found === "" ? null : found;
}
