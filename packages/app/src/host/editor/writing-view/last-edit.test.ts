import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { expect, it } from "vitest";
import { editPlace, locateEdit } from "./last-edit";

const schema = new Schema({ nodes: {
  doc: { content: "paragraph+" }, text: {},
  paragraph: { content: "text*", attrs: { nodeId: { default: null } } },
} });
const line = (nodeId: string, value: string) => schema.node("paragraph", { nodeId }, schema.text(value));
const body = line("body", "Uvod i cilj");
const doc = schema.node("doc", null, [body]);

it("retains a stable block and cursor offset, even when preceding chapters move", () => {
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, 5) });
  const point = editPlace(state);
  expect(point).toEqual({ block: "body", offset: 4 });
  const before = line("first", "Sažetak");
  expect(locateEdit(schema.node("doc", null, [before, body]), point)).toBe(before.nodeSize + 5);
  expect(editPlace(state.apply(state.tr.setSelection(TextSelection.create(doc, 2, 4))))).toBeNull();
});

it("rejects stale, ambiguous, malformed and mid-character positions", () => {
  for (const raw of [null, 3, {}, { block: "missing", offset: 0 }, { block: "body", offset: 200 },
    { block: "body", offset: 0.1 }, { block: "body", offset: -1 }]) expect(locateEdit(doc, raw)).toBeNull();
  const point = { block: "body", offset: 1 };
  expect(locateEdit(schema.node("doc", null, [body, body]), point)).toBeNull();
  expect(locateEdit(schema.node("doc", null, [line("body", "📚 Tekst")]), point)).toBeNull();
});
