import { describe, expect, it } from "vitest";

import { anchorForSelection, blockSegments, placeAnchor, type LiveTextDocument } from "@/components/teacher/comment-place";
import { wordCount } from "../student/submission/submit/model";

const id = "00000000-0000-4000-8000-000000000001";
const children = [{ type: "text", text: "jedan", marks: [] }, { type: "hardBreak" }, { type: "text", text: "dva", marks: [] }];
const doc = { schemaVersion: 5, nodes: [{ type: "paragraph", id, children }], sources: [] } as unknown as LiveTextDocument;

// Every reader of the words sees the break as one newline (document schema v5, §2.23), so no two words run together.
describe("a line break where the work is read (ED-POB-101)", () => {
  it("counts as one character for a comment, before and after it", () => {
    const anchor = anchorForSelection(doc, id, 6, 9)!;
    expect(anchor.quote).toBe("dva");
    expect(placeAnchor(doc, anchor)).toEqual({ nodeId: id, start: 6, end: 9 });
    const node = (doc as unknown as { nodes: Parameters<typeof blockSegments>[0][] }).nodes[0]!;
    expect(blockSegments(node, [{ start: 6, end: 9 }]).map((s) => ("text" in s ? s.text : "atom")).join("|")).toBe("jedan|\n|dva");
  });

  it("parts two words when they are counted", () => {
    expect(wordCount([{ type: "paragraph", children } as never])).toBe(2);
  });
});
