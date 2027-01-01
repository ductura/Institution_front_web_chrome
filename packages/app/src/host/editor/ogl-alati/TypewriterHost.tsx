"use client";

// ED-OGL-7: mounts the typewriter mode ("Zadrži redak pisanja u sredini") over the work's editor. When it is on in "Prikaz i čitanje",
// the sheet's scroll box follows the caret (followCaret) and gets room below so the last line can reach the middle. It only
// scrolls the view; it never touches the document and writes nothing to the journal.
import { lazy, Suspense, useEffect, useSyncExternalStore } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { DEFAULT_COMFORT, followCaret, getComfort, getTypewriter, LINE_RATIOS, subscribeTypewriter } from "./typewriter";

// ED-POB-59: fetched only by a student who turned it on.
const BreakReminder = lazy(() => import("./BreakReminder"));

type CaretEditor = {
  isDestroyed: boolean;
  state: { selection: { head: number; empty: boolean } };
  view: { dom: HTMLElement; composing: boolean; hasFocus(): boolean; coordsAtPos(pos: number): { top: number } };
};

/** The scroll box of the sheet; null when the page has none (nothing to follow then). */
export const scrollBoxOf = (dom: HTMLElement): HTMLElement | null => dom.closest<HTMLElement>("[data-work-scroll]");

/** Starts following the caret of `editor`; returns the cleanup that also gives the room below back. */
export function mountTypewriter(editor: CaretEditor, ratio?: number): (() => void) | null {
  const box = scrollBoxOf(editor.view.dom);
  if (!box) return null;
  const before = box.style.paddingBottom;
  box.style.paddingBottom = "38vh";
  const stop = followCaret({
    scrollBox: box,
    ...(ratio === undefined ? {} : { ratio }),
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
  const { position, focus, pause } = useSyncExternalStore(subscribeTypewriter, getComfort, () => DEFAULT_COMFORT);
  useEffect(() => {
    if (!on || !editor || editor.isDestroyed) return;
    return mountTypewriter(editor as unknown as CaretEditor, LINE_RATIOS[position]) ?? undefined;
  }, [on, editor, position]);
  useEffect(() => {
    if (focus === "off" || !editor || editor.isDestroyed) return;
    let live = true;
    let stop: (() => void) | undefined;
    void import("./paragraph-focus").then((m) => { if (live && !editor.isDestroyed) stop = m.mountParagraphFocus(editor, focus); });
    return () => { live = false; stop?.(); };
  }, [focus, editor]);
  return pause ? <Suspense><BreakReminder key={pause} minutes={pause} /></Suspense> : null;
}
