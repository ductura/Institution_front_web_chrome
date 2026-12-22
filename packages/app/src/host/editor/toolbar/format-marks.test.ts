// @vitest-environment jsdom
// ED-OGL-17 (a): Precrtano, Indeks, Eksponent and Ukloni oblikovanje over the real v4 and v5 editors.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { cleanOffered, clearFormatting, formatMarkOffered, formatSnapshot, toggleFormatMark } from "./format-marks";

const doc = (...content: object[]) => ({ type: "doc", content });
const para = (...content: object[]) => ({ type: "paragraph", content });
const text = (value: string, marks: object[] = []) => ({ type: "text", text: value, marks });

const editors: Editor[] = [];
afterEach(() => { for (const e of editors.splice(0)) e.destroy(); });

function editorOf(version: 4 | 5, content: object) {
  const extensions = version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4();
  const editor = new Editor({ extensions, enableCoreExtensions: V4_CORE_EXTENSIONS, content });
  editors.push(editor);
  return editor;
}

const marksAt = (editor: Editor, pos: number) => editor.state.doc.resolve(pos).marks().map((m) => m.type.name).sort();

describe("format marks on the toolbar", () => {
  it("offers sub and sup on confirmed v4 and v5 works, strike only on v5", () => {
    const v4 = editorOf(4, doc(para(text("Voda"))));
    const v5 = editorOf(5, doc(para(text("Voda"))));
    expect(formatMarkOffered(v4, "sub", 4)).toBe(true);
    expect(formatMarkOffered(v4, "sup", 4)).toBe(true);
    expect(formatMarkOffered(v4, "strike", 4)).toBe(false);
    expect(formatMarkOffered(v5, "strike", 5)).toBe(true);
    // The local schema is not enough: the work's confirmed version decides.
    expect(formatMarkOffered(v5, "strike", 4)).toBe(false);
    expect(formatMarkOffered(v4, "sub", 3)).toBe(false);
    expect(formatMarkOffered(v4, "sub", undefined)).toBe(false);
    expect(formatMarkOffered(null, "sub", 4)).toBe(false);
    expect(cleanOffered(v4)).toBe(true);
  });

  it("toggles strike on the selection and reports it pressed", () => {
    const editor = editorOf(5, doc(para(text("Voda"))));
    editor.commands.setTextSelection({ from: 1, to: 5 });
    toggleFormatMark(editor, "strike", 5);
    expect(marksAt(editor, 3)).toEqual(["strike"]);
    expect(formatSnapshot(editor, 5).strike).toBe(true);
    toggleFormatMark(editor, "strike", 5);
    expect(marksAt(editor, 3)).toEqual([]);
    expect(formatSnapshot(editor, 5).strike).toBe(false);
  });

  it("never keeps sub with sup (contract v4 §3)", () => {
    const editor = editorOf(4, doc(para(text("H2O"))));
    editor.commands.setTextSelection({ from: 2, to: 3 });
    toggleFormatMark(editor, "sub", 4);
    expect(marksAt(editor, 3)).toEqual(["sub"]);
    toggleFormatMark(editor, "sup", 4);
    expect(marksAt(editor, 3)).toEqual(["sup"]);
    const snap = formatSnapshot(editor, 4);
    expect([snap.sub, snap.sup]).toEqual([false, true]);
    toggleFormatMark(editor, "sup", 4);
    expect(marksAt(editor, 3)).toEqual([]);
  });

  it("does nothing on a read-only work or a work without the mark", () => {
    const editor = editorOf(4, doc(para(text("Voda"))));
    editor.commands.setTextSelection({ from: 1, to: 5 });
    toggleFormatMark(editor, "strike", 4);
    toggleFormatMark(editor, "sub", 3);
    editor.setEditable(false);
    toggleFormatMark(editor, "sub", 4);
    expect(marksAt(editor, 3)).toEqual([]);
    expect(formatSnapshot(editor, 4).formatOff).toEqual({ strike: true, sub: true, sup: true, clean: true });
  });

  it("is off in a block that does not take the mark (the code block takes only paste and imported)", () => {
    const editor = editorOf(5, doc({ type: "codeBlock", content: [text("x = 1")] }));
    editor.commands.setTextSelection({ from: 1, to: 4 });
    const off = formatSnapshot(editor, 5).formatOff;
    expect([off.strike, off.sub, off.sup]).toEqual([true, true, true]);
  });

  it("takes the character formatting off and keeps the link (Ukloni oblikovanje)", () => {
    const link = { type: "link", attrs: { href: "https://example.org" } };
    const editor = editorOf(5, doc(para(text("Voda", [{ type: "bold" }, { type: "italic" }, { type: "strike" }, { type: "sub" }, link]))));
    editor.commands.setTextSelection({ from: 1, to: 5 });
    expect(formatSnapshot(editor, 5).formatOff.clean).toBe(false);
    clearFormatting(editor);
    expect(marksAt(editor, 3)).toEqual(["link"]);
    // Nothing left to take off: the tool is off until there is.
    expect(formatSnapshot(editor, 5).formatOff.clean).toBe(true);
  });

  it("is off for Ukloni oblikovanje without a selection", () => {
    const editor = editorOf(4, doc(para(text("Voda", [{ type: "bold" }]))));
    editor.commands.setTextSelection(3);
    expect(formatSnapshot(editor, 4).formatOff.clean).toBe(true);
    clearFormatting(editor);
    expect(marksAt(editor, 3)).toEqual(["bold"]);
  });
});
