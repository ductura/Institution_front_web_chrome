// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { redo, undo, undoDepth } from "@tiptap/pm/history";
import { AllSelection, Plugin, TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../editor/extensions-v4";
import { createEditorExtensionsV5 } from "../editor/schema";
import { canSortBlocks, sortBlocks } from "./sort-blocks";

const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const block = (n: number, text: string, type = "paragraph", level = 0): JSONContent => ({
  type, attrs: { nodeId: id(n), level }, content: text ? [{ type: "text", text }] : [],
});

let current: Editor | undefined;
afterEach(() => { current?.destroy(); current = undefined; });

function sheet(content: JSONContent[], editable = true) {
  const editor = new Editor({
    element: document.createElement("div"), editable, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
    content: { type: "doc", content },
  });
  current = editor;
  editor.view.dispatch(editor.state.tr.setSelection(new AllSelection(editor.state.doc)));
  return editor;
}

const ids = (editor: Editor) => editor.state.doc.children.map((node) => node.attrs.nodeId);
const select = (editor: Editor, from: number, to: number) =>
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to)));

describe("ED-POB-135: selected paragraphs and list items", () => {
  it.each([
    { input: ["Žir", "Šuma", "Džep", "Đak", "Ćuk", "Čaj"], order: [6, 5, 3, 4, 2, 1] },
    { input: ["2,9", "2,10", "1.200", "−3,5", "2,1", ""], order: [4, 2, 5, 1, 3, 6] },
    { input: ["1. 1. 2025.", "29.2.2024", "31. 12. 2023."], order: [3, 2, 1] },
    { input: ["31. 12. 2023.", "1. 1. 2025.", "29. 2. 2023."], order: [2, 3, 1] },
    { input: ["9007199254740993", "9007199254740992"], order: [2, 1] },
  ])("detects one order for $input", ({ input, order }) => {
    const editor = sheet(input.map((text, index) => block(index + 1, text)));
    expect(sortBlocks(editor, false)).toBe(true);
    expect(ids(editor)).toEqual(order.map(id));
    expect(sortBlocks(editor, false)).toBe(false);
    expect(undoDepth(editor.state)).toBe(1);
  });

  it("preserves the distinct ids of equal paragraphs, marks and the entire sheet through one undo and redo", () => {
    const editor = sheet([block(1, "M"), block(2, "A"), block(3, "Ž"), block(4, "A"),
      { ...block(5, "B"), content: [{ type: "text", text: "B", marks: [{ type: "bold" }] }] }]);
    const original = editor.state.doc;
    expect(sortBlocks(editor, false)).toBe(true);
    expect(ids(editor)).toEqual([2, 4, 5, 1, 3].map(id));
    const sorted = editor.state.doc;
    expect(sorted.child(2).eq(original.child(4))).toBe(true);
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.eq(original)).toBe(true);
    expect(redo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.eq(sorted)).toBe(true);
  });

  it.each(["bulletItem", "orderedItem"])("keeps the children of each %s and excludes the next block", (type) => {
    const editor = sheet([block(1, "A", type), block(2, "Z", "bulletItem", 1), block(3, "B", type),
      block(4, "D", "orderedItem", 1), block(5, "C", type, 2), block(6, "Ž", type)]);
    select(editor, 1, 8);
    expect(canSortBlocks(editor.state)).toBe(false);
    const original = editor.state.doc;
    select(editor, 16, 1);
    expect(sortBlocks(editor, true)).toBe(true);
    expect(ids(editor)).toEqual([3, 4, 5, 1, 2, 6].map(id));
    expect(editor.state.selection.anchor).toBeGreaterThan(editor.state.selection.head);
    const sorted = editor.state.doc;
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.eq(original)).toBe(true);
    expect(redo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.eq(sorted)).toBe(true);
  });

  it("undoes immediate typing over the sorted selection before undoing the sort", () => {
    const editor = sheet([block(1, "Žir"), block(2, "Čaj")]);
    const original = editor.state.doc;
    expect(sortBlocks(editor, false)).toBe(true);
    const sorted = editor.state.doc;
    expect(ids(editor)).toEqual([id(2), id(1)]);
    editor.view.dispatch(editor.state.tr.insertText("Novo"));
    expect(editor.state.doc.textContent).toBe("Novo");
    expect(undoDepth(editor.state)).toBe(2);
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.eq(sorted)).toBe(true);
    expect(undo(editor.state, editor.view.dispatch)).toBe(true);
    expect(editor.state.doc.eq(original)).toBe(true);
  });

  it("offers one complete replacement to the filter and loses nothing when it refuses", () => {
    const editor = sheet([block(1, "Ž"), block(2, "Č"), block(3, "Č")]);
    const original = editor.state.doc;
    const proposals: string[][] = [];
    editor.registerPlugin(new Plugin({
      filterTransaction(tr) {
        if (!tr.docChanged) return true;
        proposals.push(tr.doc.children.map((node) => node.textContent));
        return false;
      },
    }));
    expect(sortBlocks(editor, false)).toBe(false);
    expect(proposals).toEqual([["Č", "Č", "Ž"]]);
    expect(editor.state.doc).toBe(original);
    expect(undoDepth(editor.state)).toBe(0);
  });

  it("rejects a caret, a single block and mixed selections", () => {
    const editor = sheet([block(1, "B"), block(2, "A", "bulletItem")]);
    expect(sortBlocks(editor, false)).toBe(false);
    select(editor, 1, 1);
    expect(sortBlocks(editor, false)).toBe(false);
    select(editor, 1, 4);
    expect(sortBlocks(editor, false)).toBe(false);
    expect(undoDepth(editor.state)).toBe(0);
  });

  it("leaves a read-only selection alone", () => {
    const editor = sheet([block(1, "B"), block(2, "A")], false);
    expect(sortBlocks(editor, false)).toBe(false);
    expect(ids(editor)).toEqual([id(1), id(2)]);
  });
});
