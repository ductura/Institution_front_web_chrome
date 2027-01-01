// @vitest-environment jsdom
import { DOMParser } from "@tiptap/pm/model";
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import { afterEach, describe, expect, it } from "vitest";

import { revisionZeroDocumentV5 } from "../../../packages/editor-core/src/document/document/revision-zero";
import { V4_CORE_EXTENSIONS } from "../../../packages/editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "../../../packages/editor-core/src/editor/interop-v4";
import { applyParagraphStyle, removeParagraphStyle, saveParagraphStyle, saveStyleFromSelection, selectedStyleLook } from "../../../packages/editor-core/src/editor/paragraph-styles";
import { createEditorExtensionsV5 } from "../../../packages/editor-core/src/editor/schema";

// §2.24 in the editor (ED-POB-117). Synthetic data only.

const ID = "77777777-7777-4777-8777-000000000001";
const style = { id: ID, name: "Istaknuto", align: "center" as const, indent: 2, marks: ["bold" as const] };
const editors: Editor[] = [];
afterEach(() => editors.splice(0).forEach((editor) => editor.destroy()));

function editorWith(...paragraphs: Record<string, unknown>[]) {
  const content = canonicalToTiptapV5(revisionZeroDocumentV5()) as { content: unknown[] };
  content.content = paragraphs.map((attrs, i) => ({
    type: "paragraph",
    attrs: { nodeId: `00000000-0000-4000-8000-00000000000${i}`, ...attrs },
    content: [{ type: "text", text: "Ogledni tekst" }],
  }));
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: content as object });
  editors.push(editor);
  return editor;
}

const drawn = (editor: Editor) => [...editor.view.dom.querySelectorAll("p")].map((p) => ({
  align: p.getAttribute("data-styled-align") ?? "", weight: p.hasAttribute("data-styled-bold") ? "bold" : "", indent: p.getAttribute("data-indent"),
}));
const written = (editor: Editor) => {
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error("not a document");
  return result.doc;
};
const plain = { align: "", weight: "", indent: null };
const look = { align: "center", weight: "bold", indent: "2" };

describe("paragraph styles in the editor", () => {
  it("draws a style on every paragraph of it, and a change of it changes them all in one undo step", () => {
    const editor = editorWith({}, {}, {});
    expect(saveParagraphStyle(editor, style)).toBe(true);
    editor.commands.setTextSelection({ from: 2, to: 18 });
    expect(applyParagraphStyle(editor, ID)).toBe(true);
    expect(drawn(editor)).toEqual([look, look, plain]);
    expect(saveParagraphStyle(editor, { id: ID, name: "Istaknuto", align: "right" })).toBe(true);
    const right = { align: "right", weight: "", indent: null };
    expect(drawn(editor)).toEqual([right, right, plain]);
    undo(editor.state, editor.view.dispatch);
    expect(drawn(editor)).toEqual([look, look, plain]);
    undo(editor.state, editor.view.dispatch);
    expect(drawn(editor)).toEqual([plain, plain, plain]);
    expect(written(editor)).toHaveProperty("paragraphStyles");
    redo(editor.state, editor.view.dispatch);
    expect(drawn(editor)).toEqual([look, look, plain]);
  });

  it("names no style on the part of a definition, so the work stays readable", () => {
    const editor = editorWith({ definition: "term" }, {});
    saveParagraphStyle(editor, style);
    editor.commands.setTextSelection({ from: 2, to: 2 });
    expect(applyParagraphStyle(editor, ID)).toBe(false);
    editor.commands.selectAll();
    expect(applyParagraphStyle(editor, ID)).toBe(true);
    expect(written(editor).nodes).toMatchObject([{ definition: "term" }, { style: ID }]);
    expect(written(editor).nodes[0]).not.toHaveProperty("style");
  });

  it("leaves what a paragraph carries itself, an explicit left and no indent included", () => {
    const editor = editorWith({ style: ID }, { style: ID, align: "left", indent: 0 });
    saveParagraphStyle(editor, style);
    // The text is bold by hand in neither; the style makes both bold, the second keeps its place.
    expect(drawn(editor)).toEqual([look, { align: "", weight: "bold", indent: null }]);
    expect(written(editor).nodes).toMatchObject([{ style: ID }, { style: ID, align: "left", indent: 0 }]);
  });

  it("keeps the two overrides through cut and paste, and reads no own indent from a drawn one", () => {
    const editor = editorWith({ style: ID, align: "left", indent: 0 }, { style: ID });
    saveParagraphStyle(editor, style);
    const own = editor.view.serializeForClipboard(editor.state.doc.slice(0)).dom.innerHTML;
    const again = editorWith({});
    again.commands.setContent(own);
    expect(again.getJSON().content![0]!.attrs).toMatchObject({ style: ID, align: "left", indent: 0 });
    again.commands.setContent(editor.view.dom.querySelectorAll("p")[1]!.outerHTML);
    expect(again.getJSON().content![0]!.attrs).toMatchObject({ style: ID, align: null, indent: null });
  });

  // When the browser itself edits across paragraphs, the editor reads them back from the DOM with these rules.
  it("draws nothing the editor would read back as the student's own formatting", () => {
    const editor = editorWith({ style: ID }, { style: ID });
    saveParagraphStyle(editor, { ...style, marks: ["bold", "italic", "underline", "smallCaps", { type: "letterSpacing", twips: 20 }] });
    const read = DOMParser.fromSchema(editor.schema).parse(editor.view.dom);
    read.descendants((node) => { expect(node.marks).toEqual([]); });
    expect(read.childCount).toBe(2);
    expect(read.child(0).attrs).toMatchObject({ style: ID, align: null, indent: null });
  });

  it("takes a removed style off its paragraphs and keeps their own formatting", () => {
    const editor = editorWith({ style: ID, align: "right" });
    saveParagraphStyle(editor, style);
    expect(removeParagraphStyle(editor, ID)).toBe(true);
    expect(written(editor)).not.toHaveProperty("paragraphStyles");
    expect(written(editor).nodes[0]).toMatchObject({ align: "right" });
    expect(written(editor).nodes[0]).not.toHaveProperty("style");
  });

  it("refuses a name the format refuses, a style the work does not hold and a locked sheet", () => {
    const editor = editorWith({});
    saveParagraphStyle(editor, style);
    const other = "77777777-7777-4777-8777-000000000002";
    expect(saveParagraphStyle(editor, { id: other, name: "istaknuto" })).toBe(false);
    expect(applyParagraphStyle(editor, other)).toBe(false);
    expect(removeParagraphStyle(editor, other)).toBe(false);
    editor.setEditable(false);
    expect(applyParagraphStyle(editor, ID)).toBe(false);
  });

  it("reads the look of the selected paragraph: its own keys over its style's", () => {
    const editor = editorWith({ style: ID, align: "right" });
    saveParagraphStyle(editor, style);
    editor.commands.setTextSelection({ from: 1, to: 14 });
    editor.commands.toggleItalic();
    expect(selectedStyleLook(editor)).toEqual({ align: "right", indent: 2, marks: ["bold", "italic"] });
  });

  it("takes no style from the part of a definition and gives it none", () => {
    const editor = editorWith({ definition: "term", align: "right" });
    editor.commands.setTextSelection(2);
    expect(selectedStyleLook(editor)).toBeNull();
    expect(saveStyleFromSelection(editor, ID, "Istaknuto")).toBe(false);
    expect(written(editor)).not.toHaveProperty("paragraphStyles");
    expect(written(editor).nodes[0]).toMatchObject({ definition: "term", align: "right" });
  });

  it.each([
    ["a plain paragraph", [{}], 2, 2],
    ["own alignment and indent", [{ align: "right", indent: 3 }], 2, 2],
    ["part of the text marked", [{}], 2, 5],
    ["several paragraphs", [{ align: "center" }, {}], 2, 20],
    ["the part of a definition alone", [{ definition: "term" }], 2, 2],
    ["a definition first, then a paragraph", [{ definition: "term" }, { align: "right" }], 2, 20],
    ["a paragraph first, then a definition", [{ align: "right" }, { definition: "description" }], 2, 20],
  ])("leaves a valid work after saving and after updating a style: %s", (_, paragraphs, from, to) => {
    const editor = editorWith(...paragraphs);
    editor.commands.setTextSelection({ from, to });
    editor.commands.toggleBold();
    saveStyleFromSelection(editor, ID, "Istaknuto");
    expect(() => written(editor)).not.toThrow();
    editor.commands.toggleItalic();
    saveStyleFromSelection(editor, ID, "Istaknuto");
    expect(() => written(editor)).not.toThrow();
  });

  it("keeps the student's own style after the work is opened again, and a style can carry no font", () => {
    const editor = editorWith({}, {});
    saveParagraphStyle(editor, style);
    editor.commands.setTextSelection(2);
    applyParagraphStyle(editor, ID);
    const saved = written(editor);
    const reopened = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(saved) as object });
    editors.push(reopened);
    expect(written(reopened)).toEqual(saved);
    expect(drawn(reopened)).toEqual([look, plain]);
    // The faculty sets the font: a style that names one is not a style of the format.
    expect(saveParagraphStyle(reopened, { ...style, fontFamily: "Arial" } as typeof style)).toBe(false);
  });
});
