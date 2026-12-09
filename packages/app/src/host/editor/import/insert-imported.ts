// ORIG-VRSTA-WEB: text of a file or a paste the student imports goes in at the end of the work and takes the kind
// "imported_file", never `unknown_input`. The three places that import (file, notebook, pasted text) share this one call.
import type { Content, Editor } from "@tiptap/core";

import { appChange } from "@/components/editor/origin/origin-tracker";

/** Puts `content` at the end of the work as imported text; false when the editor refuses it. */
export function insertImported(editor: Editor, content: Content): boolean {
  return editor.chain().command(appChange("imported_file")).focus("end").insertContent(content).run();
}
