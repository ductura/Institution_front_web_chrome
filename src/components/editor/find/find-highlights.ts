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
          const hit = (active: boolean) => ({ class: styles.hit, "data-find-hit": active ? "active" : "match" });
          const decorations: Decoration[] = [];
          // A match in a note or a table cell marks the whole atom it stands in: one mark per atom, active when
          // any of its matches is, so a later match of the same atom never hides the active one (Codex, #1705).
          const atoms = new Map<number, { to: number; active: boolean }>();
          update.matches.forEach((match, index) => {
            const active = index === update.active;
            if (!match.field) decorations.push(Decoration.inline(match.from, match.to, hit(active)));
            else {
              const atom = atoms.get(match.from);
              atoms.set(match.from, { to: match.to, active: active || atom?.active === true });
            }
          });
          for (const [from, { to, active }] of atoms) decorations.push(Decoration.node(from, to, hit(active)));
          return DecorationSet.create(transaction.doc, decorations);
        }
        return transaction.docChanged ? previous.map(transaction.mapping, transaction.doc) : previous;
      },
    },
    props: { decorations: (state) => FIND_HIGHLIGHTS.getState(state) },
  });
}
