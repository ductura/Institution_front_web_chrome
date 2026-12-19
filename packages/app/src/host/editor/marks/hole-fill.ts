// ED-OGL-4 "Dopuni mjesto" (sample tools.js): the marked place "[?]" is replaced by the text the student writes, and the
// note kept beside the place goes with it.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

import { clearHoleNote, holeContext } from "./hole-note";
import { holePlaces, type Place } from "./marks-model";

/** The place to fill: the one the selection is in, else the next one after the caret, else the first. Null when there is none. */
export function holeToFill(doc: PmNode, from: number, to: number): Place | null {
  const places = holePlaces(doc);
  return places.find((p) => from >= p.from && to <= p.to) ?? places.find((p) => p.from >= to) ?? places[0] ?? null;
}

/** True when the document has a place to fill. */
export const hasHoleToFill = (editor: Editor | null): boolean =>
  Boolean(editor && !editor.isDestroyed && holePlaces(editor.state.doc).length > 0);

/** Replaces the place with `text`; false when the editor cannot be written, the text is empty or there is no place. */
export function fillHole(editor: Editor | null, text: string, store: Pick<Storage, "getItem" | "setItem"> | null, workId: string): boolean {
  const value = text.trim();
  if (!editor || editor.isDestroyed || !editor.isEditable || value === "") return false;
  const { from, to } = editor.state.selection;
  const place = holeToFill(editor.state.doc, from, to);
  if (!place) return false;
  if (workId) clearHoleNote(store, workId, holeContext(editor.state.doc, place));
  return editor.chain().focus().insertContentAt({ from: place.from, to: place.to }, value).run();
}
