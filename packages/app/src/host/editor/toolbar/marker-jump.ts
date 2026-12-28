import type { Editor } from "@tiptap/core";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import { safeMarker } from "@/components/editor/addons/marker-palette";
import { headingPosition } from "../../../../../editor-core/src/outline/index";
import { chapterRange, onlyChapterKey } from "../left/only-chapter";
import { QUIET_SELECTION } from "../selection-bubble/bubble-model";

type Hit = { from: number; to: number };
export type MarkerDirection = "previous" | "next";

/** Only text highlights in the visible chapter. A change of typeface inside a highlight does not split it. */
export function markerHits(state: EditorState): Map<string, Hit[]> {
  const hits = new Map<string, Hit[]>();
  const highlight = state.schema.marks.highlight;
  if (!highlight) return hits;
  const { doc } = state;
  const key = onlyChapterKey(state);
  const heading = key === null ? null : headingPosition(state, key);
  const range = heading === null ? null : chapterRange(doc, heading);
  if (key !== null && !range) return hits;
  doc.nodesBetween(range?.start ?? 0, range?.end ?? doc.content.size, (node, pos) => {
    if (!node.isText) return;
    const raw: unknown = highlight.isInSet(node.marks)?.attrs.color;
    const colour = typeof raw === "string" ? safeMarker(raw) : null;
    if (!colour) return;
    const spans = hits.get(colour) ?? [];
    const last = spans.at(-1);
    if (last && last.to === pos) last.to += node.nodeSize;
    else spans.push({ from: pos, to: pos + node.nodeSize });
    hits.set(colour, spans);
  });
  return hits;
}

export function markerTarget(state: EditorState, colour: string, direction: MarkerDirection): Hit | undefined {
  const spans = markerHits(state).get(colour);
  if (!spans) return;
  const { from, to } = state.selection;
  return direction === "next"
    ? spans.find(hit => hit.from >= to) ?? spans[0]
    : spans.findLast(hit => hit.to <= from) ?? spans.at(-1);
}

/** Resolve again on the current document. Navigation changes the selection alone. */
export function jumpToMarker(editor: Editor, colour: string, direction: MarkerDirection): boolean {
  if (editor.isDestroyed) return false;
  const { state } = editor;
  const hit = markerTarget(state, colour, direction);
  if (!hit) return false;
  const selection = TextSelection.create(state.doc, hit.from, hit.to);
  editor.view.dispatch(state.tr.setSelection(selection).setMeta(QUIET_SELECTION, true).setMeta("addToHistory", false).scrollIntoView());
  if (editor.isDestroyed || !editor.state.selection.eq(selection)) return false;
  editor.view.focus();
  return true;
}
