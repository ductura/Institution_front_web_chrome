/**
 * Ctrl+Enter (Cmd+Enter on a Mac) puts a page break after the paragraph with the caret, as Umetni, "Prijelom stranice"
 * does and as Word does. In a code block the key leaves the block (Tiptap's own), and inside an atom (a table's cell)
 * it does nothing.
 */
import type { Editor } from "@tiptap/core";

import { keyAction } from "./toolbar-keys";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/u.test(navigator.platform ?? "");

/** Listens for the key on the editor's text; returns the way to stop. */
export function listenPageBreakKey(editor: Editor, run: () => void, mac = IS_MAC): () => void {
  const dom = editor.view.dom;
  const onKey = (event: KeyboardEvent) => {
    if (event.isComposing || editor.state.selection.$from.parent.type.spec.code || keyAction(event, mac) !== "pageBreak") return;
    if (event.target instanceof Element && event.target.closest("[data-atom]")) return;
    event.preventDefault();
    run();
  };
  // Before ProseMirror, which moves the caret out of a code block on this key.
  dom.addEventListener("keydown", onKey, true);
  return () => dom.removeEventListener("keydown", onKey, true);
}
