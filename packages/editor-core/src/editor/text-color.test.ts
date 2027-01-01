// @vitest-environment jsdom
// The `textColor` mark of document v5 (ED-POB-114): taken, kept and replayed; no command sets it yet.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { textColorCss } from "../document/document/schema";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { replaceWithStoredDocumentV4 } from "./identity";
import { canonicalToTiptapV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

const blue = { type: "textColor", color: "blue" };
const doc = (marks: unknown[], schemaVersion = 5) => ({
  schemaVersion, sources: [],
  nodes: [{ type: "paragraph", id: "00000000-0000-4000-8000-000000000001", children: [{ type: "text", text: "Plavo", marks }] }],
});
const stored = () => {
  const result = validateDocumentV5(doc(["bold", blue, { type: "highlight", color: "#ffff00" }]));
  if (!result.ok) throw new Error("fixture");
  return result.doc;
};

describe("the textColor mark", () => {
  it("takes a named color in a v5 document only, in the canonical order", () => {
    expect(validateDocumentV5(doc([blue])).ok).toBe(true);
    expect(validateDocumentV4(doc([blue], 4)).ok).toBe(false);
    for (const marks of [
      [{ type: "textColor", color: "#1849dc" }], [{ type: "textColor", color: "black" }], [{ type: "textColor" }],
      [{ type: "textColor", color: "blue", shade: 1 }], [{ type: "highlight", color: "#ffff00" }, blue],
      [{ type: "highlight", color: "blue" }],
    ]) expect([marks, validateDocumentV5(doc(marks)).ok]).toEqual([marks, false]);
  });

  it("is read in a v5 step as `{type, attrs}`, like the server", () => {
    const step = (mark: object) => [{ stepType: "addMark", from: 1, to: 6, mark }];
    const read = (mark: object, format: string = EDIT_STEP_FORMAT_V5) => parseEditSteps(format, step(mark)).ok;
    expect(read({ type: "textColor", attrs: { color: "blue" } })).toBe(true);
    expect(read({ type: "textColor", attrs: { color: "#b31e14" } })).toBe(false);
    expect(read({ type: "textColor" })).toBe(false);
    expect(read({ type: "textColor", attrs: { color: "blue" } }, EDIT_STEP_FORMAT_V4)).toBe(false);
  });

  it("is loaded into the editor, written back unchanged and replayed", () => {
    const editor = new Editor({ extensions: createEditorExtensionsV5(""), content: "" });
    expect(replaceWithStoredDocumentV4(editor.view, stored()).ok).toBe(true);
    const span = editor.view.dom.querySelector("span[data-text-color]")!;
    expect(span.getAttribute("data-text-color")).toBe("blue");
    const written = tiptapToCanonicalV5(editor.getJSON());
    expect(written.ok && written.doc).toEqual(stored());
    editor.destroy();
    expect(() => createBrowserAcademicReplayer(5).load(stored())).not.toThrow();
    expect(textColorCss("blue")).toBe("color-mix(in srgb, #1849dc 60%, currentColor)");
  });

  it("survives a copy of the text and takes no other color from a pasted page", () => {
    const source = new Editor({ extensions: createEditorExtensionsV5(""), content: canonicalToTiptapV4(stored()) });
    const copy = new Editor({ extensions: createEditorExtensionsV5(""), content: source.getHTML() });
    expect(copy.getHTML()).toContain('data-text-color="blue"');
    copy.commands.setContent('<p><span data-text-color="#000000" style="color:red">Tekst</span></p>');
    expect(copy.getHTML()).not.toContain("data-text-color");
    source.destroy();
    copy.destroy();
  });
});
