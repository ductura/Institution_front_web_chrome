// @vitest-environment jsdom
// ED-POB-132 beside v5 §2.23: a field and a line break, both inline atoms, stand side by side and make the whole way
// there and back: document, editor, steps and replay. Synthetic examples only.
import { Editor } from "@tiptap/core";
import { closeHistory, undo } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { expect, it } from "vitest";
import { revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { validateDocumentV5 } from "../document/document/validate-v4";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const br = { type: "hardBreak" };
const field = (name: string) => ({ type: "field", field: name });

const open = (content: unknown) => {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: content as object });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
};
const saved = (editor: Editor) => {
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.doc;
};

it("opens and saves a field next to a line break, in a paragraph and in a title", () => {
  const nodes = [
    { type: "heading", id: id(1), level: 1, children: [text("Naslov"), br, field("date")] },
    { type: "paragraph", id: id(2), children: [field("chapter"), br, field("pageCount"), text(" i "), br, field("wordCount")] },
  ];
  const checked = validateDocumentV5({ schemaVersion: 5, nodes, sources: [] });
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  const editor = open(canonicalToTiptapV5(checked.doc));
  try {
    expect(saved(editor).nodes).toEqual(nodes);
  } finally { editor.destroy(); }
});

it("records and replays both put side by side, removed and undone", async () => {
  const zero = revisionZeroDocumentV5();
  const editor = open(canonicalToTiptapV5(zero));
  const recorder = new EvidenceRecorder(undefined, 5);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", (at += 1000)));
  });
  const { field: fieldType, hardBreak } = editor.schema.nodes;
  editor.view.dispatch(editor.state.tr.insert(1, [fieldType!.create({ field: "date" }), hardBreak!.create(), fieldType!.create({ field: "chapter" })]));
  editor.view.dispatch(closeHistory(editor.state.tr).delete(1, 3));
  undo(editor.state, editor.view.dispatch);
  const document = saved(editor);
  expect(document.nodes[0]).toMatchObject({ children: [field("date"), br, field("chapter")] });
  recorder.close();
  const built = (await recorder.takeSegment({ documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
    evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
  const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
  expect(replayed).toMatchObject({ ok: true, canonicalDocument: canonicalizeJcs(document as unknown as JcsJsonValue) });
  editor.destroy();
});
