// The read-only sheets (the teacher's live and submitted views, the student's submitted work) show the same
// "Tablica N." and "Slika N." as the writing editor, where the list of contents writes them (SheetToc.tsx).
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

import { sheetPrikazi, showCaptions } from "./SheetToc";

/** A table without a title gets its number alone, as on the writing sheet. */
function markUntitled(view: EditorView, tables: ReturnType<typeof sheetPrikazi>["tables"]) {
  for (const { pos, title } of tables) {
    const block = view.nodeDOM(pos);
    if (!title && block instanceof HTMLElement) block.querySelector("table")?.createCaption().setAttribute("data-empty-caption", "");
  }
}

export const CaptionNumbers = Extension.create({
  name: "captionNumbers",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        view(view) {
          let alive = true;
          // After the whole update, so node views installed in the same turn (pictures) are already drawn.
          const write = () => queueMicrotask(() => {
            if (!alive) return;
            const items = sheetPrikazi(view.state.doc as never);
            markUntitled(view, items.tables);
            showCaptions(view, items);
          });
          write();
          return {
            update: (next, previous) => { if (next.state.doc !== previous.doc) write(); },
            destroy: () => { alive = false; },
          };
        },
      }),
    ];
  },
});
