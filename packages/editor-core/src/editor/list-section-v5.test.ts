// @vitest-environment happy-dom
import { createHash } from "node:crypto";
import { Editor } from "@tiptap/core";
import { DOMParser, DOMSerializer } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { REVISION_ZERO_V5_JCS, REVISION_ZERO_V5_SHA256, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import vectors from "../document/document/list-section-v5.vectors.json";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { removedRangeSha256WebCrypto } from "../document/forensics/replay/edit-steps-v1-browser-replayer";
import { removedRangeCanonical } from "../document/forensics/replay/edit-steps-v1-rules";
import { createBrowserAcademicReplayer, olderRemovedRangeForms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { verifyWorkOpening } from "../serverSync/work-opening";
import { EvidenceRecorder, changeOf } from "./capture";
import { listItemEnterV5 } from "./extensions-v5";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

// §2.19 to §2.22: term and description, section, marker and checked item. The
// vectors are computed with the server's own code; all content is invented.

const documentId = "rad-izmisljeni";
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const text = (value: string) => [{ type: "text", text: value, marks: [] }];
const docOf = (nodes: unknown[]) => ({ schemaVersion: 5, sources: [], nodes });
const section = { footers: {}, orientation: "landscape", gutter: 0 };

function open(value: unknown = revisionZeroDocumentV5()) {
  const checked = validateDocumentV5(value);
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: canonicalToTiptapV5(checked.doc) as object });
  return editor;
}
const saved = (editor: Editor) => {
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.doc;
};
/** The key as the browser gives it to the view, so every keymap has its say. */
const press = (editor: Editor, key: string) =>
  editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, new KeyboardEvent("keydown", { key }))) === true;
/** Position of the text offset `at` in block number `index`; `at` of -1 is its end. */
function caret(editor: Editor, index: number, at = -1) {
  let pos = 0;
  editor.state.doc.forEach((node, offset, i) => { if (i === index) pos = offset + 1 + (at < 0 ? node.content.size : at); });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)));
  return pos;
}

describe("vectors of §2.19 to §2.22", () => {
  it.each(vectors.documentsV5)("$name opens, survives an edit of a neighbour and saves byte for byte", (vector) => {
    const editor = open(vector.value);
    try {
      const canonical = canonicalizeJcs(saved(editor) as unknown as JcsJsonValue);
      expect(sha(canonical)).toBe(vector.sha256);
      expect(Buffer.from(canonical, "utf8").toString("hex")).toBe(vector.utf8Hex);
      editor.view.dispatch(editor.state.tr.insertText("Novo ", caret(editor, editor.state.doc.childCount - 1, 0)));
      const after = saved(editor).nodes;
      expect(after.slice(0, -1)).toEqual(vector.value.nodes.slice(0, -1));
      expect({ ...after.at(-1), children: null }).toEqual({ ...vector.value.nodes.at(-1), children: null });
    } finally { editor.destroy(); }
  });

  it.each(vectors.documentsV5)("$name keeps every field through copy and paste", (vector) => {
    const editor = open(vector.value);
    try {
      const { schema, doc } = editor.state;
      const box = document.createElement("div");
      box.append(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
      const fields = (nodes: typeof doc) => nodes.content.content.map(({ attrs }) =>
        ({ definition: attrs.definition, section: attrs.section, marker: attrs.marker, checked: attrs.checked }));
      expect(fields(DOMParser.fromSchema(schema).parse(box))).toEqual(fields(doc));
    } finally { editor.destroy(); }
  });

  it.each(vectors.rejectedDocumentsV5)("refuses $name with the server's codes", (vector) => {
    const result = validateDocumentV5(vector.value);
    expect(result.ok ? [] : result.errors.map((error) => [error.path, error.code])).toEqual(vector.errors);
  });

  it.each(vectors.rejectedAsV4)("refuses $name, v4 does not know the fields", (vector) => {
    const result = validateDocumentV4(vector.value);
    expect(result.ok ? [] : result.errors.map((error) => [error.path, error.code])).toEqual(vector.errors);
  });

  it("hashes removed ranges as the server, also the forms of a client without the fields", async () => {
    const replayer = createBrowserAcademicReplayer(5);
    const byName = new Map<string, unknown>([...vectors.documentsV5, vectors.absent].map((v) => [v.name, v.value]));
    expect(vectors.removedRanges.length).toBeGreaterThan(20);
    for (const range of vectors.removedRanges) {
      const document = await replayer.load(byName.get(range.document) as JcsJsonValue);
      expect(await removedRangeSha256WebCrypto(document, range.from, range.to)).toBe(range.sha256);
      const older = [...olderRemovedRangeForms(removedRangeCanonical(document, range.from, range.to))].map(sha);
      expect(older).toEqual(expect.arrayContaining(range.older));
    }
  });
});

describe("editing with the fields", () => {
  it("carries the marker to the next item, which is not checked yet", () => {
    const editor = open(docOf([{ type: "bulletItem", id: id(1), marker: "✓", checked: true, children: text("Gotovo") }]));
    try {
      caret(editor, 0);
      expect(listItemEnterV5(editor)).toBe(true);
      editor.view.dispatch(editor.state.tr.insertText("Iduće"));
      expect(saved(editor).nodes).toMatchObject([{ marker: "✓", checked: true }, { marker: "✓", checked: false }]);
    } finally { editor.destroy(); }
  });

  it("splits and joins a term, and never doubles a section", () => {
    const editor = open(docOf([
      { type: "heading", id: id(1), level: 1, section, children: text("Predgovor") },
      { type: "paragraph", id: id(2), definition: "term", children: text("Kompost") },
    ]));
    try {
      caret(editor, 1, 3);
      expect(press(editor, "Enter")).toBe(true);
      expect(saved(editor).nodes.slice(1)).toMatchObject([{ definition: "term" }, { definition: "term" }]);
      editor.view.dispatch(editor.state.tr.join(editor.state.selection.from - 1));
      expect(saved(editor).nodes[1]).toMatchObject({ definition: "term", children: text("Kompost") });
      caret(editor, 0, 4);
      expect(press(editor, "Enter")).toBe(true);
      expect(saved(editor).nodes.map((node) => (node as { section?: unknown }).section)).toEqual([section, undefined, undefined]);
      editor.view.dispatch(editor.state.tr.join(editor.state.selection.from - 1));
      expect(saved(editor).nodes[0]).toMatchObject({ section, children: text("Predgovor") });
    } finally { editor.destroy(); }
  });

  it("records and replays fields, Enter, a delete across blocks and undo", async () => {
    const editor = open();
    const recorder = new EvidenceRecorder(undefined, 5);
    let at = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", at += 1000));
    });
    const set = (attrs: object) => editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...editor.state.doc.child(0).attrs, ...attrs }));
    editor.view.dispatch(editor.state.tr.insertText("Kompost", 1));
    set({ definition: "term" });
    editor.view.dispatch(editor.state.tr.setNodeMarkup(0, editor.schema.nodes.bulletItem, { ...editor.state.doc.child(0).attrs, marker: "–", checked: true }));
    caret(editor, 0);
    expect(listItemEnterV5(editor)).toBe(true);
    editor.view.dispatch(editor.state.tr.insertText("Drugo"));
    editor.view.dispatch(editor.state.tr.delete(3, editor.state.doc.content.size - 3));
    expect(editor.commands.undo()).toBe(true);
    recorder.close();
    const built = (await recorder.takeSegment({ documentId, sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
      evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
    const replayed = await replayEvidenceSegmentsV2(revisionZeroDocumentV5() as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
    const final = saved(editor);
    editor.destroy();
    expect(replayed).toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
    expect(JSON.parse(new TextDecoder().decode(built.document))).toEqual(final);
    expect(final.nodes).toMatchObject([{ marker: "–", checked: true }, { marker: "–", checked: false }]);
  });

  it("does not open a work with a field this client does not know", async () => {
    // What an older client does with these fields: it refuses the work whole.
    const opening = (value: unknown) => {
      const jcs = canonicalizeJcs(value as JcsJsonValue);
      return verifyWorkOpening(documentId, { documentId, currentRevision: 1, documentHash: sha(jcs),
        document: new TextEncoder().encode(jcs), headSegmentHash: "a".repeat(64), lastSequenceTo: 1,
        evidenceProfileId: "profil-izmisljeni" }, { documentId, sha256: REVISION_ZERO_V5_SHA256 });
    };
    const block = { type: "paragraph", id: id(1), definition: "term", children: text("Kompost") };
    expect(sha(REVISION_ZERO_V5_JCS)).toBe(REVISION_ZERO_V5_SHA256);
    expect(await opening(docOf([block]))).not.toBeNull();
    expect(await opening(docOf([{ ...block, futureField: 1 }]))).toBeNull();
  });
});
