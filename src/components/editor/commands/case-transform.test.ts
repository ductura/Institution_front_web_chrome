// @vitest-environment jsdom
// ED-OGL-3: "Promijeni odabir". Invented text.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { changeCase, changeSelectionCase } from "./case-transform";

const created: Editor[] = [];
// Destroy every editor so ProseMirror's DOM observer timers do not outlive the jsdom environment.
afterEach(() => { for (const e of created.splice(0)) e.destroy(); });

function editorWith(content: unknown[], editable = true) {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable, content: {
    type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3" }, content }] } as never });
  created.push(editor);
  return editor;
}
const select = (editor: Editor, from: number, to: number) =>
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to)));

describe("changeCase", () => {
  it("follows Croatian letters", () => {
    expect(changeCase("čšđž ǆ", "upper")).toBe("ČŠĐŽ Ǆ");
    expect(changeCase("ČŠĐŽ LJ NJ", "lower")).toBe("čšđž lj nj");
    expect(changeCase("đurđica", "first")).toBe("Đurđica");
  });
});

describe("changeSelectionCase", () => {
  it("does nothing without a selection or in a read-only work", () => {
    const editor = editorWith([{ type: "text", text: "riječ" }]);
    expect(changeSelectionCase(editor, "upper")).toBe(false);
    const locked = editorWith([{ type: "text", text: "riječ" }], false);
    select(locked, 1, 5);
    expect(changeSelectionCase(locked, "upper")).toBe(false);
  });

  it("changes only the selected letters and keeps the marks", () => {
    const editor = editorWith([{ type: "text", text: "uvod " }, { type: "text", text: "riječ", marks: [{ type: "bold" }] }, { type: "text", text: " kraj" }]);
    select(editor, 3, 11);
    expect(changeSelectionCase(editor, "upper")).toBe(true);
    expect(editor.state.doc.textContent).toBe("uvOD RIJEČ kraj");
    const bold: string[] = [];
    editor.state.doc.descendants((n) => { if (n.isText && n.marks.some((m) => m.type.name === "bold")) bold.push(n.text!); });
    expect(bold).toEqual(["RIJEČ"]);
  });

  it("lifts only the first letter of the selection for Početno veliko slovo", () => {
    const editor = editorWith([{ type: "text", text: "prva druga" }]);
    select(editor, 1, 11);
    expect(changeSelectionCase(editor, "first")).toBe(true);
    expect(editor.state.doc.textContent).toBe("Prva druga");
  });

  it("returns false when nothing would change", () => {
    const editor = editorWith([{ type: "text", text: "ABC" }]);
    select(editor, 1, 4);
    expect(changeSelectionCase(editor, "upper")).toBe(false);
  });
});
