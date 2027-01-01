// @vitest-environment jsdom
// The saved text counts a line break as one \n, so kinds behind it stay on their words. Invented text and ids only.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../packages/editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../packages/editor-core/src/editor/schema";
import { OriginTracker } from "./origin-tracker";

const A = "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa";
const TEXT = "Prvi redak\ndrugi redak ovdje";

describe("origin ranges of a paragraph with a line break", () => {
  it("places the kept ranges on the loaded sheet and reads them back on the same words", () => {
    const editor = new Editor({
      element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
      content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: A }, content: [
        { type: "text", text: "Prvi redak" }, { type: "hardBreak" }, { type: "text", text: "drugi redak ovdje" },
      ] }] },
    });
    const tracker = new OriginTracker();
    const confirmed = new Map([[A, TEXT]]);
    tracker.seedWith(confirmed, [
      { blockId: A, start: 0, end: 10, kind: "typed" }, { blockId: A, start: 11, end: 16, kind: "pasted_unknown" },
    ]);
    const doc = editor.state.doc;
    // "drugi" stands at 12..17 (one position for the break).
    expect(tracker.originIn(doc, 1, 11)).toBe("typed");
    expect(tracker.originIn(doc, 12, 17)).toBe("other");
    expect(tracker.originIn(doc, 18, 23)).not.toBe("other");
    const tr = editor.state.tr.insertText("!", doc.content.size - 1);
    tracker.apply([tr], "typed", 1);
    const kinds = tracker.segmentsFor(new Map([[A, `${TEXT}!`]])).map((s) => [`${TEXT}!`.slice(s.start, s.end), s.kind]);
    expect(kinds).toContainEqual(["Prvi redak", "typed"]);
    expect(kinds).toContainEqual(["drugi", "pasted_unknown"]);
    editor.destroy();
  });
});
