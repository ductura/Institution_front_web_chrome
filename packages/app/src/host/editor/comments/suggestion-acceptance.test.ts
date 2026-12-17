// @vitest-environment node
import { createHash, webcrypto } from "node:crypto";
import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FIXTURE_V4, nid } from "../../../../../editor-core/src/document/document/fixture-v4.ts";
import { isSourceId, type CanonicalDocumentV4, type MarkV4, type ParagraphNodeV4 } from "../../../../../editor-core/src/document/document/schema.ts";
import { createTextAnchor } from "../../../../../editor-core/src/document/collaboration/index.ts";
import { canonicalizeJcs } from "../../../../../editor-core/src/document/forensics/jcs.ts";
import { canonicalToTiptapV4, tiptapToCanonicalV4 } from "../../../../../editor-core/src/editor/interop-v4.ts";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema.ts";
import { acceptanceTransaction, planAcceptance } from "../../../../../../src/components/editor/suggestions/index.ts";
import { expectedAcceptance, matchesAcceptance } from "./suggestion-acceptance";

const schema = getSchema(createEditorExtensionsV4());
const SID = "cccccccc-0000-4000-8000-000000000001";
const NODE = nid("aaaaaaaa-aaaa-4aaa-8aaa-000000000006");
const stateOf = (before: CanonicalDocumentV4) => EditorState.create({ doc: schema.nodeFromJSON(canonicalToTiptapV4(before)) });
const suggestionFor = (text: string, quote: string, replacement: string) => ({ id: SID, replacement,
  anchor: createTextAnchor({ nodeId: NODE, nodeText: text, start: text.indexOf(quote), end: text.indexOf(quote) + quote.length }) });
const projected = (state: EditorState, suggestion: ReturnType<typeof suggestionFor>) => {
  const plan = planAcceptance(state.doc, suggestion)!;
  const tr = acceptanceTransaction(state, plan, SID);
  const after = tiptapToCanonicalV4(tr.doc.toJSON());
  if (!after.ok) throw new Error(`invalid test projection: ${JSON.stringify(after.errors)}`);
  return { plan, tr, after: after.doc };
};

beforeEach(() => { vi.stubGlobal("crypto", webcrypto); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("canonical v4 suggestion application", () => {
  it("binds a nested box paragraph while retaining every other block, source and cover field", async () => {
    const before = structuredClone(FIXTURE_V4);
    const suggestion = suggestionFor("Svaki konačan skup je ograničen.", "skup", "sustav");
    const state = stateOf(before);
    const { plan, after } = projected(state, suggestion);
    const expected = structuredClone(before);
    const box = expected.nodes[4];
    if (box?.type !== "box") throw new Error("test box missing");
    box.children[0]!.children = [{ type: "text", text: "Svaki konačan sustav je ograničen.", marks: [] }];
    expect(after).toEqual(expected);
    const answer = await expectedAcceptance(before, after, state.doc, plan, suggestion);
    expect(answer).toEqual({
      suggestionId: SID, state: "accepted", baseHash: createHash("sha256").update(canonicalizeJcs(before)).digest("hex"),
      text: canonicalizeJcs(expected), change: { source: "teacher-suggestion", suggestionId: SID, nodeId: NODE,
        start: 14, end: 18, removed: "skup", inserted: "sustav" },
    });
    expect(matchesAcceptance(answer!, answer!)).toBe(true);
    const changedCover = structuredClone(expected);
    changedCover.cover!.place = "Drugo mjesto";
    expect(matchesAcceptance({ ...answer!, text: canonicalizeJcs(changedCover) }, answer!)).toBe(false);
  });

  it("counts UTF-16 text offsets past an inline atom without removing that atom", async () => {
    const before: CanonicalDocumentV4 = { schemaVersion: 4, sources: [], nodes: [{ type: "paragraph", id: NODE, children: [
      { type: "text", text: "🌿 ", marks: [] }, { type: "inlineFormula", tex: "x" },
      { type: "text", text: "prvi rezultat", marks: ["italic"] },
    ] }] };
    const suggestion = suggestionFor("🌿 prvi rezultat", "prvi", "drugi");
    const state = stateOf(before);
    const { plan, after } = projected(state, suggestion);
    const answer = await expectedAcceptance(before, after, state.doc, plan, suggestion);
    expect(answer?.change).toMatchObject({ start: 3, end: 7, removed: "prvi", inserted: "drugi" });
    expect((after.nodes[0] as ParagraphNodeV4).children).toEqual([
      { type: "text", text: "🌿 ", marks: [] }, { type: "inlineFormula", tex: "x" },
      { type: "text", text: "drugi rezultat", marks: ["italic"] },
    ]);
  });

  it.each(["paste", "imported"] as const)("keeps existing %s provenance on untouched text and only style on the new text", async (kind) => {
    const sourceId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    if (!isSourceId(sourceId)) throw new Error("invalid test source id");
    const provenance: MarkV4 = kind === "imported" ? "imported" : { type: "paste", pasteId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      sourceId };
    const marks: MarkV4[] = ["bold", { type: "lang", lang: "hr" }, provenance];
    const before: CanonicalDocumentV4 = { schemaVersion: 4, sources: [], nodes: [{ type: "paragraph", id: NODE,
      children: [{ type: "text", text: "Izmišljeni stari tekst ostaje.", marks }] }] };
    const suggestion = suggestionFor("Izmišljeni stari tekst ostaje.", "stari tekst", "novi tekst");
    const state = stateOf(before);
    const { plan, tr, after } = projected(state, suggestion);
    expect(tr.steps.map((step) => step.toJSON().stepType)).toEqual(["replace"]);
    expect((after.nodes[0] as ParagraphNodeV4).children).toEqual([
      { type: "text", text: "Izmišljeni ", marks },
      { type: "text", text: "novi tekst", marks: ["bold", { type: "lang", lang: "hr" }] },
      { type: "text", text: " ostaje.", marks },
    ]);
    expect((await expectedAcceptance(before, after, state.doc, plan, suggestion))?.text).toBe(canonicalizeJcs(after));
    expect(before.nodes[0]).toMatchObject({ children: [{ text: "Izmišljeni stari tekst ostaje.", marks }] });
  });

  it("refuses an anchored quote that crosses an inline formula", () => {
    const before: CanonicalDocumentV4 = { schemaVersion: 4, sources: [], nodes: [{ type: "paragraph", id: NODE, children: [
      { type: "text", text: "prvi ", marks: [] }, { type: "inlineFormula", tex: "x" }, { type: "text", text: "rezultat", marks: [] },
    ] }] };
    const suggestion = suggestionFor("prvi rezultat", "prvi rezultat", "drugi rezultat");
    expect(planAcceptance(stateOf(before).doc, suggestion)).toBeNull();
  });
});
