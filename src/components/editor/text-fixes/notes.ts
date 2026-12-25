/**
 * "Provjerite sami" in Sitnice (NOVO-1): what Lekta's typography finds and only the student can decide. Nothing is
 * changed from here; a note only leads to its place in the text.
 */

import type { Node as PmNode } from "@tiptap/pm/model";

import { referencesHeading } from "../../../../packages/app/src/host/editor/lekta-core/references-heading";
import { typographyNotes, type TypographyBlock, type TypographyNoteKind } from "../../../../packages/app/src/host/editor/typography-live/typography";

export type TextNote = { readonly id: string; readonly kind: TypographyNoteKind; readonly pos: number; readonly excerpt: string };

const KINDS: Readonly<Record<string, TypographyBlock["kind"]>> = { heading: "heading", paragraph: "paragraph", bulletItem: "list", quote: "quote" };

/** The notes of the document, in document order. */
export function scanNotes(doc: PmNode): TextNote[] {
  const positions: number[] = [];
  const blocks = doc.children.map((block): TypographyBlock => {
    positions.push((positions.at(-1) ?? 0) + (positions.length > 0 ? doc.child(positions.length - 1).nodeSize : 0));
    return { kind: KINDS[block.type.name] ?? "other", text: block.textContent };
  });
  return typographyNotes(blocks, referencesHeading(blocks))
    .map((n, i) => ({ id: `${n.kind}:${n.block}:${i}`, kind: n.kind, pos: positions[n.block]!, excerpt: n.excerpt }));
}

/** The block of the note now; null when the text there is no longer the one the note is about. */
export function notePosition(doc: PmNode, note: TextNote): number | null {
  const block = note.pos < doc.content.size ? doc.nodeAt(note.pos) : null;
  return block?.isTextblock && block.textContent.includes(note.excerpt) ? note.pos : null;
}
