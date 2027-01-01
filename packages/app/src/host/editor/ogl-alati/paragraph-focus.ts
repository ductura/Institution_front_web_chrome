// ED-POB-59: dims everything but the block, or the sentence, that holds the caret. A view decoration only: the
// document, the journal and the export never see it.
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { atUnit } from "../selection-bubble/selection-unit";
import "./paragraph-focus.css";

const key = new PluginKey("paragraphFocus");

/** The rest of the caret's block around its sentence. Between two sentences nothing in the block is clear yet. */
function outsideSentence({ selection: { $head } }: EditorState): Decoration[] {
  if (!$head.parent.isTextblock || $head.parent.type.spec.code === true) return [];
  const { from, to } = atUnit($head, "sentence") ?? { from: $head.pos, to: $head.pos };
  return [[$head.start(1), from], [to, $head.end(1)]]
    .filter(([a, b]) => a! < b!)
    .map(([a, b]) => Decoration.inline(a!, b!, { class: "ductura-dim" }));
}

export function mountParagraphFocus(editor: Editor, unit: "paragraph" | "sentence" = "paragraph"): () => void {
  editor.registerPlugin(new Plugin({
    key,
    props: {
      attributes: { "data-paragraph-focus": "" },
      decorations(state) {
        const { $head } = state.selection;
        if ($head.depth === 0) return null;
        return DecorationSet.create(state.doc, [
          Decoration.node($head.before(1), $head.after(1), { class: "ductura-current-block" }),
          ...(unit === "sentence" ? outsideSentence(state) : []),
        ]);
      },
    },
  }));
  return () => { if (!editor.isDestroyed) editor.unregisterPlugin(key); };
}
