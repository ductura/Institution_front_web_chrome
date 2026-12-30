// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";
import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensionsV4, createEditorExtensionsV5, NO_OBSERVATION, sourceOfChange,
  tiptapToCanonicalV4, tiptapToCanonicalV5, canonicalToTiptapV4 } from "@/editor";
import { studioParagraph } from "../../shared/studio-paragraph";
import { captureStudioTarget, insertStudio, preflightStudio, STUDIO_PREFIX } from "./studio-insert";
import type { StudioBlock } from "./studio-package";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4, createBrowserReplayStepsV5 } from "@/client/replay-record/replay-steps";
import { revisionZeroDocumentV4, REVISION_ZERO_V4_JCS, revisionZeroDocumentV5, REVISION_ZERO_V5_JCS } from "@/domain/document/revision-zero";
import { EvidenceRecorder, recordWithSource } from "@/editor";

const sheets: Editor[] = [];
const para = (text: string, level?: number) => ({
  type: level ? "heading" : "paragraph", ...(level ? { attrs: { level } } : {}), content: [{ type: "text", text }],
});
function sheet(v5 = false) {
  const editor = new Editor({
    element: document.createElement("div"), extensions: v5 ? createEditorExtensionsV5("") : createEditorExtensionsV4(""),
    content: { type: "doc", content: [para("Prvo", 2), para("LijevoDesno"), para("Dio", 3), para("Bilješka"), para("Drugo", 2), para("Kraj")] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  sheets.push(editor);
  return editor;
}
afterEach(() => { for (const editor of sheets.splice(0)) editor.destroy(); });

const png = { name: "slika.png", type: "image/png", bytes: new Uint8Array([0]) };
const blocks = (["text", "sketch", "ink", "model", "image", "code"] as const).map((kind, i): StudioBlock => ({
  id: "blk_" + String(i).repeat(32), title: "Obala", kind, hash: "a".repeat(64), history: null, fromVariant: null,
  exportedAt: "2026-12-01T10:00:00.000Z",
  data: kind === "text" ? { format: "ductura-tekst-1", paragraphs: [{ style: "h3", text: "Uvala" }, { style: "p", text: "More" }] }
    : kind === "code" ? { files: [{ name: "obala.py", body: "print('<script>')" }] } : {},
  assets: kind === "text" || kind === "code" ? [] : [png],
}));
const receipt = {
  importId: "55555555-5555-4555-8555-555555555555", packageHash: "e".repeat(64),
  acceptedIds: blocks.map((b) => b.id),
  attachments: Object.fromEntries(blocks.slice(1, 5).map((b, i) => [b.id, {
    attachmentId: "12345678-1234-4567-89ab-00000000000" + i, attachmentSha256: "b".repeat(64),
  }])),
};
const onlyText = blocks.slice(0, 1);
const textReceipt = { ...receipt, acceptedIds: [blocks[0]!.id] };

describe("Studio import", () => {
  for (const v5 of [false, true]) it("inserts list items and quotes as the paragraphs the server accepts in v" + (v5 ? 5 : 4), () => {
    const e = sheet(v5);
    const styled = [{ ...blocks[0]!, data: { format: "ductura-tekst-1", paragraphs: [
      { style: "li", text: "Prva" }, { style: "li", text: "Druga" }, { style: "blockquote", text: "Navod" }, { style: "p", text: "Red" }, { style: "code", text: "Nepoznato" }] } }];
    expect(insertStudio(e, captureStudioTarget(e), "end", styled, textReceipt).ok).toBe(true);
    const saved = (v5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(e.getJSON());
    if (!saved.ok) throw Error(JSON.stringify(saved.errors));
    expect(saved.doc.nodes.slice(-6).map((n) => n.type)).toEqual(Array(6).fill("paragraph"));
  });
  for (const v5 of [false, true]) it("persists six kinds, keeps source and undoes as one in v" + (v5 ? 5 : 4), () => {
    const e = sheet(v5);
    e.commands.setTextSelection(e.state.doc.firstChild!.nodeSize + 7);
    const target = captureStudioTarget(e), before = e.state.doc.textContent;
    const seen: Transaction[] = [];
    e.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
    expect(preflightStudio(e, target, "cursor", blocks)).toMatchObject({ ok: true, accepted: receipt.acceptedIds });
    expect(e.state.doc).toBe(target.doc);
    expect(insertStudio(e, target, "cursor", blocks, receipt).ok).toBe(true);
    expect(seen).toHaveLength(1);
    expect(originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION))).toBe("imported_file");
    const after = e.state.doc.textContent;
    expect(after).toContain("Lijevo" + STUDIO_PREFIX + blocks[0]!.exportedAt + " · " + blocks[0]!.id + "UvalaMore");
    expect(after).toContain("print('<script>')Desno");
    const saved = (v5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(e.getJSON());
    if (!saved.ok) throw Error(JSON.stringify(saved.errors));
    expect(saved.doc.nodes.filter((n) => n.type === "image" && n.attachmentId)).toHaveLength(4);
    expect(e.commands.undo()).toBe(true);
    expect(e.state.doc.textContent).toBe(before);
    expect(e.commands.redo()).toBe(true);
    expect(e.state.doc.textContent).toBe(after);
    const reopened = sheet(v5);
    reopened.commands.setContent(canonicalToTiptapV4(saved.doc));
    expect(preflightStudio(reopened, captureStudioTarget(reopened), "end", blocks))
      .toEqual({ ok: true, skipped: receipt.acceptedIds, accepted: [] });
  });

  it("chooses the end of the selected chapter including its nested sections", () => {
    const e = sheet(), target = captureStudioTarget(e);
    e.commands.focus("end");
    expect(insertStudio(e, target, target.options[1]!.id, onlyText, textReceipt).ok).toBe(true);
    expect(e.state.doc.textContent).toContain("BilješkaIz Studija");
    expect(e.state.doc.textContent).toContain("MoreDrugoKraj");
  });

  it("never replaces selected text or uses a cursor moved by the dialog", () => {
    const e = sheet();
    const pos = e.state.doc.firstChild!.nodeSize + 1;
    e.commands.setTextSelection({ from: pos, to: pos + 6 });
    const target = captureStudioTarget(e);
    e.commands.setTextSelection(1);
    expect(insertStudio(e, target, "cursor", onlyText, textReceipt).ok).toBe(true);
    expect(e.state.doc.textContent).toContain("LijevoIz Studija");
    expect(e.state.doc.textContent).toContain("MoreDesno");
  });

  it("normalizes the display timestamp without altering the package and blocks an oversized edit event", () => {
    const e = sheet();
    const block = { ...blocks[0]!, exportedAt: "2026-12-01T11:00:00+01:00" };
    const huge = { ...block, data: { paragraphs: [{style:"p", text:"x".repeat(2_097_152)}] } };
    expect(preflightStudio(e, captureStudioTarget(e), "end", [huge]).ok).toBe(false);
    expect(insertStudio(e, captureStudioTarget(e), "end", [block], textReceipt).ok).toBe(true);
    expect(e.state.doc.textContent).toContain("Iz Studija · 2026-12-01T10:00:00.000Z · ");
    expect(block.exportedAt).toBe("2026-12-01T11:00:00+01:00");
  });

  it("rejects a second marker inside a text payload before confirmation", () => {
    const e = sheet(), target = captureStudioTarget(e);
    const text = STUDIO_PREFIX + blocks[1]!.exportedAt + " · " + blocks[1]!.id;
    const forged = { ...blocks[0]!, data: { paragraphs: [{ style: "p", text }] } };
    expect(preflightStudio(e, target, "end", [forged]).ok).toBe(false);
    expect(insertStudio(e, target, "end", [forged], textReceipt).ok).toBe(false);
    expect(e.state.doc).toBe(target.doc);
  });

  it("does not partially insert on stale document, missing attachment, lock or invalid receipt", () => {
    const e = sheet(), target = captureStudioTarget(e);
    expect(insertStudio(e, target, "end", blocks, { ...receipt, attachments: {} }).ok).toBe(false);
    expect(insertStudio(e, target, "end", blocks, { ...receipt, acceptedIds: [] }).ok).toBe(false);
    expect(insertStudio(e, target, "end", blocks, { ...receipt, importId: "invalid" }).ok).toBe(false);
    expect(insertStudio(e, target, "end", blocks, { ...receipt, packageHash: "invalid" }).ok).toBe(false);
    expect(insertStudio(e, target, "end", onlyText, receipt).ok).toBe(false);
    e.setEditable(false);
    expect(insertStudio(e, target, "end", blocks, receipt).ok).toBe(false);
    e.setEditable(true);
    expect(e.state.doc).toBe(target.doc);
    e.commands.insertContent("Novo");
    const now = e.state.doc;
    expect(insertStudio(e, target, "end", blocks, receipt).ok).toBe(false);
    expect(e.state.doc).toBe(now);
  });
});

for (const version of [4, 5] as const) for (const option of ["cursor", "end", "afterImage", "middle", "imageLast", "nonemptyEnd", "afterHeading", "afterEmpty", "afterEmptyImage"]) it("replays mixed content in a real evidence segment v" + version + " at " + option, async () => {
  const editor = new Editor({ element: document.createElement("div"), extensions: version === 5 ? createEditorExtensionsV5("") : createEditorExtensionsV4(""),
    content: canonicalToTiptapV4(version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4()) });
  sheets.push(editor);
  const recorder = new EvidenceRecorder(undefined, version);
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    recordWithSource(recorder, [transaction, ...appendedTransactions], NO_OBSERVATION, Date.parse("2026-12-01T10:00:00Z"));
  });
  if (option === "afterHeading") {
    editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size, editor.schema.node("heading", {level: 2}, editor.schema.text("Odabir"))));
  }
  if (option === "afterEmpty") {
    editor.view.dispatch(editor.state.tr.insertText("ranije", 1));
    editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size, editor.schema.node("paragraph")));
  }
  if (option === "afterEmptyImage" || option === "afterImage") {
    editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size, editor.schema.node("image", { widthPercent: 100, landscape: false, align: "center" })));
    if (option === "afterEmptyImage") editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size, editor.schema.node("codeBlock")));
  }
  if (option === "middle" || option === "nonemptyEnd") {
    editor.view.dispatch(editor.state.tr.insertText("LijevoDesno", 1));
    editor.commands.setTextSelection(7);
  }
  const result = insertStudio(editor, captureStudioTarget(editor), option === "middle" || option === "cursor" ? "cursor" : "end",
    option === "imageLast" ? [blocks[1]!] : blocks,
    option === "imageLast" ? { ...receipt, acceptedIds: [blocks[1]!.id] } : receipt);
  expect(result.ok).toBe(true);
  expect(editor.commands.undo()).toBe(true);
  expect(editor.commands.redo()).toBe(true);
  recorder.close();
  const built = await recorder.takeSegment({
    documentId: "rad-v4", sessionId: "sesija-v4", segmentId: "segment-v4", evidenceProfileId: "standard-v1",
    sequenceFrom: 1, predecessorSegmentHash: null,
  });
  expect(recorder.intact).toBe(true);
  expect(recorder.pendingEvents).toBe(0);
  if (!built) throw Error("missing recorded import");
  const bound = built.segment.events.filter((event) => event.source === "import");
  expect(bound).toHaveLength(1);
  expect(bound[0]).toMatchObject({ importId: receipt.importId, importManifestSha256: receipt.packageHash });
  const player = await buildReplayPlayer({ startDocument: version === 5 ? REVISION_ZERO_V5_JCS : REVISION_ZERO_V4_JCS, segments: [new TextDecoder().decode(built.bytes)],
    head: { segmentCount: 1, segmentHash: built.sha256 }, resumeDocuments: {} }, version === 5 ? createBrowserReplayStepsV5() : createBrowserReplayStepsV4());
  if (!player.ok) throw Error(player.reason);
  expect(player.documentAt(player.total)).toEqual(editor.getJSON());
  // The initial insertion and the redo both produce one insert; node-ID steps do not.
  expect(player.entries.filter((e) => e.entry === "change" && e.change.studio === "insert")).toHaveLength(2);
});

it.each([4, 5] as const)("separates a new Studio paragraph from an edit after the entire v%s event", async version => {
  const editor = new Editor({ element: document.createElement("div"), extensions: version === 5 ? createEditorExtensionsV5("") : createEditorExtensionsV4(""),
    content: canonicalToTiptapV4(version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4()) });
  sheets.push(editor);
  const old = editor.state.doc.firstChild!.attrs.nodeId;
  const recorder = new EvidenceRecorder(undefined, version);
  let editing = false;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    recordWithSource(recorder, [transaction, ...appendedTransactions],
      editing ? { ...NO_OBSERVATION, keyedInput: true } : NO_OBSERVATION, editing ? 2000 : 0);
  });
  expect(insertStudio(editor, captureStudioTarget(editor), "end", blocks, receipt).ok).toBe(true);
  let id = "", at = 0;
  editor.state.doc.forEach((node, offset) => {
    if (node.textContent === "More") { id = node.attrs.nodeId; at = offset + 2; }
  });
  expect(id).not.toBe("");
  editing = true;
  editor.view.dispatch(editor.state.tr.insertText("D", at));
  recorder.close();
  const built = await recorder.takeSegment({
    documentId: "rad", sessionId: "sesija", segmentId: "odsjek", evidenceProfileId: "standard-v1",
    sequenceFrom: 1, predecessorSegmentHash: null,
  });
  if (!built) throw Error("missing recorded import");
  const player = await buildReplayPlayer({ startDocument: version === 5 ? REVISION_ZERO_V5_JCS : REVISION_ZERO_V4_JCS,
    segments: [new TextDecoder().decode(built.bytes)], head: { segmentCount: 1, segmentHash: built.sha256 }, resumeDocuments: {} },
  version === 5 ? createBrowserReplayStepsV5() : createBrowserReplayStepsV4());
  if (!player.ok) throw Error(player.reason);
  expect(studioParagraph(player, old)).toBeNull();
  const [start, later] = player.paragraphHistory(id);
  expect(start).toMatchObject({ entry: "change", source: "import", studio: "continuation", after: "More" });
  expect(later).toMatchObject({ entry: "change", source: "editor", before: "More", after: "MDore" });
  if (start?.entry !== "change" || later?.entry !== "change") throw Error("missing history");
  expect(studioParagraph(player, id)).toEqual({ origin: start.index, edit: { index: later.index, anotherImport: false } });
});
