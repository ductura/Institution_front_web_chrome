/**
 * ED-POB-84: a source dragged from the literature onto the sheet is cited where it is dropped. The citation is written by
 * the same command as "Umetni navod" (`insertCitation`), so the writing record and the replay see the same change.
 *
 * The drag carries only the id of the source, under a type of its own and never as text, so no other field and no cell of
 * a table can take it in. It is answered only while a drag that began in this list is on its way: another tab or page
 * cannot start one, and an id that is not among the sources of this work writes nothing. Every other drag stays as it was.
 */
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

import { insertCitationAt } from "@/components/editor/citations/citation-document";

import styles from "./source-drag.module.css";

export const SOURCE_DRAG_TYPE = "application/x-ductura-source";

type Point = Pick<DragEvent, "clientX" | "clientY" | "target">;

/** The place in the text under the pointer; null outside the sheet and on a formula, picture, table, note or code. */
export function placeUnder(view: EditorView, { clientX, clientY, target }: Point): number | null {
  if (!(target instanceof Node) || !view.dom.contains(target)) return null;
  const found = view.posAtCoords({ top: clientY, left: clientX });
  if (!found) return null;
  const over = found.inside < 0 ? null : view.state.doc.nodeAt(found.inside);
  // Beside another citation is a place as good as any in the text.
  return over && over.isAtom && !over.isText && over.type.name !== "citation" ? null : found.pos;
}

/** What a drop of `sourceId` at `point` would write, as one step of its own for undo; null where nothing may be written. */
export function dropOf(editor: Editor, sourceId: string, point: Point): { at: number; tr: Transaction } | null {
  if (editor.isDestroyed || !editor.isEditable) return null;
  const at = placeUnder(editor.view, point);
  const tr = at === null ? null : insertCitationAt(editor.state, at, sourceId, "", true);
  return at === null || !tr ? null : { at, tr: closeHistory(tr) };
}

let last: AbortController | null = null;

/** Starts the drag of one source of `editor`'s work. Everything it listens to goes with the end of the drag. */
export function dragSource(editor: Editor, sourceId: string, start: DragEvent): void {
  dragToSheet(editor, SOURCE_DRAG_TYPE, sourceId, start, (point) => dropOf(editor, sourceId, point));
}

/** Only an id travels in the browser. Rebuild the transaction on drop, since the document may have changed. */
export function dragToSheet(
  editor: Editor, type: string, id: string, start: DragEvent,
  resolve: (point: Point) => { at: number; tr: Transaction } | null,
  onApplied?: () => void,
): void {
  if (!start.isTrusted || !start.dataTransfer) return;
  // The row of an earlier drag may have gone from the page before it could tell of its end.
  last?.abort();
  const drag = last = new AbortController();
  start.dataTransfer.setData(type, id);
  start.dataTransfer.effectAllowed = "copy";

  const line = document.createElement("div");
  line.className = styles.line!;
  line.dataset.sourceDrop = "";
  line.hidden = true;
  document.body.append(line);
  drag.signal.addEventListener("abort", () => line.remove());

  const ours = (event: DragEvent) => event.isTrusted && event.dataTransfer?.types.includes(type) === true;
  const onSheet = (event: DragEvent) => !editor.isDestroyed && event.target instanceof Node && editor.view.dom.contains(event.target);
  const over = (event: DragEvent) => {
    const drop = ours(event) ? resolve(event) : null;
    line.hidden = drop === null;
    if (drop) {
      const place = editor.view.coordsAtPos(drop.at);
      line.style.insetInlineStart = `${place.left}px`;
      line.style.insetBlockStart = `${place.top}px`;
      line.style.blockSize = `${place.bottom - place.top}px`;
    }
    if (!ours(event) || !onSheet(event)) return;
    // Answered here also where nothing can be dropped, so that the pointer says so.
    event.preventDefault();
    event.dataTransfer!.dropEffect = drop ? "copy" : "none";
  };
  const drop = (event: DragEvent) => {
    drag.abort();
    if (!ours(event) || !onSheet(event)) return;
    // The editor leaves a drop that is already answered alone.
    event.preventDefault();
    const found = event.dataTransfer!.getData(type) === id ? resolve(event) : null;
    if (!found) return;
    const before = editor.state.doc;
    editor.view.dispatch(found.tr);
    if (!editor.state.doc.eq(before)) onApplied?.();
    editor.view.focus();
  };
  const listen = { capture: true, signal: drag.signal };
  document.addEventListener("dragenter", over, listen);
  document.addEventListener("dragover", over, listen);
  document.addEventListener("drop", drop, listen);
  document.addEventListener("dragend", () => drag.abort(), listen);
  // Any other drag that starts meanwhile is not this one.
  document.addEventListener("dragstart", (event) => { if (event !== start) drag.abort(); }, listen);
}
