import type { EditorState } from "@tiptap/pm/state";

import { crossReferenceTargets } from "../../../../packages/editor-core/src/editor/cross-references";
import { labelOf, PAGED_KEY } from "../../../../packages/app/src/host/editor/paged/paged-plugin";
import { citationLabelKey, type LabelStyle } from "../../../../packages/app/src/host/editor/sources-mention/citation-labels";

/**
 * ED-POB-134, "Idi na": the places of the work that carry a number the student sees on the sheet, in text order. The
 * numbers are the drawn ones: a page without a printed number cannot be asked for, and without drawn pages there are none.
 */
export const GO_TO_KINDS = ["page", "chapter", "table", "image", "formula", "footnote"] as const;
export type GoToKind = (typeof GO_TO_KINDS)[number];
export type GoToPlace = { readonly number: string; readonly pos: number };

const plain = (text: string) => text.trim().replace(/^\((.*)\)$/u, "$1").replace(/\.$/u, "").toLowerCase();

export function goToPlaces(state: EditorState): Record<GoToKind, readonly GoToPlace[]> {
  const places: Record<GoToKind, GoToPlace[]> = { page: [], chapter: [], table: [], image: [], formula: [], footnote: [] };
  const drawn = PAGED_KEY.getState(state);
  if (drawn?.breaks.length) {
    for (const { page, pos } of [{ page: 1, pos: 0 }, ...drawn.breaks]) {
      const label = labelOf(drawn, page);
      if (label !== null) places.page.push({ number: String(label), pos });
    }
  }
  for (const { pos, group, text } of crossReferenceTargets(state.doc)) {
    const type = state.doc.nodeAt(pos)?.type.name;
    const kind = group === "chapters" ? "chapter" : type === "table" || type === "image" || type === "formula" ? type : null;
    if (kind) places[kind].push({ number: plain(text.split(" ").at(-1)!), pos });
  }
  // In a footnote style a citation is a note as well, counted together with the plain ones.
  const cited = (citationLabelKey.get(state)?.spec.labelStyle?.() as LabelStyle | undefined)?.footnote === true;
  state.doc.descendants((node, pos) => {
    if (node.type.name === "footnote" || (cited && node.type.name === "citation")) places.footnote.push({ number: String(places.footnote.length + 1), pos });
  });
  return places;
}

/** The place with the typed number ("3", "(3)", "2.1.", "IV"), or null. */
export const placeAt = (places: readonly GoToPlace[], typed: string): GoToPlace | null =>
  places.find(({ number }) => plain(number) === plain(typed)) ?? null;
