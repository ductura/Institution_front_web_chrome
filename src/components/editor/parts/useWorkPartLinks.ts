import { useEffect } from "react";
import type { Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import styles from "../EditorPage.module.css";
import { workPartsMessages as t } from "./messages.hr";
import type { ContextualWorkPart, WorkTextPart } from "./WorkPartsDialog";
import { workPartPositions } from "./work-parts-document";

const linkKey = new PluginKey<DecorationSet>("editWorkPartLinks");
const parts = ["declaration", "acknowledgments", "biography"] satisfies WorkTextPart[];

export function useWorkPartLinks(editor: Editor | null, editable: boolean, open: (part: ContextualWorkPart) => void) {
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;

    function decorations(doc: Node) {
      const positions = workPartPositions(doc);
      const links: Decoration[] = [];
      for (const part of parts) {
        const section = positions[part];
        if (!section) continue;
        const canOpen = editable && part !== "biography";
        const { empty } = section;
        if (!empty && !canOpen) continue;
        links.push(Decoration.widget(section.to, (view) => {
          const owner = view.dom.ownerDocument;
          const footer = owner.createElement("div");
          footer.className = styles.workPartFooter ?? "";
          if (empty) {
            const note = owner.createElement("p");
            note.textContent = t.emptyWorkPart;
            footer.append(note);
          }
          if (canOpen) {
            const button = owner.createElement("button");
            button.type = "button";
            button.className = styles.editWorkPart ?? "";
            button.textContent = t.editWorkPart;
            button.setAttribute("aria-label", `${t.editWorkPart} – ${t[part]}`);
            button.addEventListener("click", () => {
              if (editor?.isEditable) open(part);
            });
            footer.append(button);
          }
          return footer;
        }, { side: -1, key: `${part}:${empty}:${canOpen}`, stopEvent: () => true }));
      }
      return DecorationSet.create(doc, links);
    }

    editor.registerPlugin(new Plugin({
      key: linkKey,
      state: {
        init: (_, state) => decorations(state.doc),
        apply: (tr, prior) => tr.docChanged ? decorations(tr.doc) : prior,
      },
      props: { decorations: (state) => linkKey.getState(state) },
    }));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(linkKey); };
  }, [editor, editable, open]);
}
