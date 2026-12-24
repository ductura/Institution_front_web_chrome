import type { Editor } from "@tiptap/core";

import { wordsIn } from "../../editor/left/word-counts";

/** The words of the skica for the status bar; a skica has no journal that counts them. */
export function snapshotWords(editor: Editor): number {
  let words = 0;
  editor.state.doc.descendants((node) => {
    if (!node.isTextblock) return true;
    words += wordsIn(node.textContent);
    return false;
  });
  return words;
}
