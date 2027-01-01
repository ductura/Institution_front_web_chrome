// @vitest-environment jsdom
// What is typed after an insert stays beside it, whatever block follows. Shift+Enter is Enter up to v4, a new line in v5.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

let editor: Editor;
afterEach(() => editor?.destroy());

const text = (type: string, value: string, attrs = {}): JSONContent => ({ type, attrs, content: [{ type: "text", text: value }] });
const FORMULA: JSONContent = { type: "formula", attrs: { tex: "a+b" } };
const TABLE: JSONContent = { type: "table", attrs: { rows: [["A"]], header: false, stripes: false, landscape: false } };

/** The title, an empty line with the caret, then `next`. */
function open(next: JSONContent[], extensions = createEditorExtensionsV4()) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions,
    content: { type: "doc", content: [text("heading", "Ogledni naslov", { level: 1 }), { type: "paragraph" }, ...next] },
  });
  editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 1);
}
const blocks = () => editor.state.doc.content.content.map((node) => `${node.type.name}:${node.textContent}`);

describe("the caret after an inserted block", () => {
  it.each([
    ["a formula", [FORMULA], ["formula:"]],
    ["a table", [TABLE], ["table:"]],
    ["code", [text("codeBlock", "x = 1")], ["codeBlock:x = 1"]],
    ["nothing", [], []],
  ] as [string, JSONContent[], string[]][])("stays under a page break and a table before %s", (_name, next, after) => {
    for (const [type, insert] of [["pageBreak", () => editor.commands.insertPageBreak()], ["table", () => editor.commands.insertTable({ rows: [["1"]] })]] as const) {
      editor?.destroy();
      open(next);
      expect(insert()).toBe(true);
      editor.commands.insertContent("dalje");
      expect(blocks()).toEqual(["heading:Ogledni naslov", `${type}:`, "paragraph:dalje", ...after]);
    }
  });
  it("goes to the start of the paragraph that follows, with no empty one between", () => {
    open([text("paragraph", "sljedeći")]);
    editor.commands.insertPageBreak();
    editor.commands.insertContent("dalje ");
    expect(blocks()).toEqual(["heading:Ogledni naslov", "pageBreak:", "paragraph:dalje sljedeći"]);
  });
});

describe("Shift+Enter", () => {
  const press = (shiftKey: boolean) => {
    const event = new KeyboardEvent("keydown", { key: "Enter", shiftKey, bubbles: true, cancelable: true });
    editor.view.dom.dispatchEvent(event);
    return event.defaultPrevented;
  };
  it("does in v4 what Enter does in every kind of text", () => {
    for (const type of ["paragraph", "heading", "bulletItem", "orderedItem", "quote", "codeBlock"]) {
      const after = [false, true].map((shift) => {
        editor?.destroy();
        open([text(type, "jedandva", type === "heading" ? { level: 2 } : {})], createEditorExtensionsV4());
        editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 2 + 1 + 5);
        expect(press(shift)).toBe(true);
        editor.commands.insertContent("+");
        return blocks();
      });
      expect(after[1]).toEqual(after[0]);
      expect(after[1]!.join("|")).not.toContain("jedandva");
    }
  });
  it("puts in v5 a new line inside every kind of text", () => {
    for (const type of ["paragraph", "heading", "bulletItem", "orderedItem", "quote", "codeBlock"]) {
      editor?.destroy();
      open([text(type, "jedandva", type === "heading" ? { level: 2 } : {})], createEditorExtensionsV5());
      editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 2 + 1 + 5);
      const before = editor.state.doc.childCount;
      expect(press(true)).toBe(true);
      editor.commands.insertContent("+");
      const block = editor.state.doc.child(2);
      expect(editor.state.doc.childCount).toBe(before);
      expect(block.type.name).toBe(type);
      expect(block.textBetween(0, block.content.size, undefined, "\n")).toBe("jedan\n+dva");
    }
  });
});
