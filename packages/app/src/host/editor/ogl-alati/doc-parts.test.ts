import { describe, expect, it } from "vitest";

import { docParts } from "./doc-parts";

describe("docParts", () => {
  it("returns the top level blocks and every footnote in reading order", () => {
    const note1 = { type: "footnote", content: [{ type: "text", text: "Prva" }] };
    const note2 = { type: "footnote", content: [{ type: "text", text: "Druga" }] };
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "A" }, note1] },
        { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [note2] }] }] },
      ],
    };
    const parts = docParts(doc);
    expect(parts.blocks).toHaveLength(2);
    expect(parts.footnotes).toEqual([note1, note2]);
  });

  it("is empty for no document", () => {
    expect(docParts(null)).toEqual({ blocks: [], footnotes: [] });
  });
});
