// ED-POB-59: dims everything but the block that holds the caret. A view decoration only: the document, the journal and
// the export never see it.
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import "./paragraph-focus.css";

const key = new PluginKey("paragraphFocus");

export function mountParagraphFocus(editor: Editor): () => void {
  editor.registerPlugin(new Plugin({
    key,
    props: {
      attributes: { "data-paragraph-focus": "" },
      decorations(state) {
        const { $head } = state.selection;
        if ($head.depth === 0) return null;
        return DecorationSet.create(state.doc, [Decoration.node($head.before(1), $head.after(1), { class: "ductura-current-block" })]);
      },
    },
  }));
  return () => { if (!editor.isDestroyed) editor.unregisterPlugin(key); };
}
