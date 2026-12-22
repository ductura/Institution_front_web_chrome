// @vitest-environment node
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2, createEditorExtensionsV3 } from "@/editor";

import { findMatches, replaceEvery, snippet } from "./find-replace-model";

/** ED-OGL-7: "Cijela riječ" and the hit lines of the find dialog. Invented text only. */

const id = (x: string) => ({ nodeId: `${x.repeat(8)}-0000-4000-8000-${x.repeat(12)}` });

function setup(text: string) {
  const editor = new Editor({
    element: null,
    extensions: createEditorExtensionsV2(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: id("a"), content: [{ type: "text", text }] }] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

describe("find with whole word", () => {
  it("skips hits inside longer words only when asked", () => {
    const editor = setup("rad radi zarad rad.");
    const doc = editor.state.doc;
    expect(findMatches(doc, "rad", false)!.matches).toHaveLength(4);
    expect(findMatches(doc, "rad", false, undefined, true)!.matches).toHaveLength(2);
  });

  it("replaces only whole words", () => {
    const editor = setup("rad radi rad");
    const result = findMatches(editor.state.doc, "rad", false, undefined, true)!;
    const outcome = replaceEvery(editor.state, result, "posao");
    expect(outcome.ok).toBe(true);
    if (outcome.ok) editor.view.dispatch(outcome.tr);
    expect(editor.state.doc.textContent).toBe("posao radi posao");
  });
});

describe("find without diacritics", () => {
  it("replaces in the text and in a footnote only when asked", () => {
    const editor = new Editor({
      element: null,
      extensions: createEditorExtensionsV3(),
      content: { type: "doc", content: [{ type: "paragraph", attrs: id("a"), content: [
        { type: "text", text: "Čaša" },
        { type: "footnote", attrs: { ...id("b"), text: "druga časa" } },
      ] }] },
    });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    expect(findMatches(editor.state.doc, "casa", false)!.matches).toHaveLength(0);
    const result = findMatches(editor.state.doc, "casa", false, undefined, false, true)!;
    expect(result.matches).toHaveLength(2);
    const outcome = replaceEvery(editor.state, result, "vrč");
    expect(outcome.ok && outcome.count).toBe(2);
    if (outcome.ok) editor.view.dispatch(outcome.tr);
    expect(editor.state.doc.textContent).toBe("vrč");
    expect(editor.state.doc.firstChild!.child(1).attrs.text).toBe("druga vrč");
  });
});

describe("snippet", () => {
  it("shows the line around the hit and marks cut edges", () => {
    const long = `${"a ".repeat(40)}trazeno ${"b ".repeat(40)}`;
    const editor = setup(long);
    const match = findMatches(editor.state.doc, "trazeno", true)!.matches[0]!;
    const line = snippet(editor.state.doc, match);
    expect(line).toContain("trazeno");
    expect(line.startsWith("…")).toBe(true);
    expect(line.endsWith("…")).toBe(true);
  });

  it("keeps a short paragraph whole", () => {
    const editor = setup("kratka rijec");
    const match = findMatches(editor.state.doc, "rijec", true)!.matches[0]!;
    expect(snippet(editor.state.doc, match)).toBe("kratka rijec");
  });
});
