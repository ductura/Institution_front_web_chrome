// @vitest-environment node
// Dio 0: a comment place (block id, text offsets without atoms) and the read-only editor's positions agree both ways.
// Invented text and ids only.
import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { nid } from "../../../../../editor-core/src/document/document/fixture-v4";
import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/schema";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { blockText, type TextRange } from "@/components/teacher/comment-place";

import { editorRangeOf, textRangeOf } from "./text-range";

const P1 = nid("aaaaaaaa-aaaa-4aaa-8aaa-000000000001");
const P2 = nid("aaaaaaaa-aaaa-4aaa-8aaa-000000000002");
const DOC: CanonicalDocumentV4 = {
  schemaVersion: 4,
  sources: [],
  nodes: [
    { type: "heading", id: P1, level: 1, children: [{ type: "text", text: "Sintetični naslov", marks: [] }] },
    {
      type: "paragraph", id: P2, children: [
        { type: "text", text: "Prvo ", marks: [] },
        { type: "inlineFormula", tex: "x^{2}" },
        { type: "text", text: "drugo", marks: ["bold"] },
        { type: "text", text: " treće", marks: [] },
      ],
    },
  ],
} as CanonicalDocumentV4;

const pm = getSchema(createEditorExtensionsV4()).nodeFromJSON(canonicalToTiptapV4(DOC));
const range = (nodeId: string, start: number, end: number) => ({ nodeId, start, end }) as TextRange;
const textOf = (r: { from: number; to: number }) => pm.textBetween(r.from, r.to, "", "");

describe("comment places in the read-only editor", () => {
  it("marks the same characters the place names, stepping over an atom", () => {
    const paragraph = DOC.nodes[1]!;
    const text = blockText(paragraph as never);
    expect(text).toBe("Prvo drugo treće");
    const across = editorRangeOf(pm, range(P2, 2, 8))!;
    expect(textOf(across)).toBe(text.slice(2, 8));
    expect(textOf(editorRangeOf(pm, range(P2, 5, 10))!)).toBe("drugo");
    expect(textOf(editorRangeOf(pm, range(P1, 0, 10))!)).toBe("Sintetični");
  });

  it("does not take the atom in at the edges of a mark", () => {
    const before = editorRangeOf(pm, range(P2, 0, 5))!;
    const after = editorRangeOf(pm, range(P2, 5, 7))!;
    expect(before.to).toBeLessThan(after.from);
  });

  it("gives back the place of a selection inside one block", () => {
    for (const r of [range(P2, 2, 8), range(P2, 5, 10), range(P2, 0, 16), range(P1, 3, 9)]) {
      const at = editorRangeOf(pm, r)!;
      expect(textRangeOf(pm, at.from, at.to)).toEqual(r);
    }
  });

  it("counts a line break as one character before a place", () => {
    const broken = getSchema(createEditorExtensionsV5()).nodeFromJSON({ type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: P2 }, content: [
        { type: "text", text: "Prvi redak" }, { type: "hardBreak" }, { type: "text", text: "drugi redak ovdje" },
      ] },
    ] });
    expect(broken.firstChild!.child(1).type.name).toBe("hardBreak");
    const at = editorRangeOf(broken, range(P2, 11, 16))!;
    expect(broken.textBetween(at.from, at.to)).toBe("drugi");
    expect(textRangeOf(broken, at.from, at.to)).toEqual(range(P2, 11, 16));
  });

  it("has no place for an unknown block, an empty range or a selection across blocks", () => {
    expect(editorRangeOf(pm, range(nid("bbbbbbbb-bbbb-4bbb-8bbb-000000000009"), 0, 3))).toBeNull();
    expect(editorRangeOf(pm, range(P2, 4, 4))).toBeNull();
    const a = editorRangeOf(pm, range(P1, 0, 3))!;
    const b = editorRangeOf(pm, range(P2, 0, 3))!;
    expect(textRangeOf(pm, a.from, b.to)).toBeNull();
    expect(textRangeOf(pm, a.from, a.from)).toBeNull();
  });
});
