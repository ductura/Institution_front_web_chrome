// @vitest-environment node
// ED-POB-38: joining and removing a source reach the citations inside a formatted footnote. Synthetic data only.
import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { EDIT_STEP_FORMAT_V4 } from "@/domain/document/edit-step";
import { verifyCanonicalEvidencePayloadV2 } from "@/domain/forensics/evidence-chain-v2";
import { changeOf, EvidenceRecorder } from "../../../../../editor-core/src/editor/capture";
import { tiptapToCanonicalV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { mergeSourcesTransaction } from "../bibliography/student/duplicates";
import { citationCount, removeSourceTransaction } from "./mention-model";

const A = "00000000-0000-4000-8000-00000000c0a1";
const B = "00000000-0000-4000-8000-00000000c0a2";
const book = (id: string) => ({ id, type: "book", title: "Ogledni vrt", year: 2026, place: "Zagreb", publisher: "Ogledna naklada",
  authors: [{ kind: "person", family: "Ogledna", given: "Ana" }] });
const run = (text: string, marks: unknown[] = []) => ({ type: "text", text, marks });
const cite = (sourceId: string, more: object = {}) => ({ type: "citation", sourceId, ...more });
const note = (text: string, content: unknown[] | null) => ({ type: "footnote", attrs: { text, content } });

function stateWith(...inline: object[]) {
  const doc = getSchema(createEditorExtensionsV4()).nodeFromJSON({ type: "doc", attrs: { sources: [book(A), book(B)] }, content: [
    { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: "Tvrdnja" }, ...inline] }] });
  return EditorState.create({ doc });
}
const notes = (state: EditorState) => {
  const out: unknown[] = [];
  state.doc.descendants((node) => { if (node.type.name === "footnote") out.push({ text: node.attrs.text, content: node.attrs.content }); });
  return out;
};
/** The state after `tr`, once the change is recorded as one event and the work can be stored. */
async function applied(state: EditorState, tr: ReturnType<typeof removeSourceTransaction>) {
  const after = state.apply(tr!);
  const recorder = new EvidenceRecorder(undefined, 4);
  recorder.record(changeOf([tr!], "editor", 0));
  recorder.close();
  const built = (await recorder.takeSegment({ documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
    evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
  expect(built.eventCount).toBe(1);
  expect(await verifyCanonicalEvidencePayloadV2(built.bytes, EDIT_STEP_FORMAT_V4)).toMatchObject({ ok: true });
  expect(tiptapToCanonicalV4(after.doc.toJSON())).toMatchObject({ ok: true });
  return after;
}

describe("the citations of a source inside a formatted footnote", () => {
  const mixed = () => stateWith(
    note("Vidi  i", [run("Vidi "), cite(A, { locator: "14" }), run(" i "), cite(B)]),
    { type: "citation", attrs: { sourceId: A } }, note("Obična.", null),
  );

  it("are counted with those in the text", () => {
    expect([citationCount(mixed().doc, A), citationCount(mixed().doc, B)]).toEqual([2, 1]);
  });

  it("point at the kept source after joining, with their page, and the old document stays as it was", async () => {
    const state = mixed();
    const before = JSON.stringify(state.doc.toJSON());
    const after = await applied(state, mergeSourcesTransaction(state, B, A));
    expect([citationCount(after.doc, A), citationCount(after.doc, B)]).toEqual([0, 3]);
    expect(notes(after)).toEqual([
      { text: "Vidi  i", content: [run("Vidi "), cite(B, { locator: "14" }), run(" i "), cite(B)] }, { text: "Obična.", content: null }]);
    expect(JSON.stringify(state.doc.toJSON())).toBe(before);
  });

  it("become \"[izvor]\" in the note's words when the source goes, plain neighbours in one run", async () => {
    const state = mixed();
    const after = await applied(state, removeSourceTransaction(state, A));
    expect(citationCount(after.doc, A)).toBe(0);
    expect(notes(after)[0]).toEqual({ text: "Vidi [izvor] i", content: [run("Vidi [izvor] i "), cite(B)] });
    expect(after.doc.textContent).toBe("Tvrdnja[izvor]");
  });

  it("keep the marks of the words around them", async () => {
    const state = stateWith(note("Vidi", [run("Vidi ", ["italic"]), cite(A), cite(A)]));
    expect(notes(await applied(state, removeSourceTransaction(state, A)))).toEqual([
      { text: "Vidi [izvor][izvor]", content: [run("Vidi ", ["italic"]), run("[izvor][izvor]")] }]);
  });

  it("keep the source when the note has no room left for the words", () => {
    const long = "a".repeat(1996);
    expect(removeSourceTransaction(stateWith(note(long, [run(long), cite(A)])), A)).toBeNull();
  });
});
