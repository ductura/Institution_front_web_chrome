// ED-POB-84: the figures list knows the image attachments of this work.
// Reuse that reference only. Nothing is uploaded or read from a different work.
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { newNodeId } from "@/domain/document/schema";

import { dragToSheet, placeUnder } from "../sources-mention/source-drag";

const TYPE = "application/x-ductura-work-image";

/** The snapshot of the side panel may be older than the sheet. A different
 * picture at the same place must never stand in for the one dragged. */
export function pictureAt(editor: Editor, source: Node, pos: number, at: number | null) {
  if (editor.isDestroyed || !editor.isEditable || at === null || source.type.name !== "image") return null;
  if (!source.attrs.attachmentId || !source.attrs.attachmentSha256) return null;
  const { doc, tr } = editor.state;
  if (pos >= doc.content.size || doc.nodeAt(pos) !== source) return null;
  const here = doc.resolve(at);
  if (!here.parent.isTextblock || here.parent.type.spec.code) return null;
  // Retain caption, credit, crop and alternative text; only the block id is new.
  const image = source.type.create({ ...source.attrs, nodeId: newNodeId() });
  tr.setSelection(TextSelection.create(doc, at)).replaceSelectionWith(image, false);
  return tr.docChanged ? { at, tr: closeHistory(tr) } : null;
}

export function dragPicture(editor: Editor, source: Node, pos: number, event: DragEvent) {
  dragToSheet(editor, TYPE, source.attrs.attachmentId, event, (point) =>
    editor.isDestroyed ? null : pictureAt(editor, source, pos, placeUnder(editor.view, point)));
}
