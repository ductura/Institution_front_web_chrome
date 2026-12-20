import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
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

/** One tab, one document. Store only an opaque block id and an offset, never draft text. */
export function useLastEdit(editor: Editor | null, documentId: string | undefined, writable: boolean) {
  const place = useRef<Place | null>(null);
  const started = useRef<Editor | null>(null);
  useEffect(() => {
    if (!editor || editor.isDestroyed || !writable || !documentId) return;
    const key = "ductura.editor.edit-place." + documentId;
    const remember = () => {
      if (!editor.isEditable) return;
      // Table cells own the DOM focus. The editor selection can still point at an earlier paragraph.
      const root = editor.view.dom;
      const active = root.ownerDocument.activeElement;
      const inCell = !!active && root.contains(active) && !!active.closest("td[data-row], th[data-row]");
      if (!inCell && !editor.isFocused) return;
      const next = inCell ? null : editPlace(editor.state);
      place.current = next;
      // Never let a delayed write or unmount recreate the key after sign-out.
      try {
        if (next) window.sessionStorage.setItem(key, JSON.stringify(next));
        else window.sessionStorage.removeItem(key);
      } catch { /* memory only */ }
    };
    try { place.current = JSON.parse(window.sessionStorage.getItem(key) ?? "null") as Place | null; }
    catch { place.current = null; }
    const initial = editor.state;
    const auto = started.current !== editor && place.current && !location.hash && !location.search;
    let settle = 0;
    const frame = requestAnimationFrame(() => {
      started.current = editor;
      if (!auto || editor.isDestroyed || !editor.isEditable || editor.isFocused || editor.view.composing) return;
      const state = editor.state;
      if (state.doc !== initial.doc || !state.selection.eq(initial.selection) ||
          state.selection.from !== 1 || !state.selection.empty || document.querySelector("dialog[open]")) return;
      const stage = editor.view.dom.closest<HTMLElement>("[data-work-scroll]");
      if (!stage || stage.scrollTop > 0) return;
      const pos = locateEdit(state.doc, place.current);
      if (pos !== null) {
        // Do not call focus on open (especially on phones).
        editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos))
          .setMeta("addToHistory", false));
        // A blurred ProseMirror does not scroll to its selection. Wait for page
        // widgets, and move only the sheet if the reader has not moved already.
        settle = requestAnimationFrame(() => {
          if (!stage.isConnected || stage.scrollTop > 0 || editor.isDestroyed || editor.isFocused ||
              editor.state.doc !== state.doc || editor.state.selection.head !== pos) return;
          const box = stage.getBoundingClientRect();
          const caret = editor.view.coordsAtPos(pos);
          if (caret.bottom > box.bottom || caret.top < box.top) {
            stage.scrollTop += (caret.top - box.top - box.height / 3) / (cssZoomOf(stage) || 1);
          }
        });
      }
    });
    editor.on("update", remember);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settle);
      editor.off("update", remember);
      place.current = null;
    };
  }, [editor, documentId, writable]);

  return () => {
    if (!editor || editor.isDestroyed || !editor.isEditable || !documentId) return false;
    const pos = locateEdit(editor.state.doc, place.current);
    if (pos === null) return false;
    return editor.chain().focus().setTextSelection(pos).scrollIntoView().run();
  };
}
