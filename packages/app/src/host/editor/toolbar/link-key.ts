/**
 * ED-T2: Ctrl+Shift+K (Cmd+Shift+K on a Mac) opens the link dialog, as Umetni, "Poveznica na označeni tekst" does.
 * Ctrl+K is the palette, so the link takes Shift too. A selection made by the keyboard reaches the editor's state a
 * moment later, so the pending DOM selection is read first (ProseMirror's own `domObserver.flush`), as comment-key.ts does.
 */
import type { Editor } from "@tiptap/core";

import { keyAction } from "./toolbar-keys";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/u.test(navigator.platform ?? "");

/** Answers the key on `editor`'s text; true when it was the link key. `start` opens the dialog. */
export function linkKey(editor: Editor, event: KeyboardEvent, start: () => void, mac = IS_MAC): boolean {
  if (keyAction(event, mac) !== "link") return false;
  event.preventDefault();
  const observer = (editor.view as unknown as { domObserver?: { flush?: () => void } }).domObserver;
  try { observer?.flush?.(); } catch { /* the state as it is stays the answer */ }
  start();
  return true;
}

/** Listens for the link key on the editor's text; returns the way to stop. */
export function listenLinkKey(editor: Editor, start: () => void): () => void {
  const dom = editor.view.dom;
  const onKey = (event: KeyboardEvent) => { linkKey(editor, event, start); };
  dom.addEventListener("keydown", onKey);
  return () => dom.removeEventListener("keydown", onKey);
}
