// NAR-1: the toolbar's context button on a table and a picture. A table counts while the writer is in one of its
// cells or has the block picked, a picture while it is picked; the button's two actions act on that block.
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";

import { askForCaption } from "../caption/caption-edit";
import { removeObject, type MenuObject } from "../selection-bubble/object-at-menu";
import { tableInUse } from "../table/table-edit";

export type ContextObject = MenuObject & { readonly kind: "table" | "image" };

export function contextObject(editor: Editor | null): ContextObject | null {
  if (!editor || editor.isDestroyed || !editor.isEditable) return null;
  const { selection, doc } = editor.state;
  const picked = selection instanceof NodeSelection ? selection.from : null;
  const pos = picked ?? tableInUse(editor)?.target.pos ?? null;
  const node = pos === null ? null : doc.nodeAt(pos);
  const name = node?.type.name;
  return node && pos !== null && (name === "table" || name === "image") ? { kind: name, pos, node } : null;
}

/** "Uredi": the table's cells where the writer was in one, otherwise the caption window of the block. */
export function runObjectAction(editor: Editor | null, id: "object.edit" | "object.remove", editCells: () => boolean): void {
  const object = contextObject(editor);
  if (!editor || !object) return;
  if (id === "object.remove") removeObject(editor, object);
  else if (!(object.kind === "table" && editCells())) askForCaption(editor.view.dom, { pos: object.pos });
}
