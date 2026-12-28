// @vitest-environment node
import { Editor } from "@tiptap/core";
import { Schema } from "@tiptap/pm/model";
import { AllSelection, EditorState, NodeSelection, Plugin, Selection, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";

import { movedTextOf } from "../editor/moved-text";
import { createEditorExtensionsV4 } from "../editor/schema";
import { V4_CORE_EXTENSIONS } from "../editor/extensions-v4";
import { beginBlockDrag, dropBlocksInEditor } from "./index";

const schema = new Schema({ nodes: {
  doc: { content: "(paragraph | image)+" },
  paragraph: { content: "text*", attrs: { nodeId: { default: null } } },
  image: { atom: true, attrs: { nodeId: { default: null } } },
  text: {},
} });
const line = (nodeId: string, word: string) => schema.node("paragraph", { nodeId }, schema.text(word));
// Block boundaries 0, 3, 7, 8, 13, 16. The repeated text has different identities.
const doc = schema.node("doc", null, [
  line("a", "A"), line("b", "BB"), schema.node("image", { nodeId: "c" }), line("d", "DDD"), line("e", "A"),
]);
const select = (anchor: number, head = anchor) => EditorState.create({
  doc, selection: TextSelection.create(doc, anchor, head),
});

describe("planning a block drop", () => {
  it.each([[5, 9], [9, 5]])("keeps the original paragraph and image for %i to %i", (anchor, head) => {
    const state = select(anchor, head);
    const drag = beginBlockDrag(state, 7)!;
    expect(drag).toMatchObject({ from: 3, to: 8, selected: true });
    const up = drag.plan(state, 0)!;
    const down = drag.plan(state, 16)!;
    expect(up).toEqual({ start: 0, middle: 3, stop: 8, at: 0 });
    expect(down).toEqual({ start: 3, middle: 8, stop: 16, at: 11 });
    for (const range of [doc.slice(up.middle, up.stop), doc.slice(down.start, down.middle)]) {
      expect(range.content.child(0)).toBe(doc.child(1));
      expect(range.content.child(1)).toBe(doc.child(2));
      expect(range.content.content.map(node => node.attrs.nodeId)).toEqual(["b", "c"]);
    }
    expect(state.doc).toBe(doc);
  });

  it("includes the last paragraph once a character is selected but ignores a selection elsewhere", () => {
    const state = select(10, 5);
    expect(beginBlockDrag(state, 8)).toMatchObject({ from: 3, to: 13, selected: true });
    expect(beginBlockDrag(state, 13)).toMatchObject({ from: 13, to: 16, selected: false });
    expect(beginBlockDrag(select(4), 3)).toMatchObject({ from: 3, to: 7 });
  });

  it("handles a node selection and refuses boundaries inside or next to the source", () => {
    const state = EditorState.create({ doc, selection: NodeSelection.create(doc, 7) });
    const drag = beginBlockDrag(state, 7)!;
    expect(drag).toMatchObject({ from: 7, to: 8, selected: true });
    expect(drag.plan(state, 13)).toEqual({ start: 7, middle: 8, stop: 13, at: 12 });
    const all = EditorState.create({ doc, selection: new AllSelection(doc) });
    for (const target of [0, 3, 7, 8, 13, 16]) expect(beginBlockDrag(all, 3)!.plan(all, target)).toBeNull();
  });

  it("rejects stale targets even when offsets still fit and the text looks identical", () => {
    const state = select(5, 9);
    const drag = beginBlockDrag(state, 7)!;
    expect(drag.plan(state, 16)).not.toBeNull();
    const changed = state.apply(state.tr.setNodeAttribute(13, "nodeId", "new"));
    expect(changed.doc.textContent).toBe(doc.textContent);
    expect(drag.plan(changed, 16)).toBeNull();
    expect(drag.plan(select(4), 16)).toBeNull();
    expect(drag.plan(state.apply(state.tr.setMeta("preview", true)), 16)).not.toBeNull();
  });

  it("rejects invalid handles and targets without resolving out of bounds", () => {
    const state = select(5);
    const drag = beginBlockDrag(state, 3)!;
    expect(beginBlockDrag(state, 16)).toBeNull();
    for (const pos of [-1, 1, 1.5, 10, 17, NaN, Infinity]) {
      expect(beginBlockDrag(state, pos)).toBeNull();
      expect(drag.plan(state, pos)).toBeNull();
    }
  });
});

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
function work(imageLast = false) {
  const nodes = [...doc.children];
  if (imageLast) nodes[4] = doc.child(2);
  const editor = new Editor({
    element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", content: nodes.map((node, i) => ({
      ...node.toJSON(), attrs: { nodeId: id(i + 1), ...(node.isAtom && { widthPercent: 50, align: "center", landscape: false }) },
    })) },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

describe("dropping blocks in the editor", () => {
  it.each([0, 16])("rotates once to %i, keeping the reversed selection, ids and both spans through undo and redo", target => {
    const editor = work();
    const before = editor.state.doc;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(before, 11, 5)));
    const selection = editor.state.selection;
    const drag = beginBlockDrag(editor.state, 7)!;
    const attempts: number[] = [];
    editor.on("transaction", ({ transaction: tr }) => {
      if (!tr.docChanged) return;
      attempts.push(tr.steps.length);
      if (attempts.length === 1) expect(movedTextOf(tr)).toEqual({ cut: null, spans: target === 0
        ? [{ from: 3, to: 13, at: 0 }, { from: 0, to: 3, at: 10 }]
        : [{ from: 13, to: 16, at: 3 }, { from: 3, to: 13, at: 6 }] });
    });
    expect(dropBlocksInEditor(editor, drag, target)).toBe(true);
    const after = editor.state;
    expect(attempts).toEqual([1]);
    expect(after.doc.children.map(node => node.attrs.nodeId)).toEqual((target === 0 ? [2, 3, 4, 1, 5] : [1, 5, 2, 3, 4]).map(id));
    expect(after.selection).toMatchObject(target === 0 ? { anchor: 8, head: 2 } : { anchor: 14, head: 8 });
    expect(dropBlocksInEditor(editor, drag, target)).toBe(false);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(editor.state.selection.eq(selection)).toBe(true);
    expect(editor.commands.undo()).toBe(false);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.eq(after.doc)).toBe(true);
    expect(editor.state.selection.eq(after.selection)).toBe(true);
    editor.destroy();
  });

  it("moves an image over several blocks and keeps a separate caret on its original text", () => {
    const editor = work();
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 5)));
    expect(dropBlocksInEditor(editor, beginBlockDrag(editor.state, 7)!, 0)).toBe(true);
    expect(editor.state.selection.head).toBe(6);
    expect(editor.state.doc.child(0).attrs.nodeId).toBe(id(3));
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));
    expect(dropBlocksInEditor(editor, beginBlockDrag(editor.state, 0)!, 16)).toBe(true);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.from).toBe(15);
    expect(editor.state.doc.child(4).attrs.nodeId).toBe(id(3));
    editor.destroy();
  });

  it.each([[1, 4], [4, 1]])("does not extend the range %i to %i when its excluded next block moves away", (anchor, head) => {
    const editor = work();
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, anchor, head)));
    expect(dropBlocksInEditor(editor, beginBlockDrag(editor.state, 3)!, 16)).toBe(true);
    const { selection } = editor.state;
    expect(editor.state.doc.textBetween(selection.from, selection.to)).toBe("A");
    expect(selection.anchor > selection.head).toBe(anchor > head);
    editor.destroy();
  });

  it("never deletes first or records a rejected, stale or read-only drop", () => {
    const editor = work();
    let attempts = 0;
    const refuse = new Plugin({ filterTransaction(tr) {
      if (!tr.docChanged) return true;
      attempts++;
      return false;
    } });
    editor.view.updateState(editor.state.reconfigure({ plugins: [...editor.state.plugins, refuse] }));
    const before = editor.state;
    const drag = beginBlockDrag(before, 0)!;
    editor.setEditable(false, false);
    expect(dropBlocksInEditor(editor, drag, 16)).toBe(false);
    editor.setEditable(true, false);
    expect(dropBlocksInEditor(editor, drag, 7)).toBe(false);
    expect(editor.state.doc).toBe(before.doc);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(before.doc, 6)));
    expect(dropBlocksInEditor(editor, drag, 16)).toBe(false);
    expect(attempts).toBe(1);
    expect(editor.commands.undo()).toBe(false);
    editor.destroy();
  });
});

describe("a text selection through a trailing image", () => {
  it.each([[5, 9, 0], [9, 5, 0], [5, 9, 13], [9, 5, 13]])(
    "keeps the image for another drag after moving %i to %i across boundary %i", (anchor, head, target) => {
      const editor = work();
      editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, anchor, head)));
      const before = editor.state;
      const at = target === 0 ? 0 : 8;
      expect(dropBlocksInEditor(editor, beginBlockDrag(before, 3)!, target)).toBe(true);
      const after = editor.state;
      expect(after.selection).toMatchObject({ anchor: at + anchor - 3, head: at + head - 3 });
      expect(after.doc.nodeAt(at + 4)?.attrs.nodeId).toBe(id(3));
      expect(editor.commands.undo()).toBe(true);
      expect(editor.state.doc.eq(before.doc)).toBe(true);
      expect(editor.state.selection.eq(before.selection)).toBe(true);
      expect(editor.commands.redo()).toBe(true);
      expect(editor.state.doc.eq(after.doc)).toBe(true);
      expect(editor.state.selection.eq(after.selection)).toBe(true);
      const again = beginBlockDrag(editor.state, at)!;
      expect(again).toMatchObject({ from: at, to: at + 5 });
      expect(dropBlocksInEditor(editor, again, target === 0 ? 8 : 3)).toBe(true);
      expect(editor.state.doc.eq(before.doc)).toBe(true);
      expect(editor.state.selection.eq(before.selection)).toBe(true);
      editor.destroy();
    });
});

describe("dragging through an image without a following text position", () => {
  it.each([[5, 9], [9, 5]])("keeps %i to %i through redo and another drop without including a neighbouring image", (anchor, head) => {
    for (const imageLast of [false, true]) {
      const editor = work(imageLast);
      editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, anchor, head)));
      const before = editor.state;
      const target = imageLast ? 13 : 16;
      const at = target - 5;
      expect(dropBlocksInEditor(editor, beginBlockDrag(before, 3)!, target)).toBe(true);
      const after = editor.state;
      expect(after.selection).toMatchObject({ from: at + 2, to: target });
      expect(after.selection.anchor > after.selection.head).toBe(anchor > head);
      expect(Selection.fromJSON(after.doc, after.selection.toJSON()).eq(after.selection)).toBe(true);
      // A new block inserted just outside the range must not become selected.
      const inserted = after.tr.insert(target, after.schema.nodes.paragraph.create());
      expect(inserted.selection.eq(after.selection)).toBe(true);
      expect(after.selection.getBookmark().map(inserted.mapping).resolve(inserted.doc).eq(after.selection)).toBe(true);
      expect(editor.commands.undo()).toBe(true);
      expect(editor.state.doc.eq(before.doc)).toBe(true);
      expect(editor.state.selection.eq(before.selection)).toBe(true);
      expect(editor.commands.redo()).toBe(true);
      expect(editor.state.doc.eq(after.doc)).toBe(true);
      expect(editor.state.selection.eq(after.selection)).toBe(true);
      const again = beginBlockDrag(editor.state, at)!;
      expect(again).toMatchObject({ from: at, to: target });
      expect(dropBlocksInEditor(editor, again, 3)).toBe(true);
      expect(editor.state.doc.eq(before.doc)).toBe(true);
      expect(editor.state.selection.eq(before.selection)).toBe(true);
      editor.destroy();
    }
  });
});

it("reuses the selection constructor and its JSON reader after reloading the move commands", async () => {
  const editor = work(true);
  try {
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 5, 9)));
    const before = editor.state;
    expect(dropBlocksInEditor(editor, beginBlockDrag(before, 3)!, 13)).toBe(true);
    const original = editor.state.selection;
    expect(editor.commands.undo()).toBe(true);

    vi.resetModules();
    const reloaded = await import("./move-paragraph");
    expect(reloaded.dropBlocksInEditor(editor, beginBlockDrag(editor.state, 3)!, 13)).toBe(true);
    const current = editor.state.selection;
    expect(current.constructor).toBe(original.constructor);
    expect(Selection.fromJSON(editor.state.doc, current.toJSON()).eq(current)).toBe(true);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.selection.eq(before.selection)).toBe(true);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.selection.eq(original)).toBe(true);
  } finally {
    editor.destroy();
  }
});
