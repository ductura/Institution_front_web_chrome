import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { changesPlainTextOnly } from "../../../../../editor-core/src/editor/text-only-edit";
import { placeBookmarks, type Bookmark } from "./bookmarks";
import styles from "./ToolbarBookmarks.module.css";

type Bookmarks = { marks: readonly Bookmark[]; flashing?: string };
type BookmarkView = Bookmarks & { decorations: DecorationSet };
export const BOOKMARK_VIEW = new PluginKey<BookmarkView>("ducturaBookmarks");

function decorate(doc: PmNode, bookmarks: Bookmarks): BookmarkView {
  const decorations = placeBookmarks(bookmarks.marks, doc).flatMap((mark) => {
    const block = doc.nodeAt(mark.pos);
    if (!block) return [];
    const active = mark.id === bookmarks.flashing;
    return [Decoration.node(mark.pos, mark.pos + block.nodeSize, {
      class: active ? `${styles.marked} ${styles.flashing}` : styles.marked,
      "data-work-bookmark": active ? "jump" : "saved",
    })];
  });
  return { ...bookmarks, decorations: DecorationSet.create(doc, decorations) };
}

/** Rebuild after a document edit so each local bookmark follows its block ID. */
export function bookmarkPlugin() {
  return new Plugin<BookmarkView>({
    key: BOOKMARK_VIEW,
    state: {
      init: () => ({ marks: [], decorations: DecorationSet.empty }),
      apply(transaction, previous) {
        const update = transaction.getMeta(BOOKMARK_VIEW) as Bookmarks | undefined;
        if (!update && !transaction.docChanged) return previous;
        // Typing plain text moves no block id: the marked blocks only move with their positions.
        if (!update && changesPlainTextOnly(transaction)) return { ...previous, decorations: previous.decorations.map(transaction.mapping, transaction.doc) };
        return decorate(transaction.doc, update ?? previous);
      },
    },
    props: { decorations: (state) => BOOKMARK_VIEW.getState(state)?.decorations },
  });
}
