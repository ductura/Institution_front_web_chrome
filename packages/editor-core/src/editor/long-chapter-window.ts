/**
 * ED-DJELOMICNO-CRTANJE: partial drawing of a long chapter (Daniel 9. 12., WEB#1764: at most 20 ms a letter on 30 000+ words).
 *
 * A chapter of 30 000 words has about a thousand top-level blocks, and every letter laid out and moved the selection in
 * all of them. In a long chapter the editor root gets `data-long-chapter` (CSS: every top-level block is
 * `content-visibility: auto`), so the browser draws and lays out only the blocks near the screen; their text stays in
 * the page, in the accessibility tree and in find-in-page. The block that holds the selection and a few around it get
 * the class `long-chapter-near` (CSS: `content-visibility: visible`), so they are always laid out by the very
 * transaction that moves the caret into them. Only those few blocks are decorated: a decoration per far block made
 * ProseMirror's view update walk about a thousand decorations for each of the thousand blocks on every key (a third of
 * the time of a key on a 4x slower CPU). This is what `content-visibility: auto` on every block could not
 * do: a caret in a new block below the screen stayed in the previous block (e2e editor-prototip-izgled).
 *
 * Only decorations: the document, the steps and the evidence are not touched. A short document (fewer than
 * `LONG_CHAPTER_MIN_BLOCKS` top-level blocks) gets no decoration at all.
 */

import { Extension } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const LONG_CHAPTER_MIN_BLOCKS = 200;
/** Blocks before and after the one with the selection that stay laid out (arrow keys, Enter, a click on the next line). */
export const LONG_CHAPTER_NEAR = 3;
export const LONG_CHAPTER_NEAR_CLASS = "long-chapter-near";
export const LONG_CHAPTER_ATTRIBUTE = "data-long-chapter";

export const longChapterKey = new PluginKey<LongChapterState>("longChapterWindow");

type LongChapterState = { selected: number; count: number; set: DecorationSet };

/** Index of the top-level block that holds the selection head. */
export function selectedBlock(state: EditorState): number {
  const head = state.selection.$head;
  return head.depth === 0 ? Math.min(head.index(0), Math.max(0, state.doc.childCount - 1)) : head.index(0);
}

/** The decorations for `doc`: the blocks `selected - near .. selected + near`, nothing for a short document. */
export function nearBlocks(doc: PmNode, selected: number, near: number = LONG_CHAPTER_NEAR): DecorationSet {
  if (doc.childCount < LONG_CHAPTER_MIN_BLOCKS) return DecorationSet.empty;
  const first = Math.max(0, selected - near);
  const last = Math.min(doc.childCount - 1, selected + near);
  const decorations: Decoration[] = [];
  let pos = 0;
  for (let index = 0; index <= last; index++) {
    const end = pos + doc.child(index).nodeSize;
    if (index >= first) decorations.push(Decoration.node(pos, end, { class: LONG_CHAPTER_NEAR_CLASS }));
    pos = end;
  }
  return DecorationSet.create(doc, decorations);
}

export const LongChapterWindow = Extension.create({
  name: "longChapterWindow",

  addProseMirrorPlugins() {
    return [
      new Plugin<LongChapterState>({
        key: longChapterKey,
        state: {
          init(_config, state) {
            const selected = selectedBlock(state);
            return { selected, count: state.doc.childCount, set: nearBlocks(state.doc, selected) };
          },
          apply(tr, value, _old, state) {
            const selected = selectedBlock(state);
            const count = state.doc.childCount;
            // Typing inside a block keeps its decorations (mapped); a moved caret or a changed number of blocks redraws them.
            if (selected === value.selected && count === value.count) {
              return tr.docChanged ? { ...value, set: value.set.map(tr.mapping, tr.doc) } : value;
            }
            return { selected, count, set: nearBlocks(state.doc, selected) };
          },
        },
        props: {
          decorations(state) {
            return longChapterKey.getState(state)?.set ?? DecorationSet.empty;
          },
          attributes(state): { [name: string]: string } {
            return state.doc.childCount >= LONG_CHAPTER_MIN_BLOCKS ? { [LONG_CHAPTER_ATTRIBUTE]: "" } : {};
          },
        },
      }),
    ];
  },
});
