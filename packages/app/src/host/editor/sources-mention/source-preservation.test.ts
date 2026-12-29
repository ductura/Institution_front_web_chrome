// @vitest-environment node
import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { expect, it } from "vitest";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { mergeSourcesTransaction } from "../bibliography/student/duplicates";
import { editSourceTransaction, removeSourceTransaction } from "./mention-model";

const A = "00000000-0000-4000-8000-00000000c0a1";
const B = "00000000-0000-4000-8000-00000000c0a2";
const book = { type: "book" as const, title: "Ogledni vrt", year: 2026, place: "Zagreb", publisher: "Naklada",
  authors: [{ kind: "person" as const, family: "Ogledna", given: "Ana" }] };
const metadata = { edition: "2", series: "Vrtovi", doi: "10.1234/ogled" };
function stateWith(first: object, second: object, ...inline: object[]) {
  const sources = [{ ...book, id: A, ...first }, { ...book, id: B, ...second }];
  const doc = getSchema(createEditorExtensionsV5()).nodeFromJSON({ type: "doc", attrs: { sources }, content: [
    { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: inline }] });
  return EditorState.create({ doc });
}

it("keeps live metadata when editing and refuses a change of kind that loses it", () => {
  const state = stateWith(metadata, {});
  const draft = { ...book, title: "Novi vrt", doi: "10.1234/prije" };
  const changed = state.apply(editSourceTransaction(state, A, draft)!);
  expect(changed.doc.attrs.sources[0]).toEqual({ ...book, ...metadata, title: draft.title, id: A });
  expect(editSourceTransaction(state, A, { ...book, type: "article", journal: "Ogled" })).toBeNull();
});

it("allows only the direction that preserves metadata", () => {
  const state = stateWith(metadata, {});
  expect(mergeSourcesTransaction(state, B, A)).toBeNull();
  const after = state.apply(mergeSourcesTransaction(state, A, B)!);
  expect(after.doc.attrs.sources).toEqual([{ ...book, ...metadata, id: A }]);
});

it.each([{ type: "web", accessed: "2026-01-02" }, { type: "chapter", editors: book.authors }])(
  "preserves ordinary merges with the same $type fields", fields => {
    const state = stateWith(fields, fields);
    expect(mergeSourcesTransaction(state, B, A)).not.toBeNull();
    expect(mergeSourcesTransaction(state, A, B)).not.toBeNull();
  },
);

const attrs = { sourceId: A, also: [{ sourceId: B, locator: "2" }, { sourceId: A, locator: "4" }] };
it.each([
  { type: "citation", attrs },
  { type: "footnote", attrs: { text: "", content: [{ type: "citation", ...attrs }] } },
])("cannot remove or merge either part of a grouped $type", inline => {
  const state = stateWith({}, {}, inline);
  for (const id of [A, B]) {
    expect(removeSourceTransaction(state, id)).toBeNull();
    expect(mergeSourcesTransaction(state, id === A ? B : A, id)).toBeNull();
  }
});
