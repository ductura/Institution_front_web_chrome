import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { FIND_HIGHLIGHTS, findHighlightPlugin } from "./find-highlights";

// ED-FR-1: a note with several matches carries one mark, and it is active when any of its matches is.
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "inline*", group: "block" },
    text: { group: "inline" },
    note: { group: "inline", inline: true, atom: true, attrs: { text: { default: "" } } },
  },
});
const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Mlin "), schema.node("note", { text: "mlin i mlin" })])]);
const field = (from: number) => ({ cell: null, from, to: from + 4 });
// "Mlin" at 1–5, then the note at 6–7 with two matches in its text.
const matches = [
  { from: 1, to: 5, blockId: null },
  { from: 6, to: 7, blockId: null, field: field(0) },
  { from: 6, to: 7, blockId: null, field: field(7) },
];

function hits(active: number) {
  const state = EditorState.create({ doc, plugins: [findHighlightPlugin()] });
  const next = state.apply(state.tr.setMeta(FIND_HIGHLIGHTS, { matches, active }));
  return FIND_HIGHLIGHTS.getState(next)!.find().map((d) => ({
    from: d.from, to: d.to, hit: (d as unknown as { type: { attrs: Record<string, string> } }).type.attrs["data-find-hit"],
  }));
}

describe("find highlights", () => {
  it.each([1, 2])("a note whose match %i is active is marked once, as active", (active) => {
    expect(hits(active)).toEqual([{ from: 1, to: 5, hit: "match" }, { from: 6, to: 7, hit: "active" }]);
  });

  it("a note with no active match is marked once, as a match", () => {
    expect(hits(0)).toEqual([{ from: 1, to: 5, hit: "active" }, { from: 6, to: 7, hit: "match" }]);
  });
});
