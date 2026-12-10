// @vitest-environment node
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { ChapterNumbers, chapterNumbersOf, numberedHeadings } from "./chapter-numbers";
import { createEditorExtensions } from "./schema";
import { changesPlainTextOnly } from "./text-only-edit";

/** ED-DJELOMICNO-CRTANJE: which transactions leave the derived numbers alone, and that the moved numbers equal a rebuild. Invented text. */

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function editorOf(): Editor {
  const editor = new Editor({
    element: null,
    extensions: [...createEditorExtensions(), ChapterNumbers],
    content: {
      type: "doc",
      content: [
        { type: "heading", attrs: { nodeId: ID(1), level: 1 }, content: [{ type: "text", text: "Uvod" }] },
        { type: "paragraph", attrs: { nodeId: ID(2) }, content: [{ type: "text", text: "Izmišljeni odlomak." }] },
        { type: "heading", attrs: { nodeId: ID(3), level: 2 }, content: [{ type: "text", text: "Dio" }] },
        { type: "paragraph", attrs: { nodeId: ID(4) }, content: [{ type: "text", text: "Drugi odlomak." }] },
        { type: "heading", attrs: { nodeId: ID(5), level: 1 }, content: [{ type: "text", text: "Kraj" }] },
      ],
    },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

const numbersOf = (editor: Editor) =>
  chapterNumbersOf(editor.state).find().map((d) => [d.from, (d as unknown as { type: { attrs: Record<string, string> } }).type.attrs["data-chapter-number"]]);
const rebuilt = (editor: Editor) => numberedHeadings(editor.state.doc).map((h) => [h.pos, h.number]);

describe("changesPlainTextOnly", () => {
  it("is true for typing, deleting and a mark inside one text block", () => {
    const editor = editorOf();
    expect(changesPlainTextOnly(editor.state.tr.insertText("abc", 8))).toBe(true);
    expect(changesPlainTextOnly(editor.state.tr.delete(8, 10))).toBe(true);
    expect(changesPlainTextOnly(editor.state.tr.addMark(8, 12, editor.schema.marks.bold!.create()))).toBe(true);
  });

  it("is false for no step, a split, a join, a block, an atom and a type change", () => {
    const editor = editorOf();
    expect(changesPlainTextOnly(editor.state.tr)).toBe(false);
    expect(changesPlainTextOnly(editor.state.tr.split(10))).toBe(false);
    const h2 = editor.state.doc.child(0).nodeSize;
    expect(changesPlainTextOnly(editor.state.tr.join(h2))).toBe(false);
    expect(changesPlainTextOnly(editor.state.tr.delete(0, h2))).toBe(false);
    expect(changesPlainTextOnly(editor.state.tr.replaceWith(8, 8, editor.schema.nodes.paragraph!.create()))).toBe(false);
    expect(changesPlainTextOnly(editor.state.tr.setNodeMarkup(0, editor.schema.nodes.paragraph))).toBe(false);
  });
});

describe("the chapter numbers after typing", () => {
  it("equal a rebuild after plain typing, and follow a rebuild after a structural edit", () => {
    const editor = editorOf();
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 10)));
    for (const ch of "novi tekst") editor.view.dispatch(editor.state.tr.insertText(ch));
    expect(numbersOf(editor)).toEqual(rebuilt(editor));
    expect(numbersOf(editor).map(([, n]) => n)).toEqual(["1", "1.1", "2"]);
    editor.view.dispatch(editor.state.tr.insertText("Poglavlje", 1, 5)); // text of a heading
    expect(numbersOf(editor)).toEqual(rebuilt(editor));
    editor.commands.setTextSelection(10);
    editor.commands.splitBlock();
    editor.commands.setNode("heading", { level: 1 });
    expect(numbersOf(editor)).toEqual(rebuilt(editor));
    expect(numbersOf(editor).length).toBe(4);
  });
});
