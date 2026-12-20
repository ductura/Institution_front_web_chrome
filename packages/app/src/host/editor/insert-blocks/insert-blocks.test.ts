// @vitest-environment jsdom
// ED-CIJELI: Tablica, Prijelom stranice, Inačica odlomka and Marker over a v4 sheet; on a v3 sheet every item is grey with
// its reason. Invented text.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { nearbyBreak, removeManualBreak, blocksAvailability, insertPageBreakAfter, insertTable, insertVariant, markerAvailable, paintMarker, selectedTable } from "./insert-blocks-model";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

const doc = { type: "doc", content: [
  { type: "paragraph", content: [{ type: "text", text: "Ogledni prvi odlomak." }] },
  { type: "paragraph", content: [{ type: "text", text: "Ogledni drugi odlomak." }] },
] } as JSONContent;

function v4() {
  editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content: doc });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editor.commands.setTextSelection(3);
  return editor;
}
const names = (e: Editor) => e.state.doc.children.map((n) => n.type.name);

describe("insert blocks (ED-CIJELI)", () => {
  it("is grey with a reason on a v3 sheet and in a read-only v4 sheet", () => {
    editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: doc });
    expect(blocksAvailability(editor, 3)).toMatchObject({ enabled: false });
    expect(markerAvailable(editor, 3)).toBe(false);
    const e = v4();
    expect(blocksAvailability(e, 4)).toEqual({ enabled: true });
    e.setEditable(false);
    expect(blocksAvailability(e, 4)).toMatchObject({ enabled: false, reason: "Rad se ne može uređivati." });
  });

  it("inserts the 2 by 2 table with its source after the caret's block and edits it when selected", () => {
    const e = v4();
    expect(insertTable(e)).toBe(true);
    expect(names(e)).toEqual(["paragraph", "table", "paragraph"]);
    const own = e.state.doc.child(1).attrs;
    expect(own.rows).toEqual([["", ""], ["", ""]]);
    expect(own.source).toBe("izrada autora");
    e.commands.setNodeSelection(e.state.doc.child(0).nodeSize);
    expect(selectedTable(e)).not.toBeNull();
    expect(e.chain().updateBlockAtom({ rows: [["a", "b"], ["c", "d"]], title: "Ogledna tablica" }).run()).toBe(true);
    expect(e.state.doc.child(1).attrs.title).toBe("Ogledna tablica");
  });

  it("puts a page break after the caret's block and keeps the next paragraph after it", () => {
    const e = v4();
    expect(insertPageBreakAfter(e)).toBe(true);
    expect(names(e)).toEqual(["paragraph", "pageBreak", "paragraph"]);
  });

  it("recognises the same manual break from either paragraph and preserves both when removed", () => {
    const e = v4();
    expect(nearbyBreak(e)).toBeNull();
    const text = e.state.doc.textContent;
    insertPageBreakAfter(e);
    const at = e.state.doc.child(0).nodeSize;
    e.commands.setTextSelection(3);
    expect(nearbyBreak(e)?.at).toBe(at);
    e.commands.setTextSelection(at + 2);
    expect(nearbyBreak(e)?.at).toBe(at);
    e.commands.setTextSelection(at + 3);
    expect(nearbyBreak(e)).toBeNull();
    e.commands.setNodeSelection(at);
    expect(removeManualBreak(e, nearbyBreak(e)!)).toBe(true);
    expect(names(e)).toEqual(["paragraph", "paragraph"]);
    expect(e.state.doc.textContent).toBe(text);
  });

  it("does not apply an old confirmation after changes, in read-only mode or to a paragraph", () => {
    const e = v4();
    insertPageBreakAfter(e);
    e.commands.setTextSelection(3);
    const target = nearbyBreak(e)!;
    expect(removeManualBreak(e, { doc: e.state.doc, at: 0 })).toBe(false);
    e.setEditable(false);
    expect(removeManualBreak(e, target)).toBe(false);
    expect(insertPageBreakAfter(e)).toBe(false);
    e.setEditable(true);
    e.commands.insertContent("x");
    expect(insertPageBreakAfter(e, target)).toBe(false);
    expect(removeManualBreak(e, target)).toBe(false);
    expect(names(e)).toEqual(["paragraph", "pageBreak", "paragraph"]);
  });

  it.each(["selected", "next paragraph", "previous paragraph"])("inserts directly beside the confirmed break from %s and undoes only the new break", (from) => {
    const e = v4();
    insertPageBreakAfter(e);
    const at = e.state.doc.child(0).nodeSize;
    if (from === "selected") e.commands.setNodeSelection(at);
    else e.commands.setTextSelection(from === "next paragraph" ? at + 2 : 3);
    const original = e.getJSON();
    expect(insertPageBreakAfter(e, nearbyBreak(e)!)).toBe(true);
    expect(names(e)).toEqual(["paragraph", "pageBreak", "pageBreak", "paragraph"]);
    expect(e.state.doc.child(1).attrs.nodeId).toBe(original.content![1]!.attrs!.nodeId);
    expect(e.commands.undo()).toBe(true);
    expect(e.getJSON()).toEqual(original);
  });

  it("makes a second version of a paragraph that shares its group, with its own id", () => {
    const e = v4();
    expect(insertVariant(e)).toBe(true);
    const [a, b] = [e.state.doc.child(0), e.state.doc.child(1)];
    expect(a.attrs.variantGroup).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.attrs.variantGroup).toBe(a.attrs.variantGroup);
    expect(b.textContent).toBe(a.textContent);
    expect(b.attrs.nodeId).not.toBe(a.attrs.nodeId);
    e.commands.setTextSelection(0);
    e.commands.clearContent();
    expect(insertVariant(e)).toBe(false);
  });

  it("paints the selection with a colour and clears it, and refuses an empty selection", () => {
    const e = v4();
    expect(paintMarker(e, "#fff3a3")).toBe(false);
    e.commands.setTextSelection({ from: 1, to: 8 });
    expect(markerAvailable(e, 4)).toBe(true);
    expect(paintMarker(e, "#fff3a3")).toBe(true);
    expect(JSON.stringify(e.getJSON())).toContain("highlight");
    expect(paintMarker(e, null)).toBe(true);
    expect(JSON.stringify(e.getJSON())).not.toContain("highlight");
  });
});
