import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { createEditorExtensions, createEditorExtensionsV2, createEditorExtensionsV3, tiptapToCanonicalV2 } from "@/editor";
import { expect, it } from "vitest";
import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms";

import { citationRange, insertCitation, validCitationPage, validCitationVia } from "./citation-document";
import { citationMessagesHr } from "./messages.hr";

const sourceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const schema = getSchema(createEditorExtensionsV2());
const schema3 = getSchema(createEditorExtensionsV3());
const id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const source = { id: sourceId, type: "book", authors: [{ kind: "organization", name: "Izmišljeni institut" }],
  year: 2026, title: "Izmišljeni izvor", place: "Izmišljeni grad", publisher: "Izmišljeni nakladnik" };

it("keeps citation and review copy within the Croatian product vocabulary", () => {
  expect(findForbiddenTerms(JSON.stringify(citationMessagesHr), "hr")).toEqual([]);
});

function stateFor(type = "paragraph", version = 2) {
  const activeSchema = version === 2 ? schema : version === 3 ? schema3 : getSchema(createEditorExtensions());
  const doc = activeSchema.nodeFromJSON({ type: "doc", attrs: { sources: [source] }, content: [
    { type, attrs: { nodeId: id }, content: [{ type: "text", text: "Izmišljeni opis." }] },
  ] });
  return EditorState.create({ doc, selection: TextSelection.create(doc, 1, 10) });
}

it("replaces the selected text with a citation atom using the canonical locator", () => {
  const state = stateFor();
  const tr = insertCitation(state, citationRange(state)!, sourceId, "14–16")!;
  const result = tiptapToCanonicalV2(tr.doc.toJSON());
  expect(result.ok && result.doc.nodes[0]?.children[0]).toEqual({ type: "citation", sourceId, locator: "14–16" });
  expect(tr.selection.from).toBe(3);
});

it("omits an empty locator and validates its Unicode length and characters", () => {
  const state = stateFor();
  const tr = insertCitation(state, citationRange(state)!, sourceId, "")!;
  const result = tiptapToCanonicalV2(tr.doc.toJSON());
  expect(result.ok && result.doc.nodes[0]?.children[0]).toEqual({ type: "citation", sourceId });
  expect(validCitationPage("🌿".repeat(100))).toBe(true);
  expect(validCitationPage("🌿".repeat(101))).toBe(false);
  expect(validCitationPage("14\u200B")).toBe(false);
});

it("refuses a v1 document, a heading, an invalid source and a moved selection", () => {
  expect(citationRange(stateFor("paragraph", 1))).toBeNull();
  expect(citationRange(stateFor("heading"))).toBeNull();
  const state = stateFor();
  const range = citationRange(state)!;
  expect(insertCitation(state, range, "izmišljeni-izvor", "14")).toBeNull();
  expect(insertCitation(state, range, "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "14")).toBeNull();
  const moved = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 2)));
  expect(insertCitation(moved, range, sourceId, "14")).toBeNull();
});

it("validates the secondary source (cit. prema): empty, trimmed, at most 200 code points", () => {
  expect(validCitationVia("")).toBe(true);
  expect(validCitationVia("Izmišljeni autor, 2020")).toBe(true);
  expect(validCitationVia(" razmak")).toBe(false);
  expect(validCitationVia("🌿".repeat(200))).toBe(true);
  expect(validCitationVia("🌿".repeat(201))).toBe(false);
  expect(validCitationVia("a​b")).toBe(false);
});

it("stores via on a v3 citation and trims it; an empty via adds no attribute", () => {
  const state = stateFor("paragraph", 3);
  const tr = insertCitation(state, citationRange(state)!, sourceId, "14", "  Izmišljeni autor, 2020 ")!;
  const node = tr.doc.firstChild!.child(0);
  expect(node.type.name).toBe("citation");
  expect(node.attrs.via).toBe("Izmišljeni autor, 2020");
  const plain = insertCitation(state, citationRange(state)!, sourceId, "14")!;
  expect(plain.doc.firstChild!.child(0).attrs.via ?? null).toBeNull();
});

it("refuses an invalid via and drops it on a schema without the attribute", () => {
  const v3 = stateFor("paragraph", 3);
  expect(insertCitation(v3, citationRange(v3)!, sourceId, "", "🌿".repeat(201))).toBeNull();
  const v2 = stateFor("paragraph", 2);
  const tr = insertCitation(v2, citationRange(v2)!, sourceId, "", "Izmišljeni autor")!;
  expect("via" in tr.doc.firstChild!.child(0).attrs).toBe(false);
});
