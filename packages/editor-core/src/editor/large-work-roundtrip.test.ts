// DUCTURA_LARGE_WORK=1 pnpm exec vitest run src/editor/large-work-roundtrip.test.ts --maxWorkers=1 --reporter=verbose --silent=false
// One small round trip runs in normal CI. The extended run reports measurements, never a new timing gate.
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";

import { documentWordCountV4, normalizeDocumentV4 } from "../document/document/consumers-v4";
import { FIXTURE_V4, nid } from "../document/document/fixture-v4";
import { REVISION_ZERO_V5_SHA256 } from "../document/document/revision-zero";
import type { CanonicalDocumentV5, InlineNodeV4 } from "../document/document/schema";
import { canonicalizeJcs, jcsUtf8Bytes } from "../document/forensics/jcs";
import { verifyWorkOpening, v5Of } from "../serverSync/work-opening";
import { DOC, journalKit, PROFILE, sha256, UTC } from "../sync/runner/evidence-test-kit";
import { EvidenceRecorder, changeOf } from "./capture";
import { ChapterNumbers } from "./chapter-numbers";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { replaceWithStoredDocumentV4 } from "./identity";
import { tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

function thesis(words: number): CanonicalDocumentV5 {
  // Includes a table, image metadata, cover, formatted runs, box, formula, code and page break.
  const doc: CanonicalDocumentV5 = { ...structuredClone(FIXTURE_V4), schemaVersion: 5 };
  const id = (n: number) => nid("bbbbbbbb-bbbb-4bbb-8bbb-" + String(n).padStart(12, "0"));
  let left = words - documentWordCountV4(doc);
  for (let i = 1; left > 0; i++) {
    const n = Math.min(30, left);
    const children: InlineNodeV4[] = [{ type: "text", text: "Primjer", marks: ["bold", "strike"] }];
    if (n > 1) children.push({ type: "text", text: " rada".repeat(n - 1), marks: [] });
    if (i % 20 === 1) children.push({ type: "footnote", text: "Bilješka." }, { type: "crossReference", targetId: doc.nodes[0].id });
    doc.nodes.push({ type: "paragraph", id: id(i), align: "justify", indent: 1, children });
    left -= n;
  }
  return doc;
}

const kit = journalKit("c");
afterEach(kit.cleanup);
async function sample(doc: CanonicalDocumentV5) {
  const bytes = jcsUtf8Bytes(doc);
  const opened = {
    documentId: DOC, document: bytes, documentHash: sha256(bytes), currentRevision: 1,
    lastSequenceTo: 1, headSegmentHash: "ab".repeat(32), evidenceProfileId: PROFILE,
  };
  const journal = kit.open();
  const start = performance.now();
  const work = await verifyWorkOpening(DOC, opened, { documentId: DOC, sha256: REVISION_ZERO_V5_SHA256 });
  if (!work) throw new Error("Unverified synthetic snapshot");
  const source = v5Of(work);
  if (!source) throw new Error("Missing v5 document");
  await journal.startEvidence(DOC, opened, UTC, work);
  const editor = new Editor({
    element: null, content: { type: "doc", content: [{ type: "paragraph" }] },
    extensions: [...createEditorExtensionsV5(), ChapterNumbers], enableCoreExtensions: V4_CORE_EXTENSIONS,
  });
  try {
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    if (!replaceWithStoredDocumentV4(editor.view, source).ok) throw new Error("Stored content refused");
    const openMs = performance.now() - start;
    const before = tiptapToCanonicalV5(editor.getJSON());
    if (!before.ok || canonicalizeJcs(before.doc) !== canonicalizeJcs(doc)) throw new Error("Opening changed content");

    const normalStart = performance.now();
    const normalized = normalizeDocumentV4(source);
    const normalizeMs = performance.now() - normalStart;
    if (canonicalizeJcs(normalized) !== canonicalizeJcs(doc)) throw new Error("Normalization changed content");
    const recorder = new EvidenceRecorder(undefined, 5);
    const edit = editor.state.tr.insertText("Novi ", 1);
    const saveStart = performance.now();
    editor.view.dispatch(edit);
    recorder.record(changeOf([edit], "editor", Date.parse(UTC)));
    recorder.close();
    const projectionStart = performance.now();
    const next = tiptapToCanonicalV5(editor.getJSON());
    if (!next.ok) throw new Error("Projection rejected");
    const projectionMs = performance.now() - projectionStart;
    const segment = await recorder.takeSegment({
      documentId: DOC, sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
      evidenceProfileId: PROFILE, sequenceFrom: 2, predecessorSegmentHash: opened.headSegmentHash,
    });
    if (!segment) throw new Error("Missing recorded edit");
    const writeStart = performance.now();
    await journal.saveSegment(DOC, segment, UTC, 0, work);
    const saved = performance.now();
    const read = await journal.readEvidence(DOC, work);
    const readMs = performance.now() - saved;
    expect(read.pending).toHaveLength(1);
    const expected = structuredClone(doc);
    if (expected.nodes[0].type !== "heading" || expected.nodes[0].children[0].type !== "text") throw new Error("Missing heading");
    expected.nodes[0].children[0].text = "Novi " + expected.nodes[0].children[0].text;
    const content = canonicalizeJcs(expected);
    if (canonicalizeJcs(next.doc) !== content || canonicalizeJcs(read.snapshot?.document) !== content) {
      throw new Error("Displayed or stored content differs from the original plus one edit");
    }
    expect(documentWordCountV4(next.doc)).toBe(documentWordCountV4(doc) + 1);
    return { openMs, normalizeMs, projectionMs, writeMs: saved - writeStart, saveMs: saved - saveStart,
      readMs, heapMiB: process.memoryUsage().heapUsed / 1048576 };
  } finally {
    editor.destroy();
    await kit.cleanup();
  }
}

const large = process.env.DUCTURA_LARGE_WORK === "1";
it.each(large ? [15000, 30000, 50000, 100000] : [300])("keeps all %i words and one journalled edit", async (words) => {
  const doc = thesis(words);
  expect(documentWordCountV4(doc)).toBe(words);
  const warmup = await sample(doc);
  if (!large) return;
  const samples: (typeof warmup)[] = [];
  for (let i = 0; i < 5; i++) samples.push(await sample(doc));
  const median = Object.fromEntries((Object.keys(warmup) as (keyof typeof warmup)[]).map((key) =>
    [key, Number(samples.map(row => row[key]).sort((a, b) => a - b)[2].toFixed(2))]));
  console.log("editor-v5", JSON.stringify({ words, bytes: jcsUtf8Bytes(doc).length, median, samples }));
}, large ? 180000 : 15000);
