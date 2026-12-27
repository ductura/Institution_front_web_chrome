// ED-POB-72: flash the destination of a jump, using the bookmark jump's reduced-motion and print rules.
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import styles from "./ToolbarBookmarks.module.css";

const key = new PluginKey<DecorationSet>("submittedChangeJump");

function highlightPlugin() {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, previous, before) {
        if (tr.docChanged) return DecorationSet.empty;
        const pos = tr.getMeta(key) as number | undefined;
        if (pos === undefined) return tr.selection.eq(before.selection) ? previous : DecorationSet.empty;
        const block = tr.doc.nodeAt(pos);
        if (!block?.isTextblock || !block.content.size) return DecorationSet.empty;
        return DecorationSet.create(tr.doc, [Decoration.node(pos, pos + block.nodeSize, {
          class: styles.flashing!,
          "data-submitted-change-jump": "",
        })]);
      },
    },
    props: { decorations: (state) => key.getState(state) },
  });
}

// Register only on the first jump. Attach the destination to the existing selection transaction.
export function submittedChangeJump(editor: Editor, pos: number) {
  if (!key.getState(editor.state)) editor.registerPlugin(highlightPlugin());
  return editor.chain().focus().command(({ tr }) => {
    tr.setMeta(key, pos).setMeta("addToHistory", false);
    return true;
  });
}
