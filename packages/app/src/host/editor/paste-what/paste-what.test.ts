// @vitest-environment node
// ORIG-VRSTA-WEB: the quote marks "Doslovni navod" puts around a paste are the application's, so they keep no kind.
// The source comes from the evidence pipeline (a click, no key), never passed by hand. Invented text.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensions, NO_OBSERVATION, sourceOfChange } from "@/editor";

import { quotePasted } from "./paste-what";

function sheet() {
  const editor = new Editor({
    element: null, extensions: createEditorExtensions(""),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Prije ovo je izmišljeni zalijepljeni odlomak poslije." }] }] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

describe("quotePasted", () => {
  it("puts Croatian quotes around the paste with no kind of origin", () => {
    const editor = sheet();
    const range = { from: 7, to: 40 };
    const tr = quotePasted(editor.state, range);
    expect(tr.doc.textBetween(range.from, range.to + 2)).toBe(`„${editor.state.doc.textBetween(range.from, range.to)}”`);
    expect(sourceOfChange([tr], NO_OBSERVATION)).toBe("unattributed");
    expect(originOfChange([tr], sourceOfChange([tr], NO_OBSERVATION))).toBeNull();
    editor.destroy();
  });

  // The quote marks are typography, which the origin tracker already reads as the editor's own; the control therefore
  // inserts words, the same shape of change (two inserts in one transaction) as `quotePasted` makes.
  it("control: the same two inserts as plain words in a plain transaction are unknown_input", () => {
    const editor = sheet();
    const tr = editor.state.tr.insertText("kraj", 40).insertText("početak", 7);
    expect(originOfChange([tr], sourceOfChange([tr], NO_OBSERVATION))).toBe("unknown_input");
    editor.destroy();
  });
});
