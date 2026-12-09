import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { SearchMatch } from "@/editor";

import styles from "./FindRow.module.css";

type Highlights = { matches: readonly SearchMatch[]; active: number };
export const FIND_HIGHLIGHTS = new PluginKey<DecorationSet>("ducturaFindHighlights");

/** Search decorations live in the view while the search bar is open. */
export function findHighlightPlugin() {
  return new Plugin<DecorationSet>({
    key: FIND_HIGHLIGHTS,
    state: {
      init: () => DecorationSet.empty,
      apply(transaction, previous) {
        const update = transaction.getMeta(FIND_HIGHLIGHTS) as Highlights | undefined;
        if (update) {
          return DecorationSet.create(transaction.doc, update.matches.map((match, index) => {
            const attrs = { class: styles.hit, "data-find-hit": index === update.active ? "active" : "match" };
            // A match in a note or a table cell marks the whole atom it stands in.
            return match.field ? Decoration.node(match.from, match.to, attrs) : Decoration.inline(match.from, match.to, attrs);
          }));
        }
        return transaction.docChanged ? previous.map(transaction.mapping, transaction.doc) : previous;
      },
    },
    props: { decorations: (state) => FIND_HIGHLIGHTS.getState(state) },
  });
}
