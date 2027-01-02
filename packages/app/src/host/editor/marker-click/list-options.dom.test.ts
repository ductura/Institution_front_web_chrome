// @vitest-environment jsdom
// ED-POB-97: the chosen marker style and start number are written to the document and are there after reopening.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4";
import { revisionZeroDocumentV5 } from "../../../../../editor-core/src/document/document/revision-zero";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { listItemEnterV5 } from "../../../../../editor-core/src/editor/extensions-v5";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { listAt, parseSign, parseStart, setListChecks, setListSign, setListStart, setListStyle, toggleChecked } from "./list-options";

let editor: Editor;
afterEach(() => editor?.destroy());

const item = (type: string, text: string, level?: number) => ({ type, ...(level ? { attrs: { level } } : {}), content: [{ type: "text", text }] });

function open(content: object): Editor {
  editor = new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content });
  return editor;
}
const sample = () => ({ type: "doc", content: [
  item("orderedItem", "prva"), item("orderedItem", "pod", 1), item("orderedItem", "druga"), item("bulletItem", "crtica"), item("orderedItem", "nova"),
] });
const caretIn = (text: string) => {
  let at = -1;
  editor.state.doc.descendants((node, pos) => { if (node.isText && node.text === text) at = pos; });
  editor.commands.setTextSelection(at);
};
const field = (name: string) => (editor.getJSON().content ?? []).map((node) => node.attrs?.[name] ?? null);

describe("ED-POB-97 the style and start number of a list", () => {
  it("styles every item of the same list and level, and no other", () => {
    open(sample());
    caretIn("druga");
    expect(listAt(editor)!.run.map((entry) => entry.node.textContent).sort()).toEqual(["druga", "prva"]);
    setListStyle(editor, "upperRomanDot");
    expect(field("listStyle")).toEqual(["upperRomanDot", null, "upperRomanDot", null, null]);
    setListStyle(editor, null);
    expect(field("listStyle")).toEqual([null, null, null, null, null]);
  });

  it("starts the number at the one item, and both stay after the work is reopened", () => {
    open(canonicalToTiptapV5(revisionZeroDocumentV5()) as object);
    editor.commands.setContent(sample());
    caretIn("druga");
    setListStart(editor, 7);
    setListStyle(editor, "lowerLetterParen");
    expect(field("start")).toEqual([null, null, 7, null, null]);
    const saved = tiptapToCanonicalV5(editor.getJSON());
    if (!saved.ok) throw new Error("the work was not written");
    expect(validateDocumentV5(saved.doc)).toMatchObject({ ok: true });
    editor.destroy();
    open(canonicalToTiptapV5(saved.doc) as object);
    expect(field("start")).toEqual([null, null, 7, null, null]);
    expect(field("listStyle")).toEqual(["lowerLetterParen", null, "lowerLetterParen", null, null]);
  });

  it("takes only a whole number a list can start at, and an empty field clears it", () => {
    expect(["", " 3 ", "0", "1.5", "abc", "32768"].map(parseStart)).toEqual([null, 3, undefined, undefined, undefined, undefined]);
  });

  it("keeps the student's own sign on the whole list, draws it, and a style replaces it", () => {
    open({ type: "doc", content: [item("bulletItem", "prva"), item("bulletItem", "druga"), item("orderedItem", "broj")] });
    caretIn("druga");
    setListSign(editor, "✓");
    expect(field("marker")).toEqual(["✓", "✓", null]);
    const saved = tiptapToCanonicalV5(editor.getJSON());
    if (!saved.ok) throw new Error("the work was not written");
    expect(validateDocumentV5(saved.doc)).toMatchObject({ ok: true });
    editor.destroy();
    open(canonicalToTiptapV5(saved.doc) as object);
    expect(field("marker")).toEqual(["✓", "✓", null]);
    const dom = editor.schema.nodes.bulletItem!.spec.toDOM!(editor.state.doc.child(0)) as [string, Record<string, string>];
    expect(dom[1].style).toContain('list-style-type:"✓ "');
    caretIn("prva");
    setListStyle(editor, "square");
    expect(field("marker")).toEqual([null, null, null]);
    expect(field("listStyle")).toEqual(["square", "square", null]);
  });

  it("takes one visible character as the sign, and an empty field clears it", () => {
    expect(["", " ✓ ", "§", "ab", "\u200b"].map(parseSign)).toEqual([null, "✓", "§", undefined, undefined]);
  });
});

describe("ED-POB-120 a list with checkboxes", () => {
  const bullets = () => ({ type: "doc", content: [item("bulletItem", "prva"), item("bulletItem", "druga")] });
  const drawn = () => (editor.schema.nodes.bulletItem!.spec.toDOM!(editor.state.doc.firstChild!) as unknown as [string, { style?: string }])[1].style;

  it("gives the whole list checkboxes, ticks one item and keeps both after the work is reopened", () => {
    open(canonicalToTiptapV5(revisionZeroDocumentV5()) as object);
    editor.commands.setContent(bullets());
    caretIn("prva");
    setListChecks(editor, true);
    expect(drawn()).toBe('list-style-type:"☐ "');
    toggleChecked(editor);
    setListChecks(editor, true);
    expect(field("checked")).toEqual([true, false]);
    expect(drawn()).toBe('list-style-type:"☒ "');
    const saved = tiptapToCanonicalV5(editor.getJSON());
    if (!saved.ok) throw new Error("the work was not written");
    expect(validateDocumentV5(saved.doc)).toMatchObject({ ok: true });
    editor.destroy();
    open(canonicalToTiptapV5(saved.doc) as object);
    expect(field("checked")).toEqual([true, false]);
  });

  it("starts a new item unticked, and a chosen style or own sign takes the checkboxes away", () => {
    open(bullets());
    caretIn("prva");
    setListChecks(editor, true);
    toggleChecked(editor);
    editor.commands.setTextSelection(editor.state.doc.firstChild!.nodeSize - 1);
    listItemEnterV5(editor);
    expect(field("checked")).toEqual([true, false, false]);
    caretIn("druga");
    setListStyle(editor, "square");
    expect(field("checked")).toEqual([null, null, null]);
    setListChecks(editor, true);
    setListSign(editor, "✓");
    expect(field("checked")).toEqual([null, null, null]);
    setListChecks(editor, true);
    setListChecks(editor, false);
    expect(field("checked")).toEqual([null, null, null]);
    expect(field("marker")).toEqual(["✓", "✓", "✓"]);
  });
});
