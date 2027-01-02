/**
 * Writing between blocks that hold no running text (ED-POB-102): two tables, a table and a picture, a page break
 * before the first line or after the last one.
 *
 * - A click in such a gap opens an empty paragraph there with the caret in it. Without it the browser puts its caret in
 *   the nearest text it finds, which was the title of the work, and the next word went into it.
 * - A letter typed while a block is selected goes into a new paragraph under it, as Enter does. ProseMirror would put
 *   the letter in place of the block, and the table or the picture was gone.
 *
 * Next to a paragraph a click is left to the editor: there is text to write in.
 */
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, Selection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

const takesText = (node: PMNode | null) => node !== null && node.isTextblock && !node.type.spec.code;

/** An empty paragraph at `pos` with the caret in it; null where none may stand. */
function paragraphAt(state: EditorState, pos: number): Transaction | null {
  const $pos = state.doc.resolve(pos);
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph || !$pos.parent.canReplaceWith($pos.index(), $pos.index(), paragraph)) return null;
  const tr = state.tr.insert(pos, paragraph.create());
  return tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView();
}

/** The place between two top-level blocks at height `y`, when neither of them can be written in; null otherwise. */
export function gapAt(doc: PMNode, y: number, boxOf: (pos: number) => { top: number; bottom: number } | null): number | null {
  let pos = 0;
  let before: PMNode | null = null;
  for (let i = 0; i < doc.childCount; i += 1) {
    const node = doc.child(i);
    const box = boxOf(pos);
    if (!box) return null;
    if (y < box.top) return takesText(before) || takesText(node) ? null : pos;
    if (y <= box.bottom) return null;
    before = node;
    pos += node.nodeSize;
  }
  return before === null || takesText(before) ? null : pos;
}

function boxIn(view: EditorView) {
  return (pos: number) => {
    const dom = view.nodeDOM(pos);
    return dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
  };
}

/** The selected block a letter would now take the place of. */
function blockWritten(view: EditorView): NodeSelection | null {
  const { selection } = view.state;
  return view.editable && !view.composing && selection instanceof NodeSelection && selection.node.isBlock ? selection : null;
}

/** Live view hint on the existing insertion only. No extra step or selection transaction. */
export const GAP_INSERTION = "gapInsertion";

const objectBlock = (node: PMNode) => node.type.name === "image" || node.type.name === "table";

function openLine(view: EditorView, pos: number) {
  const tr = paragraphAt(view.state, pos);
  if (!tr) return false;
  const { nodeBefore, nodeAfter } = view.state.doc.resolve(pos);
  if ((!nodeBefore || objectBlock(nodeBefore)) && (!nodeAfter || objectBlock(nodeAfter))) {
    tr.setMeta(GAP_INSERTION, true);
  }
  view.dispatch(tr);
  view.focus();
  return true;
}

/** A page margin outside the editable DOM cannot deliver a ProseMirror handleClick. */
export function atObjectEdge(view: EditorView, first: boolean, y: number) {
  if (!view.editable || view.composing) return false;
  const { doc } = view.state;
  const node = first ? doc.firstChild : doc.lastChild;
  if (!node || !objectBlock(node)) return false;
  const box = boxIn(view)(first ? 0 : doc.content.size - node.nodeSize);
  if (!box || box.bottom <= box.top) return false;
  const distance = first ? box.top - y : y - box.bottom;
  return distance > 0 && distance <= 16;
}

export function writeAtObjectEdge(view: EditorView, first: boolean, y: number) {
  if (atObjectEdge(view, first, y)) openLine(view, first ? 0 : view.state.doc.content.size);
}

/**
 * Text that comes without a key (dictation, the emoji panel) moves the caret to the first text first and only then sends
 * `beforeinput`. ProseMirror, told of the move in between, puts the selection back on the block and the browser drops the
 * text without a word. So that one move is not passed on; the state keeps the selected block, as it does for a key.
 * A move to the same place by a key or a pointer is the student's own and is passed on.
 */
function holdInsertionCaret(view: EditorView) {
  const doc = view.dom.ownerDocument;
  // A key or a pointer since the selection last changed.
  let byHand = false;
  const touched = () => { byHand = true; };
  const hold = (event: Event) => {
    if (event.target !== doc || byHand || !blockWritten(view) || !view.hasFocus()) return;
    const caret = doc.getSelection();
    if (!caret?.isCollapsed || !caret.anchorNode || caret.anchorNode === view.dom || !view.dom.contains(caret.anchorNode)) return;
    const first = Selection.findFrom(view.state.doc.resolve(0), 1, true);
    if (first && view.posAtDOM(caret.anchorNode, caret.anchorOffset) === first.from) event.stopImmediatePropagation();
  };
  view.dom.addEventListener("keydown", touched, true);
  view.dom.addEventListener("pointerdown", touched, true);
  // On the window, on the way down: ProseMirror listens on the document.
  doc.defaultView?.addEventListener("selectionchange", hold, true);
  return {
    update: (_: EditorView, before: EditorState) => {
      if (!view.state.selection.eq(before.selection)) byHand = false;
    },
    destroy: () => {
      view.dom.removeEventListener("keydown", touched, true);
      view.dom.removeEventListener("pointerdown", touched, true);
      doc.defaultView?.removeEventListener("selectionchange", hold, true);
    },
  };
}

export function writeBetweenBlocks(): Plugin {
  return new Plugin({
    view: holdInsertionCaret,
    props: {
      handleClick(view, _pos, event) {
        // Only the sheet itself: a click on a block, its cell or its button is that block's.
        if (!view.editable || event.button !== 0 || event.shiftKey || event.target !== view.dom) return false;
        const gap = gapAt(view.state.doc, event.clientY, boxIn(view));
        return gap !== null && openLine(view, gap);
      },
      handleDOMEvents: {
        // ProseMirror would write the letter here, in place of the block and before the `beforeinput` that confirms who
        // wrote it (source.ts). The browser sends that event only to a caret in text, so it gets one until then: the
        // state keeps the selected block, and the change below puts the caret where the letter went.
        keypress(view, event) {
          const block = event.ctrlKey || event.metaKey || event.key.length !== 1 ? null : blockWritten(view);
          if (!block) return false;
          const text = Selection.findFrom(view.state.doc.resolve(0), 1, true);
          if (text) {
            const { node, offset } = view.domAtPos(text.from);
            view.dom.ownerDocument.getSelection()?.collapse(node, offset);
            return true;
          }
          // A work with no line of text at all: the letter is still written under the block.
          const tr = paragraphAt(view.state, block.to);
          if (!tr) return false;
          event.preventDefault();
          view.dispatch(tr.insertText(event.key));
          return true;
        },
        beforeinput(view, event) {
          const block = event.inputType === "insertText" && event.data ? blockWritten(view) : null;
          const tr = block && paragraphAt(view.state, block.to);
          if (!tr) return false;
          event.preventDefault();
          // The line and the letter are one change: a key confirms only one, and the letter would be left without it.
          view.dispatch(tr.insertText(event.data!));
          return true;
        },
      },
    },
  });
}
