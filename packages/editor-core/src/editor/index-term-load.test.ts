// @vitest-environment jsdom
// No editor schema has the `indexTerm` mark yet: a document that holds one is shown without it and is never written or replayed.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { validateDocumentV5 } from "../document/document/validate-v4";
import { replaceWithStoredDocumentV4 } from "./identity";
import { withoutIndexTerms } from "./index-terms";
import { canonicalToTiptapV4 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

const paragraph = (n: number, text: string, marks: object[]) => ({ type: "paragraph", id: `00000000-0000-4000-8000-00000000000${n}`, children: [{ type: "text", text, marks }] });
const validated = validateDocumentV5({
  schemaVersion: 5, sources: [],
  nodes: [paragraph(1, "Prvi odlomak", [{ type: "indexTerm", term: "Pojam" }]), paragraph(2, "Drugi odlomak", [])],
});
if (!validated.ok) throw new Error("fixture");
const marked = validated.doc;

describe("a text with an index entry", () => {
  it("is shown whole, without the mark", () => {
    const editor = new Editor({ extensions: createEditorExtensionsV5(""), content: canonicalToTiptapV4(withoutIndexTerms(marked)) });
    expect(editor.state.doc.textContent).toBe("Prvi odlomakDrugi odlomak");
    editor.destroy();
  });

  it("is not written into the editor", () => {
    const editor = new Editor({ extensions: createEditorExtensionsV5(""), content: "<p>Ostaje</p>" });
    expect(replaceWithStoredDocumentV4(editor.view, marked)).toEqual({ ok: false, errors: [{ path: "nodes", code: "MARK_INVALID" }] });
    expect(editor.state.doc.textContent).toBe("Ostaje");
    editor.destroy();
  });

  it("is not replayed", () => {
    expect(() => createBrowserAcademicReplayer(5).load(marked)).toThrow("invalid_document");
  });
});
