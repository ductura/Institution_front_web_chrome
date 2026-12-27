// ORIG-VRSTA-WEB: text of a file or a paste the student imports goes in at the end of the work and takes the kind
// "imported_file", never `unknown_input`. The three ways in (a file, the notebook, pasted text) share this one call.
import type { Content, Editor } from "@tiptap/core";

import { asOrdinaryImport } from "@/editor";
import { asAppChange } from "@/components/editor/origin/origin-tracker";

/** Puts `content` at the end of the work as imported text; false when the editor refuses it. */
export function insertImported(editor: Editor, content: Content): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const before = editor.state.doc;
  const ran = editor.chain().focus("end").insertContent(content).command(({ tr }) => {
    if (tr.docChanged) asAppChange(asOrdinaryImport(tr), "imported_file");
    return true;
  }).run();
  // Tiptap reports command results even when a ProseMirror filter refuses
  // the dispatch, or the input is empty and only the selection moved.
  return ran && !editor.state.doc.eq(before);
}
