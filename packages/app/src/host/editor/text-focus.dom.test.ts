// @vitest-environment jsdom
// ED-KRUG-02: which table or picture the toolbar's button may act on, by where the cursor was last. Invented values.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../editor-core/src/editor/schema";
import { trackUsedCell } from "./table/table-edit";
import { blockInUse, objectInUse, trackTextFocus } from "./text-focus";

const table = (name: string) => ({ type: "table", attrs: { rows: [[name, "Prinos"], ["Uz potok", "340"]], header: true, stripes: false, landscape: false } });
let editor: Editor;
let stop: (() => void)[] = [];
afterEach(() => { stop.forEach((end) => end()); stop = []; editor.destroy(); document.body.replaceChildren(); });

function open() {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "uvod" }] }, table("Prva"), table("Druga")] },
  });
  stop = [trackUsedCell(editor), trackTextFocus(editor)];
}
/** The table's place in the work: 0 is the first one. */
const at = (which: number) => { const found: number[] = []; editor.state.doc.forEach((node, pos) => { if (node.type.name === "table") found.push(pos); }); return found[which]!; };
const cell = (which: number) => editor.view.dom.querySelectorAll('[data-atom="table"]')[which]!.querySelector<HTMLElement>('[data-row="1"][data-col="0"]')!;
/** A field in a new element of the page: a reply to the mentor, or one in a window or a menu. */
const field = (around: string) => {
  const box = document.body.appendChild(document.createElement("div"));
  box.innerHTML = around.replace("*", "<textarea></textarea>");
  return box.querySelector("textarea")!;
};

describe("objectInUse", () => {
  it("with two tables, a picked one is in use only from its own cell", () => {
    open();
    editor.commands.setNodeSelection(at(0));
    cell(1).focus();
    editor.commands.setNodeSelection(at(0));
    expect(objectInUse(editor)).toBe(false);
    editor.commands.setNodeSelection(at(1));
    cell(1).focus();
    expect(objectInUse(editor)).toBe(true);
    cell(0).focus();
    expect(objectInUse(editor)).toBe(false);
  });

  it("with the cursor left in the text, the table of the cell is in use", () => {
    open();
    editor.commands.setTextSelection(2);
    cell(1).focus();
    expect(objectInUse(editor)).toBe(true);
  });

  it("nothing is in use from a field beside the sheet, until the cursor comes back to a cell", () => {
    open();
    cell(0).focus();
    field("*").focus();
    expect([objectInUse(editor), blockInUse(editor)]).toEqual([false, false]);
    cell(0).focus();
    expect([objectInUse(editor), blockInUse(editor)]).toEqual([true, true]);
  });

  it.each(['<div role="dialog">*</div>', '<div role="menu">*</div>'])("a field in %s leaves the table of the cell in use", (around) => {
    open();
    cell(0).focus();
    field(around).focus();
    expect(objectInUse(editor)).toBe(true);
  });
});
