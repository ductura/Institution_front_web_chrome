/**
 * A block (a table, a picture, a page break) that an arrow key has just
 * selected stays selected. With another such block on either side of it,
 * Chromium moves its own caret to the first text of the sheet right after,
 * and ProseMirror would read that as the student's move: the next letter
 * would go into the title of the work. Only the reading of the browser's
 * caret changes here; no transaction is made.
 */
import { NodeSelection, Plugin } from "@tiptap/pm/state";

/** How long after an arrow selected a block a caret move with no new key or press is the browser's own. */
const SETTLE_MS = 300;

/** Keeps a block that an arrow key has just selected (the note above). */
export function keepArrowedBlock(now: () => number = () => performance.now()): Plugin {
  let selectedAt = -Infinity;
  let key = false;
  const input = (arrow: boolean) => { key = arrow; selectedAt = -Infinity; return false; };
  return new Plugin({
    view: () => ({
      update(view, before) {
        const { selection } = view.state;
        if (key && selection instanceof NodeSelection && selection.node.isBlock && !selection.eq(before.selection)) selectedAt = now();
      },
    }),
    props: {
      handleDOMEvents: {
        keydown: (_view, event) => input(event.key.startsWith("Arrow")),
        pointerdown: () => input(false),
        mousedown: () => input(false),
        touchstart: () => input(false),
      },
      createSelectionBetween(view) {
        const { selection } = view.state;
        return selection instanceof NodeSelection && now() - selectedAt < SETTLE_MS ? selection : null;
      },
    },
  });
}
