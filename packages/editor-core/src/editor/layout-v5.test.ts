// @vitest-environment jsdom
// Paragraph formatting `layout`, document v5 (contract §2.18). Synthetic text only.
import { Editor } from "@tiptap/core";
import { DOMParser, DOMSerializer } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import type { ParagraphLayoutValue } from "../document/document/layout-v5";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";
import { textBlockEnter } from "./text-block";

const id = (n: number) => `11111111-1111-4111-8111-00000000000${n}`;
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const full: ParagraphLayoutValue = {
  lineSpacing: 150, spaceBefore: 0, spaceAfter: 120, firstLineIndent: -567,
  border: { sides: ["top", "left"], style: "dashed", width: 8, color: "teal" }, shading: "grey",
  keepTogether: true, keepWithNext: false, pageBreakBefore: true, widowControl: false,
};
const blocks = (layout: unknown) => [
  { type: "paragraph", id: id(1), children: [text("Odlomak")], layout },
  { type: "heading", id: id(2), level: 2, children: [text("Naslov")], layout },
  { type: "bulletItem", id: id(3), children: [text("Stavka")], layout },
  { type: "orderedItem", id: id(4), children: [text("Broj")], layout },
  { type: "quote", id: id(5), children: [text("Navod")], layout },
  { type: "box", id: id(6), kind: "definition", children: [{ type: "paragraph", id: id(7), children: [text("Okvir")], layout }] },
];
const doc = (nodes: unknown[], schemaVersion = 5) => ({ schemaVersion, sources: [], nodes });
const errorsOf = (value: unknown, validate: typeof validateDocumentV5 | typeof validateDocumentV4 = validateDocumentV5) => {
  const result = validate(value);
  return result.ok ? [] : result.errors.map((error) => [error.path, error.code]);
};
const open = (value: unknown) => {
  const checked = validateDocumentV5(value);
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  return new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: canonicalToTiptapV5(checked.doc) as object });
};
const saved = (editor: Editor) => {
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.doc;
};

describe("paragraph layout", () => {
  it("is valid on the five text blocks and in a box, and survives editing and saving", () => {
    const value = doc(blocks(full));
    expect(validateDocumentV5(value)).toEqual({ ok: true, doc: value });
    const editor = open(value);
    try {
      editor.view.dispatch(editor.state.tr.insertText("Uvod: ", 1));
      expect(saved(editor).nodes.map((node) => (node as { layout?: unknown }).layout)).toEqual([full, full, full, full, full, undefined]);
      expect(saved(editor).nodes[5]).toMatchObject({ children: [{ layout: full }] });
    } finally { editor.destroy(); }
  });

  it.each([
    ["an empty object", {}, "", "LAYOUT_INVALID"],
    ["null", null, "", "LAYOUT_INVALID"],
    ["an unknown key", { tabs: 1 }, ".tabs", "UNKNOWN_FIELD"],
    ["a number out of range", { lineSpacing: 49 }, ".lineSpacing", "LAYOUT_VALUE_INVALID"],
    ["a fraction", { spaceAfter: 1.5 }, ".spaceAfter", "LAYOUT_VALUE_INVALID"],
    ["an unknown colour", { shading: "black" }, ".shading", "LAYOUT_VALUE_INVALID"],
    ["a flag that is no boolean", { keepWithNext: 1 }, ".keepWithNext", "LAYOUT_VALUE_INVALID"],
    ["border sides out of order", { border: { sides: ["left", "top"], style: "single", width: 2 } }, ".border.sides", "LAYOUT_BORDER_INVALID"],
    ["a border that is too wide", { border: { sides: ["top"], style: "single", width: 49 } }, ".border.width", "LAYOUT_BORDER_INVALID"],
  ])("refuses %s", (_name, layout, at, code) => {
    expect(errorsOf(doc([blocks(layout)[0]]))).toEqual([[`$.nodes[0].layout${at}`, code]]);
  });

  it("is unknown on other blocks and in v4", () => {
    expect(errorsOf(doc([{ type: "codeBlock", id: id(1), children: [], layout: full }]))).toContainEqual(["$.nodes[0].layout", "UNKNOWN_FIELD"]);
    expect(errorsOf(doc([blocks(full)[0]], 4), validateDocumentV4)).toEqual([["$.nodes[0].layout", "UNKNOWN_FIELD"]]);
  });

  it("goes on with a new item made by Enter", () => {
    const editor = open(doc([blocks(full)[4]]));
    try {
      editor.commands.setTextSelection(1 + "Navod".length);
      expect(textBlockEnter(editor, "quote")).toBe(true);
      expect(saved(editor).nodes[1]).toMatchObject({ type: "quote", layout: full });
    } finally { editor.destroy(); }
  });

  it("is kept through cut and paste, and a pasted value the validator refuses is dropped", () => {
    const editor = open(doc(blocks(full).slice(0, 5)));
    try {
      const { schema } = editor.state;
      const copy = () => DOMSerializer.fromSchema(schema).serializeFragment(editor.state.doc.content);
      const layouts = (html: Node) => DOMParser.fromSchema(schema).parse(html).content.content.map((node) => node.attrs.layout);
      const box = document.createElement("div");
      box.append(copy());
      expect(layouts(box)).toEqual([full, full, full, full, full]);
      box.innerHTML = `<p data-layout='{"lineSpacing":5}'>a</p><p data-layout="{">b</p>`;
      expect(layouts(box)).toEqual([null, null]);
    } finally { editor.destroy(); }
  });

  it("draws the formatting on the block in the editor", () => {
    const editor = open(doc([{ type: "paragraph", id: id(1), children: [text("Odlomak")], layout: full }]));
    const element = DOMSerializer.fromSchema(editor.schema).serializeNode(editor.state.doc.firstChild!) as HTMLElement;
    // A colour is all the test DOM keeps of the style; the lengths are checked in layout-css.test.ts.
    expect(element.style.backgroundColor).toBe("rgb(235, 235, 235)");
    editor.destroy();
  });
});
