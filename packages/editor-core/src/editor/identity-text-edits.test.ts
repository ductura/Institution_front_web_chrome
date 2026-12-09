import { Editor } from "@tiptap/core";
import { Node as PmNode } from "@tiptap/pm/model";
import { describe, expect, it, vi } from "vitest";

import type { NodeId } from "../document/document";

import type { TiptapDocumentJSON } from "./interop";
import { createEditorExtensions, NODE_ID_ATTRIBUTE } from "./schema";

/**
 * ED-BRZINA-20MS: an edit inside one text block of a settled document does not trace every block of the document
 * (that was most of the time of a key on a chapter of 30 000 words), and the ids stay as the full trace would keep them.
 * Synthetic text only.
 */

const IDS = [0, 1, 2].map((n) => `aaaaaaaa-0000-4000-8000-00000000000${n}` as NodeId);

function open(): Editor {
  const content: TiptapDocumentJSON = {
    type: "doc",
    content: IDS.map((id, n) => ({ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: id }, content: [{ type: "text", text: `Blok broj ${n}.` }] })),
  };
  const editor = new Editor({ element: null, extensions: createEditorExtensions(), content });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

const ids = (editor: Editor) => editor.state.doc.children.map((child) => child.attrs[NODE_ID_ATTRIBUTE] as string);

function walks(editor: Editor, edit: () => void): number {
  const spy = vi.spyOn(PmNode.prototype, "descendants");
  try {
    edit();
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
  void editor;
}

describe("edits inside one text block of a settled document", () => {
  it("keep every id and skip the trace of the whole document", () => {
    const editor = open();
    // The first edit settles the document with the full trace.
    editor.view.dispatch(editor.state.tr.insertText("x", 2));
    const full = walks(editor, () => editor.view.dispatch(editor.state.tr.split(editor.state.doc.child(0).nodeSize - 1)));
    expect(full).toBeGreaterThan(0);

    const settled = open();
    settled.view.dispatch(settled.state.tr.insertText("x", 2));
    const before = ids(settled);
    const typed = walks(settled, () => {
      settled.view.dispatch(settled.state.tr.insertText("abc", 4));
      settled.view.dispatch(settled.state.tr.delete(3, 5));
      settled.view.dispatch(settled.state.tr.addMark(2, 6, settled.state.schema.marks["bold"]!.create()));
    });
    expect(typed).toBe(0);
    expect(ids(settled)).toEqual(before);
    editor.destroy();
    settled.destroy();
  });

  it("still trace a split, so the new block gets a new id and the first keeps its own", () => {
    const editor = open();
    editor.view.dispatch(editor.state.tr.insertText("x", 2));
    editor.view.dispatch(editor.state.tr.split(5));
    const after = ids(editor);
    expect(after).toHaveLength(4);
    expect(after[0]).toBe(IDS[0]);
    expect(new Set(after).size).toBe(4);
    editor.destroy();
  });

  it("still repair a repeated id on the first edit", () => {
    const content: TiptapDocumentJSON = {
      type: "doc",
      content: [0, 1].map((n) => ({ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: IDS[0] }, content: [{ type: "text", text: `Blok ${n}` }] })),
    };
    const editor = new Editor({ element: null, extensions: createEditorExtensions(), content });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editor.view.dispatch(editor.state.tr.insertText("x", 2));
    expect(new Set(ids(editor)).size).toBe(2);
    editor.destroy();
  });
});
