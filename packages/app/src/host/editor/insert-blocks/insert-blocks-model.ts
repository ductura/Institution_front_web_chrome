// ED-CIJELI: the editor side of the Umetni items Tablica, Prijelom stranice and Inačica odlomka, and of Marker.
// Everything here is a command over the v4 schema (a v3 sheet has none of these nodes); nothing is stored by itself,
// the work's ordinary save path writes the document.
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";

import { asCarry } from "@/components/editor/origin/origin-tracker";

import { insertBlocksHr as t } from "./messages.hr.ts";

export type BlocksAvailability = { enabled: true } | { enabled: false; reason: string };

/** The blocks exist only in a v4 work whose schema holds them. */
export function supportsBlocks(editor: Editor, schemaVersion: number | undefined): boolean {
  const n = editor.schema.nodes;
  return (schemaVersion === 4 || schemaVersion === 5) && !!n.table && !!n.pageBreak;
}
export function blocksAvailability(editor: Editor | null, schemaVersion: number | undefined): BlocksAvailability {
  if (!editor || editor.isDestroyed || !supportsBlocks(editor, schemaVersion)) return { enabled: false, reason: t.disabledSchema };
  if (!editor.isEditable) return { enabled: false, reason: t.disabledReadOnly };
  return { enabled: true };
}
export function markerAvailable(editor: Editor | null, schemaVersion: number | undefined): boolean {
  return !!editor && !editor.isDestroyed && (schemaVersion === 4 || schemaVersion === 5) && editor.schema.marks["highlight"] !== undefined && editor.isEditable;
}

/** The position after the top level block the caret is in (the prototype puts new blocks there). */
function afterBlock(editor: Editor): number {
  const { $from } = editor.state.selection;
  return $from.depth >= 1 ? $from.after(1) : editor.state.doc.content.size;
}

/** Puts an empty paragraph after the caret's block and the caret in it, so the next insert replaces it. */
function emptySlot(editor: Editor) {
  const at = afterBlock(editor);
  return editor.chain().focus().insertContentAt(at, { type: "paragraph" }).setTextSelection(at + 1);
}

export type TableDraft = { rows: string[][]; header?: boolean; stripes?: boolean; landscape?: boolean; title?: string; source?: string };

/** What features.js insPrikaz inserts: two by two empty cells, the source "izrada autora". */
export const DEFAULT_TABLE: TableDraft = { rows: [["", ""], ["", ""]], header: true, stripes: false, landscape: false, source: "izrada autora" };

export function insertTable(editor: Editor, table: TableDraft = structuredClone(DEFAULT_TABLE)): boolean {
  return emptySlot(editor).insertTable(table).run();
}
export function insertPageBreakAfter(editor: Editor): boolean {
  return emptySlot(editor).insertPageBreak().run();
}

/** The table the selection holds, as the dialog edits it; null when the selection is not a table. */
export function selectedTable(editor: Editor | null): Record<string, unknown> | null {
  if (!editor || editor.isDestroyed) return null;
  const { selection } = editor.state;
  return selection instanceof NodeSelection && selection.node.type.name === "table" ? { ...selection.node.attrs } : null;
}

/** A second version of the paragraph under the caret, sharing its group (features.js insVar); false when it cannot. */
export function insertVariant(editor: Editor, makeGroup: () => string = () => crypto.randomUUID()): boolean {
  const { $from } = editor.state.selection;
  if ($from.depth !== 1 || $from.parent.type.name !== "paragraph" || !$from.parent.textContent.trim()) return false;
  const node = $from.parent;
  const pos = $from.before(1);
  const group = typeof node.attrs.variantGroup === "string" ? node.attrs.variantGroup : makeGroup();
  return editor.chain().focus().command(({ tr }) => {
    tr.setNodeMarkup(pos, null, { ...node.attrs, variantGroup: group });
    // The copy has no node id: the identity step mints one, a duplicated id is never kept.
    tr.insert(pos + node.nodeSize, node.type.create({ ...node.attrs, nodeId: null, variantGroup: group }, node.content));
    // A copy of the paragraph: its text keeps the kinds of the original (ORIG-PREMJESTI-WEB).
    asCarry(tr, [{ from: pos + 1, to: pos + 1 + node.content.size, at: pos + node.nodeSize + 1 }]);
    return true;
  }).run();
}

/** Paints the selection, or clears it with `null`. False when nothing is selected or the mark is refused. */
export function paintMarker(editor: Editor, value: string | null): boolean {
  if (editor.state.selection.empty) return false;
  const chain = editor.chain().focus();
  return (value === null ? chain.unsetHighlight() : chain.setHighlight(value)).run();
}
