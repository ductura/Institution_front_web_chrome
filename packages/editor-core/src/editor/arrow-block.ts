/**
 * A block (a table, a picture, a page break) that an arrow key has just
 * selected stays selected. With another such block on either side of it,
 * Chromium moves its own caret to the first text of the sheet right after,
 * and ProseMirror would read that as the student's move: the next letter
 * would go into the title of the work. It may do so again much later (370 ms
 * was seen, more on a busy device), so a caret at the start of the text is not
 * believed until the next key or press, however late it comes. Only the reading of the browser's
 * caret changes here; no transaction is made.
 *
 * ED-POB-102: a block selected by a click or a command is held the same way. There Chromium moves its caret on the next
 * key, whatever it is, and a letter typed on a selected picture went into the title of the work.
 */
import { NodeSelection, Plugin, Selection } from "@tiptap/pm/state";

/** How long after an arrow selected a block any caret move with no new key or press is the browser's own. */
const SETTLE_MS = 300;

/** Keeps a block that an arrow key has just selected (the note above). */
export function keepArrowedBlock(now: () => number = () => performance.now()): Plugin {
  let selectedAt = -Infinity;
  let key = false;
  // Whether the student may have put the caret at the start of the text themselves: a press, or a key that moves it.
  let moving = false;
  const input = (arrow: boolean, moves = true) => { key = arrow; moving = moves; selectedAt = -Infinity; return false; };
  return new Plugin({
    view: () => ({
      update(view, before) {
        const { selection } = view.state;
        if (!(selection instanceof NodeSelection) || !selection.node.isBlock || selection.eq(before.selection)) return;
        moving = false;
        if (key) selectedAt = now();
      },
    }),
    props: {
      handleDOMEvents: {
        keydown: (_view, event) => input(event.key.startsWith("Arrow"), /^(?:Arrow|Home|End|Page|Tab)/u.test(event.key) || event.ctrlKey || event.metaKey || event.altKey),
        pointerdown: () => input(false),
        mousedown: () => input(false),
        touchstart: () => input(false),
      },
      createSelectionBetween(view, $anchor, $head) {
        const { doc, selection } = view.state;
        if (!(selection instanceof NodeSelection) || !selection.node.isBlock) return null;
        const start = Selection.findFrom(doc.resolve(0), 1, true);
        const strayed = $anchor.pos === $head.pos && $head.pos === start?.from;
        return (strayed && !moving) || now() - selectedAt < SETTLE_MS ? selection : null;
      },
    },
  });
}
