// @vitest-environment node
import { Editor, type JSONContent } from "@tiptap/core";
import { NodeSelection, Plugin, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../editor/extensions-v4";
import { movedTextOf } from "../editor/moved-text";
import { createEditorExtensions, createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../editor/schema";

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
  it.each(["up", "down"] as const)("never loses or duplicates blocks when a filter rejects the replacement moving %s", (direction) => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Isto."), para(3, "Isto."), para(4, "Kraj.")]);
    const start = editor.state.doc.child(0).nodeSize + 1;
    const end = start + editor.state.doc.child(1).nodeSize + 1;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, start, end)));
    const attempts: number[] = [];
    const refuseInsert = new Plugin({
      filterTransaction(tr) {
        if (!tr.docChanged) return true;
        const change = tr.doc.childCount - tr.before.childCount;
        attempts.push(change);
        return change < 0;
      },
    });
    editor.view.updateState(editor.state.reconfigure({ plugins: [...editor.state.plugins, refuseInsert] }));
    const before = editor.state;
    expect(moveParagraphInEditor(editor, direction)).toBe(false);
    expect(attempts).toEqual([0]);
    expect(editor.state.doc).toBe(before.doc);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    expect(ids(editor)).toEqual([id(1), id(2), id(3), id(4)]);
    expect(editor.commands.undo()).toBe(false);
  });

  it("keeps the trailing atom's id on undo and redo, even after text is edited and restored", () => {
    const editor = new Editor({
      element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: { type: "doc", content: [
        para(1, "Prije."),
        { type: "image", attrs: { nodeId: id(2), widthPercent: 50, align: "center", landscape: false } },
        { type: "table", attrs: { nodeId: id(3), rows: [["A"]], header: false, stripes: false, landscape: false } },
      ] },
    });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const before = editor.state.doc;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(before, 1, before.child(0).nodeSize - 1)));
    expect(moveParagraphInEditor(editor, "down")).toBe(true);
    const after = editor.state.doc;
    expect(ids(editor)).toEqual([id(2), id(1), id(3)]);
    editor.view.dispatch(editor.state.tr.insertText("Novo."));
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(after)).toBe(true);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.eq(after)).toBe(true);
    expect(editor.commands.undo()).toBe(true);
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, before.child(0).nodeSize)));
    expect(moveParagraphInEditor(editor, "down")).toBe(true);
    expect(ids(editor)).toEqual([id(1), id(3), id(2)]);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(editor.commands.redo()).toBe(true);
    expect(ids(editor)).toEqual([id(1), id(3), id(2)]);
    editor.destroy();
  });

  it("rotates identical boxes across each other in one step and keeps nested ids, selection and history", () => {
    const box = (n: number) => ({ type: "box", attrs: { nodeId: id(n), kind: "theorem" }, content: [para(n + 1, "Isto.")] });
    const editor = new Editor({
      element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: { type: "doc", content: [
        para(8, "Prije."), { type: "image", attrs: { nodeId: id(1), widthPercent: 50, align: "center", landscape: false } },
        { type: "table", attrs: { nodeId: id(2), rows: [["A"]], header: false, stripes: false, landscape: false } },
        box(3), box(5), para(7, "Kraj."),
      ] },
    });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const before = editor.state.doc;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(before, before.child(0).nodeSize + 4, 1)));
    const attempts: number[] = [];
    editor.on("transaction", ({ transaction: tr }) => {
      if (!tr.docChanged) return;
      attempts.push(tr.steps.length);
      if (attempts.length === 1) expect(movedTextOf(tr)?.cut).toBeNull();
    });
    expect(moveParagraphInEditor(editor, "down")).toBe(true);
    expect(attempts).toEqual([1]);
    expect(ids(editor)).toEqual([5, 8, 1, 2, 3, 7].map(id));
    const after = editor.state.doc;
    for (const [i, old] of [4, 0, 1, 2, 3, 5].entries()) expect(after.child(i)).toBe(before.child(old));
    expect(editor.state.selection.anchor).toBeGreaterThan(editor.state.selection.head);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.eq(after)).toBe(true);
    editor.destroy();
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

  it("leaves the excluded next paragraph behind when the selection ends at its start", () => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Drugi.")]);
    const before = editor.state.doc;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(before, before.child(0).nodeSize + 1, 1)));
    expect(moveParagraphInEditor(editor, "down")).toBe(true);
    const { doc, selection } = editor.state;
    expect(doc.textBetween(selection.from, selection.to)).toBe("Prvi.");
    expect(selection.anchor).toBeGreaterThan(selection.head);
    editor.destroy();
  });

  it("undoes as one step", () => {
    const editor = editorWith([para(1, "Prvi."), para(2, "Drugi.")]);
    cursorIn(editor, 1);
    moveParagraphInEditor(editor, "up");
    editor.commands.undo();
    expect(texts(editor)).toEqual(["Prvi.", "Drugi."]);
  });
});
