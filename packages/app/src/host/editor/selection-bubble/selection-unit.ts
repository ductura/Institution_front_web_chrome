// ED-ODABIR-KRATKI: the sentence or the paragraph around the caret (or around the start of a selection). "Više" in the
// bubble widens the selection to one of them; the plus beside the caret offers the sentence. Sentences come from
// `sentenceSpans`, the same split Alt+↑/↓ uses, so the two never disagree on where a sentence ends.
import type { Editor } from "@tiptap/core";
import type { ResolvedPos } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";

import { sentenceSpans } from "../../../../../editor-core/src/outline/index.ts";

export type Unit = "sentence" | "paragraph";
export type Span = { readonly from: number; readonly to: number };

/** One character for every inline atom (footnote, citation, break), so offsets into the text are document offsets. */
const ATOM = "￼";

/** The span of `unit` at `offset` in one block's text; null on an empty block or between two sentences. */
export function unitSpan(text: string, offset: number, unit: Unit): Span | null {
  if (unit === "paragraph") {
    const from = text.length - text.trimStart().length;
    const to = text.trimEnd().length;
    return to > from ? { from, to } : null;
  }
  return sentenceSpans(text).find((s) => offset >= s.from && offset <= s.to) ?? null;
}

/** The document range of `unit` where the selection starts; null outside one text block (never reaches into another). */
export function unitRange(state: EditorState, unit: Unit): Span | null {
  const { $from, $to } = state.selection;
  return $from.sameParent($to) ? atUnit($from, unit) : null;
}

export function atUnit($from: ResolvedPos, unit: Unit): Span | null {
  const block = $from.parent;
  if (!block.isTextblock || block.type.spec.code === true) return null;
  const text = block.textBetween(0, block.content.size, undefined, ATOM);
  const span = unitSpan(text, $from.parentOffset, unit);
  if (span === null) return null;
  const start = $from.start();
  return { from: start + span.from, to: start + span.to };
}

/** Selects `unit` around the caret; false when there is none (empty block, unclear border), then nothing moves. */
export function selectUnit(editor: Editor, unit: Unit): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const range = unitRange(editor.state, unit);
  if (range === null) return false;
  return editor.chain().focus().setTextSelection(range).run();
}
