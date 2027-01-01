// @vitest-environment jsdom
// ED-POB-102: writing between two blocks that hold no running text.
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { gapAt } from "./block-gap";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4 } from "./schema";

let editor: Editor;
afterEach(() => editor.destroy());

const TABLE = { type: "table", attrs: { rows: [["A"]], header: false, stripes: false, landscape: false } };
const BREAK = { type: "pageBreak" };
const line = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
function open(...content: object[]) {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(), content: { type: "doc", content },
  });
  // Every block is 10 px high with 10 px above it: the first from 10 to 20, the second from 30 to 40.
  const { doc } = editor.state;
  return (y: number) => gapAt(doc, y, (pos) => { const top = 10 + 20 * doc.resolve(pos).index(); return { top, bottom: top + 10 }; });
}
/** Whether the editor took the letter itself. */
const type = (data: string) => !editor.view.dom.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data, bubbles: true, cancelable: true }));
const blocks = () => editor.getJSON().content?.map((node) => (node.type === "paragraph" ? (node.content?.[0] as { text?: string } | undefined)?.text ?? "" : node.type));

describe("gapAt", () => {
  it("finds the place before, between and after blocks without running text", () => {
    const at = open(TABLE, BREAK);
    expect([5, 25, 45].map(at)).toEqual([0, 1, 2]);
    expect([10, 15, 20, 35].map(at)).toEqual([null, null, null, null]);
  });
  it("leaves a place beside a paragraph to the editor", () => {
    const at = open(line("ab"), TABLE, line("cd"));
    expect([5, 25, 45, 65].map(at)).toEqual([null, null, null, null]);
  });
});

describe("a letter on a selected block", () => {
  it("goes under it and the block stays; one Ctrl+Z at a time brings the start back", () => {
    open(line("ab"), TABLE, BREAK);
    editor.commands.setNodeSelection(4);
    let changes = 0;
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) changes += 1; });
    expect(type("x")).toBe(true);
    // One key confirms one change (source.ts): the letter must not come in a second one.
    expect(changes).toBe(1);
    expect(blocks()).toEqual(["ab", "table", "x", "pageBreak"]);
    while (editor.commands.undo());
    expect(blocks()).toEqual(["ab", "table", "pageBreak"]);
  });
  it("keeps from ProseMirror the move to the first text the browser makes before it sends a letter", () => {
    open(line("ab"), TABLE);
    editor.view.focus();
    let passed = 0;
    const listen = () => { passed += 1; };
    // ProseMirror scrolls to the move it is told of, and jsdom has no rectangles to scroll to.
    editor.view.setProps({ handleScrollToSelection: () => true });
    document.addEventListener("selectionchange", listen);
    const move = (pos: number) => {
      const at = editor.view.domAtPos(pos);
      document.getSelection()!.collapse(at.node, at.offset);
      passed = 0;
      document.dispatchEvent(new Event("selectionchange"));
      return passed;
    };
    editor.commands.setNodeSelection(4);
    expect(move(1)).toBe(0);
    // A key or a pointer makes the same move the student's own.
    for (const hand of ["keydown", "pointerdown"]) {
      editor.view.dom.dispatchEvent(new Event(hand));
      expect(move(1)).toBe(1);
      editor.commands.setTextSelection(2);
      editor.commands.setNodeSelection(4);
      expect(move(1)).toBe(0);
    }
    // Any other place, and the same place without a selected block, are the student's own moves.
    expect(move(2)).toBe(1);
    editor.commands.setTextSelection(2);
    expect(move(1)).toBe(1);
    document.removeEventListener("selectionchange", listen);
  });
  it("does nothing in a work that cannot be edited or in running text", () => {
    open(line("ab"), TABLE);
    expect(type("x")).toBe(false);
    editor.commands.setNodeSelection(4);
    editor.setEditable(false);
    expect(type("x")).toBe(false);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(blocks()).toEqual(["ab", "table"]);
  });
});
