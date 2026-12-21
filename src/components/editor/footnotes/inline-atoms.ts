import type { Attrs, Schema } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

import { asAppChange } from "../origin/origin-tracker";

export type AcademicAtom = "footnote" | "crossReference";

export function supportsAcademicAtoms(schema: Schema, confirmedWorkSchemaVersion: number | undefined): boolean {
  const { footnote, crossReference } = schema.nodes;
  // KR-V4-WEB: a confirmed v4 work has the v3 atoms too (V4_EXTENSION_NAMES).
  return (confirmedWorkSchemaVersion === 3 || confirmedWorkSchemaVersion === 4 || confirmedWorkSchemaVersion === 5) && !!footnote?.isInline && footnote.isAtom
    && !!crossReference?.isInline && crossReference.isAtom;
}

export function insertAcademicAtom(
  state: EditorState, version: number | undefined, kind: AcademicAtom, attrs: Attrs,
): Transaction | null {
  if (!supportsAcademicAtoms(state.schema, version)) return null;
  const { $from, $to } = state.selection;
  const type = state.schema.nodes[kind];
  if (!type || !$from.sameParent($to) || $from.parent.type.name === "heading"
    || !$from.parent.canReplaceWith($from.index(), $to.index(), type)) return null;
  // The atom and the space after a cross reference are the application's: no kind of origin (ORIG-VRSTA-WEB).
  const tr = asAppChange(state.tr.replaceSelectionWith(type.create(attrs), false));
  if (tr.docChanged && kind === "crossReference") tr.insertText(" ");
  return tr.docChanged ? tr : null;
}
