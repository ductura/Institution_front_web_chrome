// ED-POB-99: every place that offers "Pretvori u" asks the one host through the editor's own element.
import type { Editor } from "@tiptap/core";

import type { ConvertTarget } from "../../../../../editor-core/src/editor/convert-block.ts";

export const CONVERT_EVENT = "ductura-convert";

/** Opens the list of kinds at the selection, or goes straight to `target`. */
export function askToConvert(editor: Editor, target: ConvertTarget | null = null): void {
  editor.view.dom.dispatchEvent(new CustomEvent<ConvertTarget | null>(CONVERT_EVENT, { detail: target }));
}
