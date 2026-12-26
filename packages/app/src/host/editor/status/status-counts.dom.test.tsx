// @vitest-environment jsdom
// IDE-R13: the status bar's counts are read from the open text. Invented text only.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { barCounts } from "./StatusCounts";
import { statusHostHr } from "./messages.hr";

describe("bar counts (IDE-R13)", () => {
  it("counts citations, places for review and comments", () => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Prvo [?] pa [izvor] kraj." }] }] } });
    expect(barCounts(editor)).toEqual({ cites: 0, holes: 2, comments: 0 });
    editor.destroy();
  });

  it("writes the words in Croatian plurals", () => {
    const { cites, comments } = statusHostHr.counts;
    expect([cites(1), cites(3), cites(5), comments(1), comments(2)]).toEqual(["navod", "navoda", "navoda", "komentar", "komentara"]);
  });
});
