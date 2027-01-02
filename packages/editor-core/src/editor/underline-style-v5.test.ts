// @vitest-environment jsdom
// The `underlineStyle` mark of document v5 (ED-POB-113): taken, kept and replayed like the server's.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { replaceWithStoredDocumentV4 } from "./identity";
import { tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

const wavy = { type: "underlineStyle", style: "wavy", color: "red" };
const plainDouble = { type: "underlineStyle", style: "double" };
const doc = (marks: unknown[], schemaVersion = 5) => ({
  schemaVersion, sources: [],
  nodes: [{ type: "paragraph", id: "00000000-0000-4000-8000-000000000001", children: [{ type: "text", text: "Crta", marks }] }],
});
const editorWith = (marks: unknown[]) => {
  const result = validateDocumentV5(doc(marks));
  if (!result.ok) throw new Error("fixture");
  const editor = new Editor({ extensions: createEditorExtensionsV5(""), content: "" });
  if (!replaceWithStoredDocumentV4(editor.view, result.doc).ok) throw new Error("not loaded");
  return editor;
};
const marksOf = (editor: Editor) => {
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error("not canonical");
  const [block] = result.doc.nodes as unknown as { children: { marks: unknown[] }[] }[];
  return block!.children[0]!.marks;
};

describe("the underlineStyle mark", () => {
  it("takes a style and a named color in v5 only, never beside underline or `single` without a color", () => {
    for (const marks of [[wavy], [plainDouble], [{ ...wavy, style: "single" }], ["bold", wavy, "strike"]]) {
      expect([marks, validateDocumentV5(doc(marks)).ok]).toEqual([marks, true]);
    }
    expect(validateDocumentV4(doc([wavy], 4)).ok).toBe(false);
    for (const marks of [
      [{ type: "underlineStyle", style: "single" }], [{ type: "underlineStyle", style: "thick" }], [{ type: "underlineStyle" }],
      [{ ...wavy, color: "#b31e14" }], ["underline", wavy], ["strike", wavy],
    ]) expect([marks, validateDocumentV5(doc(marks)).ok]).toEqual([marks, false]);
  });

  it("is read in a v5 step as `{type, attrs}`, with `null` for no color", () => {
    const read = (mark: object) => parseEditSteps(EDIT_STEP_FORMAT_V5, [{ stepType: "addMark", from: 1, to: 5, mark }]).ok;
    expect(read({ type: "underlineStyle", attrs: { style: "double", color: null } })).toBe(true);
    expect(read({ type: "underlineStyle", attrs: { style: "single", color: "blue" } })).toBe(true);
    expect(read({ type: "underlineStyle", attrs: { style: "single", color: null } })).toBe(false);
    expect(read({ type: "underlineStyle", attrs: { style: "thick" } })).toBe(false);
  });

  it("survives the editor and takes the plain underline off, as the plain one takes it off", () => {
    for (const marks of [[wavy], [plainDouble]]) {
      const editor = editorWith(marks);
      expect(marksOf(editor)).toEqual(marks);
      editor.commands.selectAll();
      editor.commands.setMark("underline");
      expect(marksOf(editor)).toEqual(["underline"]);
      editor.commands.setMark("underlineStyle", { style: "dashed", color: null });
      expect(marksOf(editor)).toEqual([{ type: "underlineStyle", style: "dashed" }]);
      editor.destroy();
    }
  });

  it("reads back only its own HTML", () => {
    const editor = editorWith([wavy]);
    const html = editor.getHTML();
    expect(html).toContain('data-underline-style="wavy"');
    editor.commands.setContent(html);
    expect(editor.getHTML()).toContain('data-underline-color="red"');
    editor.commands.setContent('<p><span data-underline-style="thick">a</span></p>');
    expect(editor.getHTML()).not.toContain("underline");
    editor.destroy();
  });
});
