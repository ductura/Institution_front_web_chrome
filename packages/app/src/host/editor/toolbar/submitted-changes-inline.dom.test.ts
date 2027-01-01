// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { hideInlineChanges, inlineChangesShown, showInlineChanges } from "./submitted-changes-inline";

const baseline = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./next-submitted-change", () => ({ readSubmittedBaseline: baseline.read }));

const paragraph = (n: number, text: string) => ({
  type: "paragraph", attrs: { nodeId: `00000000-0000-4000-8000-00000000000${n}` }, content: [{ type: "text", text }],
});
const editors: Editor[] = [];
function create(...content: ReturnType<typeof paragraph>[]) {
  const element = document.body.appendChild(document.createElement("div"));
  const editor = new Editor({
    element, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", content },
  });
  editors.push(editor);
  return editor;
}
const marks = (editor: Editor, tag: "ins" | "del") => [...editor.view.dom.querySelectorAll(tag)].map((el) => el.textContent);

afterEach(() => {
  editors.splice(0).forEach((editor) => editor.destroy());
  document.body.replaceChildren();
});

describe("changes since the latest submission, in the text", () => {
  it("marks added and removed words and removed paragraphs, and leaves the document alone", async () => {
    const sent = create(paragraph(1, "Stari uvod rada."), paragraph(2, "Nestali odlomak."), paragraph(3, "Zaključak."));
    const editor = create(paragraph(1, "Novi uvod rada."), paragraph(3, "Zaključak."));
    baseline.read.mockResolvedValue({ kind: "ready", doc: editor.schema.nodeFromJSON(sent.getJSON()), label: "v" });
    const before = editor.getJSON();

    expect(await showInlineChanges(editor, "d")).toBeNull();
    expect(marks(editor, "ins")).toEqual(["Novi"]);
    expect(marks(editor, "del")).toEqual(["Stari", "Nestali odlomak."]);
    expect(editor.getJSON()).toEqual(before);
    expect(editor.can().undo()).toBe(false);

    editor.commands.insertContentAt(editor.state.doc.content.size - 1, " Dodatak.");
    expect(marks(editor, "ins").join("")).toContain("Dodatak");

    const typed = editor.getJSON();
    hideInlineChanges(editor);
    expect(inlineChangesShown(editor)).toBe(false);
    expect([...marks(editor, "ins"), ...marks(editor, "del")]).toEqual([]);
    expect(editor.getJSON()).toEqual(typed);
  });

  it("says why there is nothing to compare with", async () => {
    const editor = create(paragraph(1, "Tekst."));
    baseline.read.mockResolvedValue({ kind: "notice", message: "Rad još nije slan mentoru.", unsent: true });
    expect(await showInlineChanges(editor, "d")).toBe("Rad još nije slan mentoru.");
    expect(inlineChangesShown(editor)).toBe(false);
  });
});
