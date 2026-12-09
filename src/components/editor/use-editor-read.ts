"use client";

import type { Editor } from "@tiptap/core";
import { startTransition, useEffect, useState } from "react";

/** How long a change of the text waits for the next one before the panels read it again (Daniel 7. 12.: letters lagged). */
export const TEXT_READ_DELAY_MS = 300;

/** A change this soon after the previous one counts as typing and waits for the pause; a later one is read at once. */
const TYPING_GAP_MS = 1000;

/**
 * When `read` runs as the text changes: a lone change (a button, a paste) right after the frame that draws it, the changes that follow it closely
 * once typing pauses. Other changes (the cursor, a highlight) are read at once, unless a read of the text still waits:
 * plugins answer a letter with transactions of their own, and those would read the new text early.
 */
export function afterTyping(read: () => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let frame: number | null = null;
  let lastChange = -Infinity;
  /** Whether `timer` waits for the pause in typing (and moves itself on while the letters keep coming). */
  let pausing = false;
  /** Whether a letter came while `timer` waited. */
  let again = false;
  const cancel = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
    pausing = false;
    again = false;
  };
  const now = () => { cancel(); read(); };
  // A letter only notes its time; the waiting timer looks at it when it fires, so typing sets no timer per letter (PERF-11).
  // It waits again only when a letter came meanwhile: a clock that stands still or goes back must not keep it waiting.
  const settle = () => {
    const left = Math.min(TEXT_READ_DELAY_MS, lastChange + TEXT_READ_DELAY_MS - Date.now());
    if (again && left > 0) { again = false; timer = setTimeout(settle, left); return; }
    timer = null;
    now();
  };
  return {
    now,
    cancel,
    textChanged() {
      const at = Date.now();
      const typing = at - lastChange < TYPING_GAP_MS;
      lastChange = at;
      if (typing && pausing) { again = true; return; }
      cancel();
      // The first letter after a pause is drawn before the panels read it (Daniel 7. 12.: at most 20 ms a letter):
      // the read waits for the next frame and runs in the task after it.
      if (!typing && typeof requestAnimationFrame === "function") {
        frame = requestAnimationFrame(() => { frame = null; timer = setTimeout(now, 0); });
        return;
      }
      if (!typing) { timer = setTimeout(now, 0); return; }
      pausing = true;
      timer = setTimeout(settle, TEXT_READ_DELAY_MS);
    },
    otherChanged() { if (timer === null && frame === null) read(); },
  };
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What `select` reads from the editor, read again after every transaction and whenever writing is opened or closed,
 * and kept while `same` finds it equal (the same JSON by default). The text is read as `afterTyping` says: the reads
 * walk the whole work and the headings' places move with every letter, so reading after each one drew the panels
 * again per letter.
 */
export function useEditorRead<T>(editor: Editor | null | undefined, select: (editor: Editor) => T, fallback: T, same: (a: T, b: T) => boolean = sameJson): T {
  const read = () => (editor && !editor.isDestroyed ? select(editor) : fallback);
  const [value, setValue] = useState<T>(read);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const update = () => {
      if (editor.isDestroyed) return;
      const next = select(editor);
      // A transition: a read can run inside the browser's input event, where React would draw the panels before the letter.
      startTransition(() => setValue((old) => (old === next || same(old, next) ? old : next)));
    };
    const reads = afterTyping(update);
    const changed = ({ transaction }: { transaction: { docChanged: boolean } }) =>
      (transaction.docChanged ? reads.textChanged() : reads.otherChanged());
    update();
    // A host may hand a bare view of the text (state only, no events): the value is then read once.
    if (typeof editor.on !== "function") return reads.cancel;
    editor.on("transaction", changed);
    // EDI-R16: `setEditable(…, false)` (the provider's way to open or close writing) raises no event, but it flips the
    // contenteditable of the view, so that is watched too: the state is right at once, not only after the first click.
    let watch: MutationObserver | null = null;
    try {
      const dom = editor.view?.dom;
      if (dom && typeof MutationObserver !== "undefined") {
        watch = new MutationObserver(reads.now);
        watch.observe(dom, { attributes: true, attributeFilter: ["contenteditable"] });
      }
    } catch { /* a view that is not mounted yet: the transaction keeps the value current */ }
    return () => { editor.off("transaction", changed); watch?.disconnect(); reads.cancel(); };
    // select and same are stable module-level functions at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);
  return value;
}

const docOf = (editor: Editor) => editor.state.doc;

/** The open editor's document, as `useEditorRead` reads it: a new one once typing pauses, not after every letter. */
export function useSettledDoc(editor: Editor | null | undefined): Editor["state"]["doc"] | null {
  return useEditorRead<Editor["state"]["doc"] | null>(editor, docOf, null, Object.is);
}