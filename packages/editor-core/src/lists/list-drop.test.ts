import { Editor } from "@tiptap/core";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import { Step } from "@tiptap/pm/transform";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../editor/extensions-v4";
import { movedTextOf } from "../editor/moved-text";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../editor/schema";
import { beginListDrag, dropListInEditor } from "./index";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
let editor: Editor;
afterEach(() => editor.destroy());

// The same letter in each block. Only the identity tells the two roots apart.
function open(levels: number[] = [0, 0, 1, 2, 0, 1], version = 5) {
  editor = new Editor({
    element: null, enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: { type: "doc", content: levels.map((level, i) => ({
      type: level < 0 ? "paragraph" : i % 2 ? "bulletItem" : "orderedItem",
      attrs: { nodeId: id(i + 1), level: level > 0 ? level : null }, content: [{ type: "text", text: "A" }],
    })) },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 4)));
}

const drag = (from = 3) => beginListDrag(editor.state, from)!;
const levels = () => editor.state.doc.children.map(node => node.attrs.level);
const ids = () => editor.state.doc.children.map(node => node.attrs.nodeId);

describe("list item drag", () => {
  it.each([0, 18])("moves every descendant to %i in one recorded rotation with undo and redo", target => {
    open();
    const before = editor.state;
    const source = drag();
    expect(source).toMatchObject({ from: 3, to: 12, level: 0 });
    const moves: unknown[] = [];
    editor.on("transaction", ({ transaction: tr }) => {
      if (!tr.docChanged) return;
      moves.push(movedTextOf(tr));
      expect(tr.steps).toHaveLength(1);
      expect(Step.fromJSON(editor.schema, tr.steps[0].toJSON()).apply(tr.before).doc?.eq(tr.doc)).toBe(true);
    });
    expect(dropListInEditor(editor, source, target)).toBe(true);
    const after = editor.state;
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ cut: null, spans: expect.arrayContaining([{ from: 3, to: 12, at: target === 0 ? 0 : 9 }]) });
    expect(ids()).toEqual((target === 0 ? [2, 3, 4, 1, 5, 6] : [1, 5, 6, 2, 3, 4]).map(id));
    expect(after.selection.head).toBe(target === 0 ? 1 : 10);
    expect(dropListInEditor(editor, source, target)).toBe(false);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before.doc)).toBe(true);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    expect(editor.commands.undo()).toBe(false);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.eq(after.doc)).toBe(true);
  });

  it.each([
    [0, 9, 1, 5, "C"], [0, 9, 5, 1, "C"],
    [6, 0, 4, 8, "A"], [6, 0, 8, 4, "A"],
    // Inserting an unselected item between two selected items is unsafe too.
    [6, 3, 1, 5, "C"], [0, 6, 4, 8, "A"],
  ] as const)("refuses %i to %i across selection %i to %i before typing", (from, target, anchor, head, kept) => {
    open([0, 0, 0]);
    const tr = editor.state.tr.insertText("B", 4, 5).insertText("C", 7, 8).setMeta("addToHistory", false);
    editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, anchor, head)));
    const before = editor.state;
    const source = drag(from);
    expect(dropListInEditor(editor, source, target)).toBe(false);
    expect(source.plan(before, target)).toBeNull();
    expect(editor.state).toBe(before);
    expect(editor.can().undo()).toBe(false);
    editor.on("transaction", ({ transaction }) => {
      const replay = transaction.steps.reduce((doc, step) => Step.fromJSON(editor.schema, step.toJSON()).apply(doc).doc!, transaction.before);
      expect(replay.eq(transaction.doc)).toBe(true);
    });
    editor.view.dispatch(editor.state.tr.insertText("X"));
    expect(editor.state.doc.textContent).toBe(kept === "C" ? "XC" : "AX");
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before.doc)).toBe(true);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    expect(editor.commands.undo()).toBe(false);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.textContent).toBe(kept === "C" ? "XC" : "AX");
  });

  it.each([0, 18])("keeps a subtree selection ending at the next item when moved to %i", target => {
    open();
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 4, 13)));
    expect(dropListInEditor(editor, drag(), target)).toBe(true);
    const { $from, $to } = editor.state.selection;
    expect($from.parent.attrs.nodeId).toBe(id(2));
    expect($to.parent.attrs.nodeId).toBe(id(4));
    expect($to.parentOffset).toBe(1);
  });

  it("shifts the whole subtree, restoring absent zeroes and the same ids", () => {
    open();
    const before = editor.state;
    const original = ids();
    expect(dropListInEditor(editor, drag(), 3, 1)).toBe(true);
    expect(levels()).toEqual([null, 1, 2, 3, null, 1]);
    expect(ids()).toEqual(original);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before.doc)).toBe(true);
    expect(editor.commands.redo()).toBe(true);
    expect(dropListInEditor(editor, drag(), 3, -1)).toBe(true);
    expect(editor.state.doc.eq(before.doc)).toBe(true);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
  });

  it("does not split another subtree, jump over prose, or shift only some descendants", () => {
    open([0, 0, 1, 8, 0, 1, -1, 0]);
    const source = drag();
    for (const pos of [-1, 1, 3, 6, 9, 12, 15, 21, 24, 25, Infinity, NaN]) expect(source.plan(editor.state, pos)).toBeNull();
    for (const pos of [-1, 1, 18, 24, 25, NaN]) expect(beginListDrag(editor.state, pos)).toBeNull();
    expect(dropListInEditor(editor, source, 3, 1)).toBe(false);
    expect(dropListInEditor(editor, source, 3, -1)).toBe(false);
    expect(dropListInEditor(editor, source, 0, 1)).toBe(false);
    expect(editor.commands.undo()).toBe(false);
  });

  it("leaves v4 levels alone", () => {
    open([0, 0], 4);
    expect(dropListInEditor(editor, drag(), 3, 1)).toBe(false);
    expect(editor.commands.undo()).toBe(false);
  });

  it("refuses a stale selection or document, read-only editor and filtered transactions", () => {
    open();
    const stale = drag();
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 8)));
    expect(dropListInEditor(editor, stale, 0)).toBe(false);
    const old = drag();
    editor.view.dispatch(editor.state.tr.insertText("B", 1, 2));
    expect(dropListInEditor(editor, old, 0)).toBe(false);
    const source = drag();
    editor.setEditable(false, false);
    expect(dropListInEditor(editor, source, 0)).toBe(false);
    editor.setEditable(true, false);
    const filter = new Plugin({ filterTransaction: tr => !tr.docChanged });
    editor.view.updateState(editor.state.reconfigure({ plugins: [...editor.state.plugins, filter] }));
    const before = editor.state;
    expect(dropListInEditor(editor, source, 0)).toBe(false);
    expect(dropListInEditor(editor, source, 3, 1)).toBe(false);
    expect(editor.state.doc).toBe(before.doc);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
  });
});
