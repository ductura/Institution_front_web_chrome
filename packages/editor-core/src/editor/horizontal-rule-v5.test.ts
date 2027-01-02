// @vitest-environment jsdom
// Contract v5 §2.18 and §2.36 (ED-POB-121): the editor keeps the rule and the tab stops, and takes the step.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { validateDocumentV5 } from "../document/document/validate-v4";
import { replaceWithStoredDocumentV4 } from "./identity";
import { tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;

describe("the horizontal rule and tab stops in the editor", () => {
  it("come back from the editor as they were stored", () => {
    const stored = validateDocumentV5({ schemaVersion: 5, sources: [], nodes: [
      { type: "paragraph", id: id(1), children: [{ type: "text", text: "a\tb", marks: [] }], layout: { tabStops: [{ align: "right", leader: "dots", position: 9072 }] } },
      { type: "horizontalRule", id: id(2) },
    ] });
    if (!stored.ok) throw new Error("invalid");
    const editor = new Editor({ extensions: createEditorExtensionsV5("") });
    expect(replaceWithStoredDocumentV4(editor.view, stored.doc).ok).toBe(true);
    const back = tiptapToCanonicalV5(editor.getJSON());
    expect(back.ok && back.doc.nodes).toEqual(stored.doc.nodes);
    expect(editor.view.dom.querySelector('[data-atom="horizontalRule"] hr')).not.toBeNull();
    editor.destroy();
  });

  it("takes the step that inserts a rule in v5 and refuses it in v4", () => {
    const step = { stepType: "replace", from: 0, to: 0, slice: { content: [{ type: "horizontalRule", nodeId: null }] } };
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, [step])).toMatchObject({ ok: true });
    expect(parseEditSteps("ductus-edit-steps-v4", [step]).ok).toBe(false);
  });
});
