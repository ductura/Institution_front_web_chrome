// @vitest-environment node
import { Editor, type JSONContent } from "@tiptap/core";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { createEditorExtensions, NODE_ID_ATTRIBUTE } from "../editor/schema";

import { moveParagraphInEditor, paragraphMoveRefusal } from "./index";

/** ED-OGL-3: "Pomakni odlomak gore/dolje". Invented text only. */

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const para = (n: number, text: string): JSONContent => ({ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: id(n) }, content: [{ type: "text", text }] });

function editorWith(content: JSONContent[], editable = true): Editor {
  const editor = new Editor({ element: null, editable, extensions: createEditorExtensions(), content: { type: "doc", content } });
  // Without a DOM the editor's state starts without the extension plugins (identity, history).
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}
function cursorIn(editor: Editor, index: number): void {
  let pos = 0;
  for (let i = 0; i < index; i += 1) pos += editor.state.doc.child(i).nodeSize;
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos + 1)));
}
const texts = (editor: Editor) => editor.state.doc.children.map((n) => n.textContent);
const ids = (editor: Editor) => editor.state.doc.children.map((n) => n.attrs[NODE_ID_ATTRIBUTE] as string);

describe("moveParagraphInEditor", () => {
  it.each(["up", "down"] as const)("never inserts after a refused cut moving %s", (direction) => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Isto."), para(3, "Isto."), para(4, "Kraj.")]);
    const start = editor.state.doc.child(0).nodeSize + 1;
    const end = start + editor.state.doc.child(1).nodeSize + 1;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, start, end)));
    const attempts: number[] = [];
    const refuseCut = new Plugin({
      filterTransaction(tr) {
        if (!tr.docChanged) return true;
        const change = tr.doc.childCount - tr.before.childCount;
        attempts.push(change);
        return change >= 0;
      },
    });
    editor.view.updateState(editor.state.reconfigure({ plugins: [...editor.state.plugins, refuseCut] }));
    const before = editor.state;
    expect(moveParagraphInEditor(editor, direction)).toBe(false);
    expect(attempts).toEqual([-2]);
    expect(editor.state.doc).toBe(before.doc);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    expect(ids(editor)).toEqual([id(1), id(2), id(3), id(4)]);
    expect(editor.commands.undo()).toBe(false);
  });

  it("swaps the block with the previous one and keeps the ids", () => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Drugi."), para(3, "Treći.")]);
    cursorIn(editor, 1);
    expect(moveParagraphInEditor(editor, "up")).toBe(true);
    expect(texts(editor)).toEqual(["Drugi.", "Prvi.", "Treći."]);
    expect(ids(editor)).toEqual([id(2), id(1), id(3)]);
    expect(editor.state.selection.$from.parent.textContent).toBe("Drugi.");
  });

  it("swaps the block with the next one", () => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Drugi."), para(3, "Treći.")]);
    cursorIn(editor, 1);
    expect(moveParagraphInEditor(editor, "down")).toBe(true);
    expect(texts(editor)).toEqual(["Prvi.", "Treći.", "Drugi."]);
    expect(ids(editor)).toEqual([id(1), id(3), id(2)]);
    expect(editor.state.selection.$from.parent.textContent).toBe("Drugi.");
  });

  it("does nothing at the edges of the document", () => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Drugi.")]);
    cursorIn(editor, 0);
    expect(paragraphMoveRefusal(editor, "up")).toBe("edge");
    expect(moveParagraphInEditor(editor, "up")).toBe(false);
    cursorIn(editor, 1);
    expect(moveParagraphInEditor(editor, "down")).toBe(false);
    expect(texts(editor)).toEqual(["Prvi.", "Drugi."]);
  });

  it("does nothing in a read-only work", () => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Drugi.")], false);
    cursorIn(editor, 1);
    expect(paragraphMoveRefusal(editor, "up")).toBe("read-only");
    expect(moveParagraphInEditor(editor, "up")).toBe(false);
  });

  it("keeps each of two identical paragraphs under its own id", () => {
    const editor = editorWith([para(1, "Isto."), para(2, "Isto."), para(3, "Kraj.")]);
    cursorIn(editor, 1);
    expect(moveParagraphInEditor(editor, "down")).toBe(true);
    expect(texts(editor)).toEqual(["Isto.", "Kraj.", "Isto."]);
    expect(ids(editor)).toEqual([id(1), id(3), id(2)]);
  });

  it("undoes as one step", () => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Drugi.")]);
    cursorIn(editor, 1);
    moveParagraphInEditor(editor, "up");
    editor.commands.undo();
    expect(texts(editor)).toEqual(["Prvi.", "Drugi."]);
  });
});
