"use client";

// ED-OGL-7: mounts the typewriter mode ("Zadrži redak pisanja u sredini") over the work's editor. When it is on in "Prikaz i čitanje",
// the sheet's scroll box follows the caret (followCaret) and gets room below so the last line can reach the middle. It only
// scrolls the view; it never touches the document and writes nothing to the journal.
import { useEffect, useSyncExternalStore } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { followCaret, getTypewriter, subscribeTypewriter } from "./typewriter";

type CaretEditor = {
  isDestroyed: boolean;
  state: { selection: { head: number; empty: boolean } };
  view: { dom: HTMLElement; composing: boolean; hasFocus(): boolean; coordsAtPos(pos: number): { top: number } };
};

/** The scroll box of the sheet; null when the page has none (nothing to follow then). */
export const scrollBoxOf = (dom: HTMLElement): HTMLElement | null => dom.closest<HTMLElement>("[data-work-scroll]");

/** Starts following the caret of `editor`; returns the cleanup that also gives the room below back. */
export function mountTypewriter(editor: CaretEditor): (() => void) | null {
  const box = scrollBoxOf(editor.view.dom);
  if (!box) return null;
  const before = box.style.paddingBottom;
  box.style.paddingBottom = "38vh";
  const stop = followCaret({
    scrollBox: box,
    getCaretRect: () => (editor.isDestroyed ? null : editor.view.coordsAtPos(editor.state.selection.head)),
    isComposing: () => editor.view.composing,
    isCollapsed: () => editor.state.selection.empty,
    isFocused: () => editor.view.hasFocus(),
  });
  return () => { stop(); box.style.paddingBottom = before; };
}

export function TypewriterHost() {
  const editor = useLocalEditor();
  const on = useSyncExternalStore(subscribeTypewriter, getTypewriter, () => false);
  useEffect(() => {
    if (!on || !editor || editor.isDestroyed) return;
    return mountTypewriter(editor as unknown as CaretEditor) ?? undefined;
  }, [on, editor]);
  return null;
}
