// @vitest-environment jsdom
// ORIG-VRSTA-WEB: imported text takes the kind "imported_file". The source comes from the evidence pipeline
// (a click, no key), never passed by hand. Invented text.
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensions, NO_OBSERVATION, sourceOfChange } from "@/editor";

import { insertImported } from "./insert-imported";

function sheet() {
  const editor = new Editor({
    element: document.createElement("div"), extensions: createEditorExtensions(""),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }, content: [{ type: "text", text: "Ogledni tekst rada." }] }] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const seen: Transaction[] = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
  return { editor, seen };
}
const kindOf = (seen: readonly Transaction[]) => originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION));

describe("insertImported", () => {
  it("puts the imported text at the end with the kind imported_file", () => {
    const { editor, seen } = sheet();
    expect(insertImported(editor, [{ type: "paragraph", content: [{ type: "text", text: "Uvezeni ogledni odlomak." }] }])).toBe(true);
    expect(editor.state.doc.textContent).toContain("Uvezeni ogledni odlomak.");
    expect(seen).toHaveLength(1);
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("unattributed");
    expect(kindOf(seen)).toBe("imported_file");
    editor.destroy();
  });

  it("appends after the last block without replacing a selected text range", () => {
    const { editor, seen } = sheet();
    try {
      editor.commands.setTextSelection({ from: 1, to: 8 });
      const before = editor.state.doc;
      expect(insertImported(editor, [{ type: "paragraph", content: [{ type: "text", text: "Dodatak." }] }])).toBe(true);
      expect(editor.state.doc.childCount).toBe(2);
      expect(editor.state.doc.firstChild!.eq(before.firstChild!)).toBe(true);
      expect(editor.state.doc.lastChild!.textContent).toBe("Dodatak.");
      expect(kindOf(seen)).toBe("imported_file");
      expect(editor.commands.undo()).toBe(true);
      expect(editor.state.doc.eq(before)).toBe(true);
    } finally { editor.destroy(); }
  });

  it("does not mistake focusing the end for inserting empty content", () => {
    const { editor, seen } = sheet();
    const before = editor.state.doc;
    try {
      expect(insertImported(editor, [])).toBe(false);
      expect(editor.state.doc.eq(before)).toBe(true);
      expect(seen).toEqual([]);
    } finally { editor.destroy(); }
  });

  it("leaves a locked sheet untouched", () => {
    const { editor, seen } = sheet();
    editor.setEditable(false, false);
    const before = editor.state.doc;
    try {
      expect(insertImported(editor, [{ type: "paragraph", content: [{ type: "text", text: "Ogledni unos." }] }])).toBe(false);
      expect(editor.state.doc).toBe(before);
      expect(seen).toEqual([]);
    } finally { editor.destroy(); }
  });

  it("control: a plain insert with no key is unknown_input", () => {
    const { editor, seen } = sheet();
    editor.view.dispatch(editor.state.tr.insertText("Uvezeni ogledni odlomak.", 1));
    expect(kindOf(seen)).toBe("unknown_input");
    editor.destroy();
  });
});
