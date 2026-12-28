// ED-POB-03: use the same sentence boundaries as the selection menu. Nothing here edits a document.
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

import { enableBlockEscape } from "@/components/editor/use-sheet-esc";
import { headingPosition, numberedHeadings } from "../../../../../editor-core/src/outline/index.ts";
import { chapterRange, ONLY_CHAPTER_KEY, onlyChapterKey } from "../left/only-chapter";
import { atUnit, unitRange, type Span } from "./selection-unit";

export const selectionShortcutsKey = new PluginKey("selectionShortcuts");

function* chapterRanges({ doc, selection }: EditorState): Generator<Span> {
  const headings = numberedHeadings(doc);
  // Walk outward from the nearest heading. An earlier sibling cannot contain this selection.
  let level = Infinity;
  for (let i = headings.findLastIndex((h) => h.pos < selection.from); i >= 0; i--) {
    const start = headings[i]!;
    if (start.level >= level) continue;
    level = start.level;
    const end = headings.find((h) => h.pos > start.pos && h.level <= level)?.pos ?? doc.content.size;
    const last = Selection.findFrom(doc.resolve(end), -1, true);
    if (last) yield { from: start.pos + 1, to: last.head };
    if (level === 1) break;
  }
}

function widen(state: EditorState): Span | null {
  const { from, to } = state.selection;
  const grows = (range: Span | null) => range && range.from <= from && range.to >= to &&
    (range.from < from || range.to > to);
  for (const unit of ["sentence", "paragraph"] as const) {
    const range = unitRange(state, unit);
    if (grows(range)) return range;
  }
  for (const chapter of chapterRanges(state)) {
    if (grows(chapter)) return chapter;
  }
  return null;
}

function select(view: EditorView, anchor: number, head: number) {
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, anchor, head)).scrollIntoView());
  return true;
}

// ProseMirror otherwise collapses a selected inline atom to a caret even with Shift held.
// Include the next whole character, including a grapheme split across formatting marks.
function extendNode(view: EditorView, selection: NodeSelection, forward: boolean) {
  const edge = forward ? selection.$to : selection.$from;
  const next = forward ? edge.nodeAfter : edge.nodeBefore;
  if (!next) {
    // At a paragraph edge include only the boundary. Do not lose the node selection
    // at a document edge or jump over a table, figure or other non-text sibling.
    const boundary = forward ? edge.after() : edge.before();
    const outside = edge.doc.resolve(boundary);
    const sibling = forward ? outside.nodeAfter : outside.nodeBefore;
    if (!sibling?.isTextblock) return true;
    return forward ? select(view, selection.from, boundary + 1)
      : select(view, selection.to, boundary - 1);
  }
  if (!next.isInline) return false;
  let length = next.nodeSize;
  if (next.isText) {
    if (typeof Intl.Segmenter !== "function") return false;
    const block = edge.parent;
    // A one-unit break for each inline leaf preserves offsets and separates graphemes.
    const text = block.textBetween(0, block.content.size, "", "\n");
    const cluster = new Intl.Segmenter(undefined, { granularity: "grapheme" })
      .segment(text).containing(edge.parentOffset - (forward ? 0 : 1));
    if (!cluster) return false;
    length = cluster.segment.length;
  }
  return forward ? select(view, selection.from, selection.to + length)
    : select(view, selection.to, selection.from - length);
}

export function selectionShortcuts() {
  return new Plugin({
    key: selectionShortcutsKey,
    view: (view) => ({ destroy: enableBlockEscape(view.dom) }),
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
        if (selection.$head.parent.type.spec.code) return false;
        // A selected formula or footnote occupies a sentence position just like
        // a text selection. Block atoms must keep their own keyboard handling.
        const inlineAtom = selection instanceof NodeSelection && selection.node.isInline &&
          selection.node.isAtom && !selection.node.isText;
        if (event.metaKey || event.ctrlKey) {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return false;
          if (!inlineAtom && !(selection instanceof TextSelection)) return false;
          const range = widen(view.state);
          const only = onlyChapterKey(view.state);
          if (only !== null) {
            // Hidden blocks still belong to the document. Consume the shortcut at the
            // visible boundary so native selection cannot continue into a hidden parent.
            const pos = headingPosition(view.state, only);
            const visible = pos === null ? null : chapterRange(view.state.doc, pos);
            if (!range || !visible || range.from <= visible.start || range.to >= visible.end) return true;
          }
          if (!range) return false;
          return event.key === "ArrowUp" ? select(view, range.to, range.from) : select(view, range.from, range.to);
        }
        // Inline atoms occupy a single document unit, even if their rendered label is longer.
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return false;
        if (!inlineAtom && (!(selection instanceof TextSelection) || selection.$head.textOffset)) return false;
        if (!selection.$head.parent.isTextblock) return false;
        const block = view.nodeDOM(selection.$head.before());
        const rtl = block instanceof Element && getComputedStyle(block).direction === "rtl";
        const right = (event.key === "ArrowRight") !== rtl;
        // A hidden sibling still exists in the document. Stop both native text
        // extension and the explicit step from a selected inline atom at its edge.
        const edge = selection instanceof NodeSelection && !right ? selection.$from : selection.$head;
        if (edge.parentOffset === (right ? edge.parent.content.size : 0)) {
          const only = ONLY_CHAPTER_KEY.getState(view.state);
          if (only?.key != null) {
            const boundary = right ? edge.after() : edge.before();
            if (only.set.find(boundary, boundary).some((d) => (right ? d.from : d.to) === boundary)) return true;
          }
        }
        if (selection instanceof NodeSelection) return extendNode(view, selection, right);
        const atom = right ? selection.$head.nodeAfter : selection.$head.nodeBefore;
        if (!atom?.isInline || !atom.isAtom || atom.isText) return false;
        return select(view, selection.anchor, selection.head + (right ? atom.nodeSize : -atom.nodeSize));
      },
    },
  });
}
