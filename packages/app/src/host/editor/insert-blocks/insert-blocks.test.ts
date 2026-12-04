// @vitest-environment jsdom
// ED-CIJELI: Tablica, Prijelom stranice, Inačica odlomka and Marker over a v4 sheet; on a v3 sheet every item is grey with
// its reason. Invented text.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { blocksAvailability, insertPageBreakAfter, insertTable, insertVariant, markerAvailable, paintMarker, selectedTable } from "./insert-blocks-model";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

const doc = { type: "doc", content: [
  { type: "paragraph", content: [{ type: "text", text: "Izmišljen prvi odlomak." }] },
  { type: "paragraph", content: [{ type: "text", text: "Izmišljen drugi odlomak." }] },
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
    expect(e.chain().updateBlockAtom({ rows: [["a", "b"], ["c", "d"]], title: "Izmišljena tablica" }).run()).toBe(true);
    expect(e.state.doc.child(1).attrs.title).toBe("Izmišljena tablica");
  });

  it("puts a page break after the caret's block and keeps the next paragraph after it", () => {
    const e = v4();
    expect(insertPageBreakAfter(e)).toBe(true);
    expect(names(e)).toEqual(["paragraph", "pageBreak", "paragraph"]);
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
