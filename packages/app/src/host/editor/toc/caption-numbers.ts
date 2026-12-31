// The read-only sheets (the teacher's live and submitted views, the student's submitted work) show the same
// "Tablica N." and "Slika N." as the writing editor, where the list of contents writes them (SheetToc.tsx).
import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";

import { sheetPrikazi, showCaptions } from "./SheetToc";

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
            showCaptions(view, sheetPrikazi(view.state.doc as never));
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
