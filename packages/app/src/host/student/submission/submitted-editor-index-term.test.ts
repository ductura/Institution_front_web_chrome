// @vitest-environment jsdom
// A submitted work with an index entry is shown whole, in the sheet and in the saved version's blocks.
import { Editor } from "@tiptap/core";
import { describe, expect, it, vi } from "vitest";

import { savedWork } from "../../shared/work-paper/saved-work";
import { submittedEditorContent } from "./submitted-editor";

const paragraph = (n: number, text: string, marks: object[]) => ({ type: "paragraph", id: `00000000-0000-4000-8000-00000000000${n}`, children: [{ type: "text", text, marks }] });
const work = {
  schemaVersion: 5, sources: [],
  nodes: [paragraph(1, "Prvi odlomak", [{ type: "indexTerm", term: "Pojam" }]), paragraph(2, "Drugi odlomak", [])],
};

// This environment's clone returns objects of another realm, which the validator refuses; a browser's does not.
vi.stubGlobal("structuredClone", (value: unknown) => JSON.parse(JSON.stringify(value)));

describe("a submitted work with an index entry", () => {
  it("is shown whole", () => {
    const shown = submittedEditorContent(work)!;
    const editor = new Editor({ extensions: shown.extensions, content: shown.content as object, editable: false });
    expect(editor.getText()).toContain("Prvi odlomak");
    expect(editor.getText()).toContain("Drugi odlomak");
    expect(editor.getHTML()).toContain("data-index-mark");
    editor.destroy();
  });

  it("is read whole as a saved version", () => {
    expect(JSON.stringify(savedWork(JSON.stringify(work)))).toContain("Drugi odlomak");
  });
});
