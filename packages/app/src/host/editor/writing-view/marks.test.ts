import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { marksKey, writingMarks } from "./marks";

const schema = new Schema({ nodes: {
  doc: { content: "block+" }, text: { group: "inline" },
  paragraph: { group: "block", content: "inline*" }, heading: { group: "block", content: "inline*" },
  codeBlock: { group: "block", content: "text*", code: true },
} });
function stateOf(...texts: string[]) {
  const doc = schema.node("doc", null, texts.map((s) => schema.node("paragraph", null, s ? schema.text(s) : undefined)));
  return EditorState.create({ doc, plugins: [writingMarks()] });
}
const spans = (state: EditorState) => marksKey.getState(state)!.find().map(({ from, to }) => [from, to]);
const rebuilt = (state: EditorState) => EditorState.create({ doc: state.doc, plugins: [writingMarks()] });

describe("formatting marks", () => {
  it("preserves text and selection, including nonbreaking spaces and empty blocks", () => {
    const state = stateOf("a  b\tc\u00a0d", "");
    const selected = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 2, 4)));
    expect(marksKey.getState(selected)).toBe(marksKey.getState(state));
    expect(spans(state)).toHaveLength(6);
    expect(selected.doc.textContent).toBe("a  b\tc\u00a0d");
    const plain = selected.reconfigure({ plugins: [] });
    expect(plain.selection.eq(selected.selection)).toBe(true);
    expect(plain.doc).toBe(selected.doc);
    expect(marksKey.getState(plain)).toBeUndefined();
  });

  it("matches a fresh render after typing, splitting, joining and deleting", () => {
    let state = stateOf("a b", "c d", "e f");
    state = state.apply(state.tr.insertText(" x ", 2));
    expect(spans(state)).toEqual(spans(rebuilt(state)));
    state = state.apply(state.tr.split(3));
    expect(spans(state)).toEqual(spans(rebuilt(state)));
    state = state.apply(state.tr.join(4));
    expect(spans(state)).toEqual(spans(rebuilt(state)));
    state = state.apply(state.tr.delete(2, 10));
    expect(spans(state)).toEqual(spans(rebuilt(state)));
  });

  it("does not mark code blocks", () => {
    const doc = schema.node("doc", null, [schema.node("codeBlock", null, schema.text("x = 2"))]);
    expect(spans(EditorState.create({ doc, plugins: [writingMarks()] }))).toEqual([]);
  });
});
