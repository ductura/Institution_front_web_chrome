// @vitest-environment happy-dom
import { createHash } from "node:crypto";
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import vectors from "../document/document/hard-break-v5.vectors.json";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { deriveChapters } from "../document/document/chapters";
import type { CanonicalDocumentV5 } from "../document/document/schema";
import { textBlocksOf } from "../document/document/text-blocks";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { headingOutline } from "./outline";
import { createEditorExtensionsV5 } from "./schema";

// §2.23: a new line inside a block. The vectors are the server's; all content is invented.

const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const text = (value: string, marks: string[] = []) => ({ type: "text", text: value, marks });
const br = { type: "hardBreak" };
const docOf = (nodes: unknown[]) => ({ schemaVersion: 5, sources: [], nodes });

function open(value: unknown) {
  const checked = validateDocumentV5(value);
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  return new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(checked.doc) as object });
}
const saved = (editor: Editor) => {
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.doc;
};
const press = (editor: Editor, key: string, init: KeyboardEventInit = {}) =>
  editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, new KeyboardEvent("keydown", { key, ...init }))) === true;
/** Position of the text offset `at` in block number `index`. */
function caret(editor: Editor, index: number, at: number) {
  let pos = 0;
  editor.state.doc.forEach((_node, offset, i) => { if (i === index) pos = offset + 1 + at; });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)));
  return pos;
}

describe("vectors of §2.23", () => {
  it.each(vectors.documentsV5)("$name opens and saves byte for byte", (vector) => {
    const editor = open(vector.value);
    try {
      const canonical = canonicalizeJcs(saved(editor) as unknown as JcsJsonValue);
      expect(Buffer.from(canonical, "utf8").toString("hex")).toBe(vector.utf8Hex);
      expect(createHash("sha256").update(canonical, "utf8").digest("hex")).toBe(vector.sha256);
    } finally { editor.destroy(); }
  });

  it.each([...vectors.rejectedDocumentsV5, ...vectors.rejectedAsV4])("$name is refused as the server refuses it", (vector) => {
    const checked = (vector.value.schemaVersion === 4 ? validateDocumentV4 : validateDocumentV5)(vector.value);
    expect(checked.ok ? [] : checked.errors.map(({ path, code }) => [path, code])).toEqual(vector.errors);
  });
});

/** Records what the editor does; the returned function closes the segment and replays it. */
function record(editor: Editor) {
  const recorder = new EvidenceRecorder(undefined, 5);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", at += 1000));
  });
  return async (start: unknown) => {
    recorder.close();
    const built = (await recorder.takeSegment({ documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena",
      segmentId: "segment-izmisljeni", evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
    const replayed = await replayEvidenceSegmentsV2(start as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
    const written = canonicalizeJcs(built.segment as unknown as JcsJsonValue);
    return { built, written, replayed, document: new TextDecoder().decode(built.document) };
  };
}

describe("Shift+Enter in a v5 work", () => {
  const start = () => docOf([
    { type: "heading", id: id(1), level: 1, children: [text("Naslovdrugi")] },
    { type: "paragraph", id: id(2), children: [text("Prvidrugi", ["bold"])] },
    { type: "codeBlock", id: id(3), children: [text("a = 1")] },
  ]);

  it("puts a new line inside the block, in code a newline, and the record replays it", async () => {
    const editor = open(start());
    const recorded = record(editor);
    try {
      for (const [index, at] of [[0, 6], [1, 4], [2, 5]] as const) {
        caret(editor, index, at);
        expect(press(editor, "Enter", { shiftKey: true })).toBe(true);
      }
      // Bold over the whole paragraph leaves nothing written on the break.
      const from = caret(editor, 1, 0);
      const bold = editor.state.schema.marks.bold!;
      editor.view.dispatch(editor.state.tr.removeMark(from, from + 10, bold));
      editor.view.dispatch(editor.state.tr.addMark(from, from + 10, bold.create()));
      const after = saved(editor);
      expect(after.nodes.map((node) => "children" in node && node.children)).toEqual([
        [text("Naslov"), br, text("drugi")],
        [text("Prvi", ["bold"]), br, text("drugi", ["bold"])],
        [text("a = 1\n")],
      ]);
      const { built, written, replayed, document } = await recorded(start());
      expect(written).toContain('{"type":"hardBreak"}');
      expect(replayed).toEqual({ ok: true, canonicalDocument: document, documentSha256: built.segment.finalDocumentHash });
      expect(JSON.parse(document)).toEqual(after);
    } finally { editor.destroy(); }
  });

  it("deletes a break with its hash", async () => {
    const value = () => docOf([{ type: "paragraph", id: id(1), children: [text("a"), br, text("b")] }]);
    const editor = open(value());
    const recorded = record(editor);
    try {
      editor.view.dispatch(editor.state.tr.delete(2, 3));
      const { written, replayed } = await recorded(value());
      expect(written).toContain(createHash("sha256").update('{"content":[{"type":"hardBreak"}]}', "utf8").digest("hex"));
      expect(replayed.ok).toBe(true);
    } finally { editor.destroy(); }
  });
});

describe("what reads the text of a v5 work", () => {
  const value = docOf([
    { type: "heading", id: id(1), level: 1, children: [text("Prvi"), br, text("naslov")] },
    { type: "paragraph", id: id(2), children: [text("jedan"), br, text("dva")] },
  ]) as unknown as CanonicalDocumentV5;

  it("reads a break as a newline, and in a chapter title as a space", () => {
    expect(textBlocksOf(value as never).map((block) => block.text)).toEqual(["Prvi\nnaslov", "jedan\ndva"]);
    expect(deriveChapters(value as never).chapters.map((chapter) => chapter.title)).toEqual(["Prvi naslov"]);
    const editor = open(value);
    try {
      expect(editor.state.doc.child(1).textContent).toBe("jedan\ndva");
      expect(headingOutline(editor.state.doc)[0]!.text).toBe("Prvi naslov");
    } finally { editor.destroy(); }
  });
});
