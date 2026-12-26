import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Selection, TextSelection, type EditorState } from "@tiptap/pm/state";
import { cssZoomOf } from "@ductura/ui";
import { useEffect, useRef } from "react";

type Place = { block: string; offset: number };
const valid = (id: unknown): id is string => typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/u.test(id);

export function editPlace(state: EditorState): Place | null {
  const { $head, empty } = state.selection;
  const block: unknown = $head.parent.attrs.nodeId;
  return empty && $head.depth === 1 && $head.parent.isTextblock && valid(block)
    ? { block, offset: $head.parentOffset } : null;
}

export function locateEdit(doc: PmNode, raw: unknown): number | null {
  if (!raw || typeof raw !== "object" || !("block" in raw) || !("offset" in raw)) return null;
  const { block, offset } = raw;
  if (!valid(block) || typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0) return null;
  let found: number | null = null;
  doc.forEach((node, at) => {
    if (node.attrs.nodeId !== block || !node.isTextblock) return;
    if (found !== null || offset > node.content.size) { found = -1; return; }
    const pos = at + 1 + offset;
    const here = doc.resolve(pos);
    // Offsets are UTF-16. Never resume inside a character after another device edits the block.
    found = here.textOffset && /^[\uDC00-\uDFFF]/u.test(here.nodeAfter?.text ?? "") ? -1 : pos;
  });
  return found === -1 ? null : found;
}

const parsePlace = (raw: string | null) => JSON.parse(raw ?? "null") as Place | null;

/** The cursor where nobody has put it yet: at the start of a new work, at the end of one read from the device. */
const untouched = ({ selection, doc }: EditorState) =>
  selection.empty && (selection.from === 1 || selection.eq(Selection.atEnd(doc)));

/** Pages of a long work are laid out some time after it opens; past this the sheet stays where it is. */
const SETTLE_MS = 5000;
const TOUCHED = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Brings the place into view and keeps it there while the pages above it are still being laid out. Moves only the sheet,
 * and stops for good at the reader's first touch, wheel or key. Returns the stop.
 */
function followPlace(editor: Editor, stage: HTMLElement, placeOf: () => number | null): () => void {
  let frame = 0;
  const show = () => {
    const pos = placeOf();
    if (!stage.isConnected || editor.isDestroyed || editor.isFocused || pos === null || editor.state.selection.head !== pos) return stop();
    const box = stage.getBoundingClientRect();
    const caret = editor.view.coordsAtPos(pos);
    if (caret.bottom > box.bottom || caret.top < box.top) {
      stage.scrollTop += (caret.top - box.top - box.height / 3) / (cssZoomOf(stage) || 1);
    }
  };
  const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(show); };
  const laidOut = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
  const timer = setTimeout(() => stop(), SETTLE_MS);
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    laidOut?.disconnect();
    for (const name of TOUCHED) window.removeEventListener(name, stop, true);
  }
  for (const name of TOUCHED) window.addEventListener(name, stop, { capture: true, passive: true });
  laidOut?.observe(editor.view.dom);
  later();
  return stop;
}

/**
 * ED-POB-10: the place of the last edit in one work. Store only an opaque block id and an offset, never draft text.
 * The tab keeps it at every letter; the device gets it when the writing moves to another block and when the page is
 * hidden or left, so a closed browser opens the work at the same place. Sign-out empties the tab's copy first, and only
 * that copy is ever put on the device, so nothing comes back after it.
 */
export function useLastEdit(editor: Editor | null, documentId: string | undefined, writable: boolean) {
  const last = useRef<Place | null>(null);
  const started = useRef<Editor | null>(null);
  useEffect(() => {
    if (!editor || editor.isDestroyed || !writable || !documentId) return;
    const key = "ductura.editor.edit-place." + documentId;
    const toDevice = () => {
      try {
        const kept = window.sessionStorage.getItem(key);
        if (kept) window.localStorage.setItem(key, kept);
      } catch { /* this tab only */ }
    };
    const onHide = () => { if (document.visibilityState === "hidden") toDevice(); };
    const remember = () => {
      if (!editor.isEditable) return;
      // Table cells own the DOM focus. The editor selection can still point at an earlier paragraph.
      const root = editor.view.dom;
      const active = root.ownerDocument.activeElement;
      const inCell = !!active && root.contains(active) && !!active.closest("td[data-row], th[data-row]");
      if (!inCell && !editor.isFocused) return;
      const next = inCell ? null : editPlace(editor.state);
      const moved = next?.block !== last.current?.block;
      last.current = next;
      // Never let a delayed write recreate the key after sign-out.
      try {
        if (next) window.sessionStorage.setItem(key, JSON.stringify(next));
        else {
          window.sessionStorage.removeItem(key);
          window.localStorage.removeItem(key);
        }
      } catch { /* memory only */ }
      if (moved) toDevice();
    };
    try { last.current = parsePlace(window.sessionStorage.getItem(key)) ?? parsePlace(window.localStorage.getItem(key)); }
    catch { last.current = null; }
    const initial = editor.state;
    const auto = started.current !== editor && last.current && !location.hash && !location.search;
    let unfollow = () => {};
    const frame = requestAnimationFrame(() => {
      started.current = editor;
      if (!auto || editor.isDestroyed || !editor.isEditable || editor.isFocused || editor.view.composing) return;
      const state = editor.state;
      if (state.doc !== initial.doc || !state.selection.eq(initial.selection) ||
          !untouched(state) || document.querySelector("dialog[open]")) return;
      const stage = editor.view.dom.closest<HTMLElement>("[data-work-scroll]");
      if (!stage || stage.scrollTop > 0) return;
      const pos = locateEdit(state.doc, last.current);
      if (pos !== null) {
        // Do not call focus on open (especially on phones).
        editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos))
          .setMeta("addToHistory", false));
        // A blurred ProseMirror does not scroll to its selection.
        unfollow = followPlace(editor, stage, () => locateEdit(editor.state.doc, last.current));
      }
    });
    editor.on("update", remember);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", toDevice);
    return () => {
      cancelAnimationFrame(frame);
      unfollow();
      editor.off("update", remember);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", toDevice);
      toDevice();
      last.current = null;
    };
  }, [editor, documentId, writable]);

  return () => {
    if (!editor || editor.isDestroyed || !editor.isEditable || !documentId) return false;
    const pos = locateEdit(editor.state.doc, last.current);
    if (pos === null) return false;
    return editor.chain().focus().setTextSelection(pos).scrollIntoView().run();
  };
}
