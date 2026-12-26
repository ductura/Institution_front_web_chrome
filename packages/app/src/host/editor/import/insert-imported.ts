// ORIG-VRSTA-WEB: text of a file or a paste the student imports goes in at the end of the work and takes the kind
// "imported_file", never `unknown_input`. The three ways in (a file, the notebook, pasted text) share this one call.
import type { Content, Editor } from "@tiptap/core";

import { asOrdinaryImport } from "@/editor";
import { asAppChange } from "@/components/editor/origin/origin-tracker";

/** Puts `content` at the end of the work as imported text; false when the editor refuses it. */
export function insertImported(editor: Editor, content: Content, receipt?: Parameters<typeof asOrdinaryImport>[1]): boolean {
  return editor.chain().focus("end").insertContent(content).command(({ tr }) => {
    if (tr.docChanged) asAppChange(asOrdinaryImport(tr, receipt), "imported_file");
    return true;
  }).run();
}
