// @vitest-environment node
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { createEditorExtensions } from "./schema";
import {
  LONG_CHAPTER_FAR_CLASS, LONG_CHAPTER_MIN_BLOCKS, LONG_CHAPTER_NEAR, LongChapterWindow, longChapterKey, selectedBlock,
} from "./long-chapter-window";

/** ED-DJELOMICNO-CRTANJE: the blocks far from the caret are marked, the caret's block and its neighbours never. Invented text. */

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function editorOf(blocks: number): Editor {
  const editor = new Editor({
    element: null,
    extensions: [...createEditorExtensions(), LongChapterWindow],
    content: {
      type: "doc",
      content: Array.from({ length: blocks }, (_, i) => ({
        type: "paragraph", attrs: { nodeId: ID(i + 1) }, content: [{ type: "text", text: `Izmišljeni odlomak ${i}.` }],
      })),
    },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

/** The indexes of the marked top-level blocks. */
function marked(editor: Editor): number[] {
  const set = longChapterKey.getState(editor.state)!.set;
  const found: number[] = [];
  let pos = 0;
  editor.state.doc.forEach((node, _o, index) => {
    if (set.find(pos, pos + node.nodeSize).some((d) => d.from === pos && (d as unknown as { type: { attrs: { class?: string } } }).type.attrs.class === LONG_CHAPTER_FAR_CLASS)) found.push(index);
    pos += node.nodeSize;
  });
  return found;
}

function caretIn(editor: Editor, index: number): void {
  let pos = 0;
  editor.state.doc.forEach((node, _o, i) => { if (i < index) pos += node.nodeSize; });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos + 1)));
}

describe("LongChapterWindow", () => {
  it("marks nothing in a short document", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS - 1);
    expect(marked(editor)).toEqual([]);
  });

  it("marks every block except the caret's and its neighbours in a long document", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    caretIn(editor, 100);
    expect(selectedBlock(editor.state)).toBe(100);
    const far = marked(editor);
    expect(far.length).toBe(editor.state.doc.childCount - (2 * LONG_CHAPTER_NEAR + 1));
    for (let i = 100 - LONG_CHAPTER_NEAR; i <= 100 + LONG_CHAPTER_NEAR; i++) expect(far).not.toContain(i);
    expect(far).toContain(100 - LONG_CHAPTER_NEAR - 1);
    expect(far).toContain(100 + LONG_CHAPTER_NEAR + 1);
  });

  it("moves the window with the caret in the same transaction, also to a block far below", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    caretIn(editor, 5);
    caretIn(editor, 240);
    expect(marked(editor)).not.toContain(240);
    expect(marked(editor)).toContain(5);
  });

  it("keeps the window through typing and redraws it after Enter", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    caretIn(editor, 100);
    const before = marked(editor);
    editor.view.dispatch(editor.state.tr.insertText("abc"));
    expect(marked(editor)).toEqual(before);
    editor.commands.splitBlock();
    expect(selectedBlock(editor.state)).toBe(101);
    expect(marked(editor)).not.toContain(101);
    expect(marked(editor)).not.toContain(101 + LONG_CHAPTER_NEAR);
    expect(marked(editor)).toContain(101 + LONG_CHAPTER_NEAR + 1);
    expect(marked(editor)).toContain(96);
  });

  it("changes neither the document nor the text", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 5);
    const json = JSON.stringify(editor.getJSON());
    caretIn(editor, 50);
    expect(JSON.stringify(editor.getJSON())).toBe(json);
  });
});
