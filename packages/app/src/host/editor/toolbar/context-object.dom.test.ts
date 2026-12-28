// @vitest-environment jsdom
// NAR-1: the toolbar's context button on a table and a picture. A picked block is reported with its kind, text is
// not, and the two actions of the button act on that block.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import * as captionEdit from "../caption/caption-edit";
import { contextObject, runObjectAction } from "./context-object";

const table = { type: "table", attrs: { rows: [["Županija", "Broj"], ["Šibensko-kninska", "2"]], header: true, stripes: false, landscape: false } };
const image = { type: "image", attrs: { widthPercent: 60, align: "center", landscape: false, title: "Ogledni prikaz" } };
const content: JSONContent = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "uvod" }] }, table, image] };

let editor: Editor;
afterEach(() => { editor.destroy(); document.body.replaceChildren(); vi.restoreAllMocks(); });

function open() {
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content });
}
const posOf = (name: string) => {
  let pos = -1;
  editor.state.doc.forEach((node, offset) => { if (node.type.name === name) pos = offset; });
  return pos;
};
const pick = (name: string) => editor.commands.setNodeSelection(posOf(name));
const names = () => (editor.getJSON().content ?? []).map((node) => node.type);

describe("context object of the toolbar", () => {
  it("reports a picked table or picture and nothing in running text", () => {
    open();
    editor.commands.setTextSelection(2);
    expect(contextObject(editor)).toBeNull();
    pick("table");
    expect(contextObject(editor)?.kind).toBe("table");
    pick("image");
    expect(contextObject(editor)?.kind).toBe("image");
    editor.setEditable(false);
    expect(contextObject(editor)).toBeNull();
  });

  it("removes the picked block", () => {
    open();
    pick("image");
    runObjectAction(editor, "object.remove", () => false);
    expect(names()).not.toContain("image");
    expect(names()).toContain("table");
  });

  it("edits the cells of a table, and otherwise opens the caption window of the block", () => {
    open();
    const ask = vi.spyOn(captionEdit, "askForCaption").mockImplementation(() => true as never);
    pick("table");
    const cells = vi.fn(() => true);
    runObjectAction(editor, "object.edit", cells);
    expect(cells).toHaveBeenCalledOnce();
    expect(ask).not.toHaveBeenCalled();
    pick("image");
    runObjectAction(editor, "object.edit", cells);
    expect(cells).toHaveBeenCalledOnce();
    expect(ask).toHaveBeenCalledWith(editor.view.dom, { pos: posOf("image") });
  });
});
