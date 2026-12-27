// @vitest-environment jsdom
// ED-POB-37: a pasted passage with a citation is recorded as a paste and all its text has an origin. Invented text and ids only.
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../packages/editor-core/src/editor/extensions-v4";
import { EvidenceRecorder } from "../../../../packages/editor-core/src/editor/capture";
import { createEditorExtensionsV4 } from "../../../../packages/editor-core/src/editor/schema";
import { asFieldText, NO_OBSERVATION, recordWithSource } from "../../../../packages/editor-core/src/editor/source";
import { originOfChange, OriginTracker } from "./origin-tracker";

const BLOCK = "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa";
const KNOWN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DOCUMENT = "11111111-1111-4111-8111-111111111111";
const source = { id: KNOWN, type: "book", authors: [{ kind: "organization", name: "Alfa" }], year: 2020, title: "Ogledni naslov", place: "Ogledni grad", publisher: "Ogledni nakladnik" };

it.each([
  ["a source the work does not list", OTHER, "Tekst (Beta, 1973) dalje"],
  ["a listed source", KNOWN, "Tekst  dalje"],
])("a passage pasted with a citation of %s is a paste, with a range over all its text", async (_name, cited, text) => {
  const editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", attrs: { sources: [source] }, content: [{ type: "paragraph", attrs: { nodeId: BLOCK }, content: [{ type: "text", text: "Uvod " }] }] },
  });
  const tracker = new OriginTracker();
  const recorder = new EvidenceRecorder(undefined, 4);
  const seen = { ...NO_OBSERVATION, clipboard: "paste", pasted: { kind: "ductura-document", refId: DOCUMENT } } as Parameters<typeof recordWithSource>[2];
  editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) tracker.apply(all, originOfChange(all, recordWithSource(recorder, all, seen, 1000)), undoDepth(editor.state));
  });
  editor.commands.setTextSelection(6);
  editor.view.pasteHTML(`<p data-pm-slice="1 1 []">Tekst <span data-citation="" data-source-id="${cited}">(Beta, 1973)</span> dalje</p>`, new Event("paste") as ClipboardEvent);

  const block = editor.state.doc.firstChild!;
  expect(block.textContent).toBe(`Uvod ${text}`);
  expect(tracker.segmentsFor(new Map([[BLOCK, block.textContent]]))).toEqual([
    expect.objectContaining({ blockId: BLOCK, start: 5, end: 5 + text.length, kind: "pasted_unknown" }),
  ]);
  recorder.close();
  const segment = await recorder.takeSegment({ documentId: DOCUMENT, sessionId: "s", segmentId: "g", evidenceProfileId: "p", sequenceFrom: 1, predecessorSegmentHash: null });
  const { events } = JSON.parse(new TextDecoder().decode(segment!.bytes)) as { events: { source: string; steps: unknown[] }[] };
  expect(events).toHaveLength(1);
  expect(events[0]!.source).toBe("paste");
  if (cited === OTHER) expect(events[0]!.steps).toMatchObject([{ slice: { content: [{ type: "text", text }] } }]);
  editor.destroy();
});

it("a footnote pasted whole in its field is a paste, and gives the text of the sheet no pasted range", () => {
  const editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: BLOCK }, content: [{ type: "text", text: "Uvod u temu" }] }] },
  });
  const tracker = new OriginTracker();
  const recorder = new EvidenceRecorder(undefined, 4);
  const sources: unknown[] = [];
  editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    const source = recordWithSource(recorder, all, NO_OBSERVATION, 1000);
    sources.push(source);
    tracker.apply(all, originOfChange(all, source), undoDepth(editor.state));
  });
  const note = editor.schema.nodes.footnote!.create({ text: "Ogledna napomena iz knjige." });
  editor.view.dispatch(asFieldText(editor.state.tr.insert(5, note), { source: "paste", paste: { kind: "external", external: "web" } }));
  expect(sources).toEqual(["paste"]);
  expect(tracker.segmentsFor(new Map([[BLOCK, editor.state.doc.firstChild!.textContent]])).filter((range) => range.kind.startsWith("pasted"))).toEqual([]);
  editor.destroy();
});
