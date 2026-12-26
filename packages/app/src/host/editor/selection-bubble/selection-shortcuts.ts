// ED-POB-03: use the same sentence boundaries as the selection menu. Nothing here edits a document.
import { Plugin, PluginKey, Selection, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

import { numberedHeadings } from "../../../../../editor-core/src/outline/index.ts";
import { atUnit, unitRange, type Span } from "./selection-unit";

export const selectionShortcutsKey = new PluginKey("selectionShortcuts");

function chapterRange(state: EditorState): Span | null {
  const { doc, selection } = state;
  const headings = numberedHeadings(doc);
  const start = headings.findLast((h) => h.pos < selection.from);
  if (!start) return null;
  const end = headings.find((h) => h.pos > start.pos && h.level <= start.level)?.pos ?? doc.content.size;
  const last = Selection.findFrom(doc.resolve(end), -1, true);
  return last ? { from: start.pos + 1, to: last.head } : null;
}

function widen(state: EditorState): Span | null {
  const { from, to } = state.selection;
  const grows = (range: Span | null) => range && range.from <= from && range.to >= to &&
    (range.from < from || range.to > to);
  for (const unit of ["sentence", "paragraph"] as const) {
    const range = unitRange(state, unit);
    if (grows(range)) return range;
  }
  const chapter = chapterRange(state);
  return grows(chapter) ? chapter : null;
}

function select(view: EditorView, anchor: number, head: number) {
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, anchor, head)).scrollIntoView());
  return true;
}

export function selectionShortcuts() {
  return new Plugin({
    key: selectionShortcutsKey,
    props: {
      handleClick(view, pos, event) {
        if (!view.editable || view.composing || event.button !== 0 || !(event.ctrlKey || event.metaKey) ||
            event.shiftKey || event.altKey || event.defaultPrevented) return false;
        if (event.target instanceof Element && event.target.closest('a, button, input, [contenteditable="false"]')) return false;
        const span = atUnit(view.state.doc.resolve(pos), "sentence");
        if (!span) return false;
        view.focus();
        return select(view, span.from, span.to);
      },
      handleKeyDown(view, event) {
        if (!view.editable || view.composing || event.isComposing || event.keyCode === 229 ||
            !event.shiftKey || event.altKey || event.defaultPrevented) return false;
        const selection = view.state.selection;
        if (!(selection instanceof TextSelection) || selection.$head.parent.type.spec.code) return false;
        if (event.metaKey || event.ctrlKey) {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return false;
          const range = widen(view.state);
          if (!range) return false;
          return event.key === "ArrowUp" ? select(view, range.to, range.from) : select(view, range.from, range.to);
        }
        // Inline atoms occupy a single document unit, even if their rendered label is longer.
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return false;
        const right = event.key === "ArrowRight";
        const atom = right ? selection.$head.nodeAfter : selection.$head.nodeBefore;
        if (!atom?.isInline || !atom.isAtom || atom.isText) return false;
        return select(view, selection.anchor, selection.head + (right ? atom.nodeSize : -atom.nodeSize));
      },
    },
  });
}
