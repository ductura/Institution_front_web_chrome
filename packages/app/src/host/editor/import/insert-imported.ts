// ORIG-VRSTA-WEB: text of a file or a paste the student imports goes in at the end of the work and takes the kind
// "imported_file", never `unknown_input`. The three ways in (a file, the notebook, pasted text) share this one call.
import type { Content, Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";

import { asOrdinaryImport } from "@/editor";
import { asAppChange } from "@/components/editor/origin/origin-tracker";

/**
 * Puts `content` at the end of the work as imported text; false when the editor refuses it. `sources` is the whole list
 * of the work once the sources cited in `content` are in it; they enter in the same step, so one undo takes back both.
 */
export function insertImported(editor: Editor, content: Content, sources?: readonly Record<string, unknown>[], paragraphStyles?: readonly object[]): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const before = editor.state.doc;
  // Selection.atEnd may select a final image or table. Append at the document
  // boundary instead. Only the initial empty paragraph is a placeholder.
  const first = before.firstChild;
  const empty = before.childCount === 1 && first?.type.name === "paragraph" && first.content.size === 0;
  const at = empty ? 1 : before.content.size;
  const ran = editor.chain().focus().command(({ tr }) => {
    if (sources) tr.setDocAttribute("sources", sources);
    if (paragraphStyles) tr.setDocAttribute("paragraphStyles", paragraphStyles);
    return true;
  }).insertContentAt(at, content).command(({ tr }) => {
    if (tr.docChanged) asAppChange(asOrdinaryImport(closeHistory(tr)), "imported_file");
    return true;
  }).run();
  // Tiptap reports command results even when a ProseMirror filter refuses
  // the dispatch, or the input is empty and only the selection moved.
  return ran && !editor.state.doc.eq(before);
}
