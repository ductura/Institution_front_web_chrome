// @vitest-environment node
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice } from "@tiptap/pm/model";
import { NodeSelection, Selection, TextSelection, type Transaction } from "@tiptap/pm/state";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5 } from "../document/document/edit-step";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

/**
 * EVID-UMETANJE-BLOKA: an atom block put into the work with the editor's own commands is recorded and replays, in v4
 * and v5, wherever the caret is, and so do typing after it, Undo and Redo. Synthetic text only.
 */

const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};
type Version = 4 | 5;
type Written = { stepType: string; from?: number; to?: number; removedSha256?: string; slice?: { content: { type: string }[] } };

function open(version: Version) {
  const zero = version === 4 ? revisionZeroDocumentV4() : revisionZeroDocumentV5();
  const editor = new Editor({
    element: null,
    extensions: version === 4 ? createEditorExtensionsV4() : createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: version === 4 ? canonicalToTiptapV4(zero as never) : canonicalToTiptapV5(zero as never),
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, version);
  let at = 0;
  let changes = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    recorder.record(changeOf(all, "editor", at));
    // A change that leaves the document as it was is no event.
    if (!all[0]!.before.eq(all.at(-1)!.doc)) changes += 1;
    at += 1000;
  });
  return {
    editor,
    type: (text: string) => editor.view.dispatch(editor.state.tr.insertText(text)),
    caret: (from: number, to = from) => editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to))),
    pause: () => editor.view.dispatch(closeHistory(editor.state.tr)),
    kinds: () => editor.state.doc.content.content.map((node) => (node.textContent ? `${node.type.name}:${node.textContent}` : node.type.name)),
    /** Every change is an event, the payload is canonical and the chain replays to the editor's own document. */
    async replays() {
      recorder.close();
      const built = await recorder.takeSegment(context);
      expect({ events: built?.eventCount, intact: recorder.intact }).toEqual({ events: changes, intact: true });
      const format = version === 4 ? EDIT_STEP_FORMAT_V4 : EDIT_STEP_FORMAT_V5;
      expect(await verifyCanonicalEvidencePayloadV2(built!.bytes, format)).toMatchObject({ ok: true });
      const canonicalDocument = new TextDecoder().decode(built!.document);
      expect(await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built!.segment], createBrowserAcademicReplayer(version)))
        .toEqual({ ok: true, canonicalDocument, documentSha256: built!.segment.finalDocumentHash });
      const held = (version === 4 ? tiptapToCanonicalV4 : tiptapToCanonicalV5)(editor.getJSON());
      expect(held.ok && held.doc).toEqual(JSON.parse(canonicalDocument));
      return built!.segment.events.map((event) => event.steps as unknown as Written[]);
    },
  };
}
type Sheet = ReturnType<typeof open>;

const BLOCKS: Record<string, (editor: Editor) => boolean> = {
  image: (editor) => editor.commands.insertImage({ title: "Ogledna slika" }),
  table: (editor) => editor.commands.insertTable({ rows: [["a", "b"], ["c", ""]] }),
  pageBreak: (editor) => editor.commands.insertPageBreak(),
  formula: (editor) => editor.commands.insertFormula("x^{2}"),
};
const two = (sheet: Sheet) => { sheet.type("Prvi"); sheet.editor.commands.splitBlock(); sheet.type("Drugi"); };

/** Where the caret is, and what the document holds after the block `B` went in. */
const PLACES: Record<string, { at: (sheet: Sheet) => void; after: string[] }> = {
  "an empty document": { at: () => undefined, after: ["B", "paragraph"] },
  "the end of a paragraph": { at: ({ type }) => type("Prvi drugi"), after: ["paragraph:Prvi drugi", "B", "paragraph"] },
  "the middle of a paragraph": { at: ({ type, caret }) => { type("Prvi drugi"); caret(5); }, after: ["paragraph:Prvi", "B", "paragraph: drugi"] },
  "the last empty line": { at: ({ type, editor }) => { type("Prvi"); editor.commands.splitBlock(); }, after: ["paragraph:Prvi", "B", "paragraph"] },
  "the start of a paragraph": { at: ({ type, caret }) => { type("Prvi"); caret(1); }, after: ["B", "paragraph:Prvi"] },
  "the end of a paragraph before another": { at: (sheet) => { two(sheet); sheet.caret(5); }, after: ["paragraph:Prvi", "B", "paragraph:Drugi"] },
  "the start of a later paragraph": { at: (sheet) => { two(sheet); sheet.caret(7); }, after: ["paragraph:Prvi", "B", "paragraph:Drugi"] },
  "the end of a heading": { at: ({ type, editor }) => { type("Naslov"); editor.commands.setNode("heading", { level: 2 }); }, after: ["heading:Naslov", "B", "paragraph"] },
  "a whole selected document": { at: (sheet) => { two(sheet); sheet.editor.commands.selectAll(); }, after: ["B", "paragraph"] },
  "the line behind another block": { at: ({ editor }) => { editor.commands.insertTable({ rows: [["1"]] }); }, after: ["table", "B", "paragraph"] },
  "the middle of a box": { at: ({ type, caret, editor }) => { type("Prvi drugi"); editor.commands.wrapBox("theorem"); caret(6); }, after: ["box:Prvi", "B", "box: drugi"] },
  "the end of a box": { at: ({ type, editor }) => { type("Prvi"); editor.commands.wrapBox("theorem"); }, after: ["box:Prvi", "B", "paragraph"] },
};

describe.each([4, 5] as const)("a block put into a v%i work", (version) => {
  describe.each(Object.keys(BLOCKS))("%s", (block) => {
    it.each(Object.keys(PLACES))("at %s, then typing, Undo and Redo", async (place) => {
      const sheet = open(version);
      const { at, after } = PLACES[place]!;
      at(sheet);
      sheet.pause();
      const before = sheet.kinds();
      expect(BLOCKS[block]!(sheet.editor)).toBe(true);
      const expected = after.map((kind) => (kind === "B" ? block : kind));
      expect(sheet.kinds()).toEqual(expected);
      sheet.pause();
      expect(sheet.editor.commands.undo()).toBe(true);
      expect(sheet.kinds()).toEqual(before);
      expect(sheet.editor.commands.redo()).toBe(true);
      expect(sheet.kinds()).toEqual(expected);
      sheet.type("Dalje");
      await sheet.replays();
    });

    it("is written alone in front of the empty paragraph that stays behind it", async () => {
      const sheet = open(version);
      const id = sheet.editor.state.doc.firstChild!.attrs.nodeId;
      BLOCKS[block]!(sheet.editor);
      expect(sheet.editor.state.doc.lastChild!.attrs.nodeId).toBe(id);
      const [steps] = await sheet.replays();
      expect(steps).toHaveLength(2);
      expect(steps![0]).toMatchObject({ stepType: "replace", from: 0, to: 0, slice: { content: [{ type: block }] } });
      expect(steps![1]).toMatchObject({ stepType: "attr", pos: 0 });
    });

    it("at the end or the start of a paragraph writes none of its text again", async () => {
      for (const at of [5, 1]) {
        const sheet = open(version);
        sheet.type("Prvi");
        sheet.caret(at);
        BLOCKS[block]!(sheet.editor);
        const steps = (await sheet.replays())[1]!;
        expect(JSON.stringify(steps)).not.toContain("Prvi");
        expect(steps.some((step) => step.removedSha256 !== undefined)).toBe(false);
      }
    });
  });

  it("an atom block put over a selected one of another kind, and over the last one", async () => {
    const sheet = open(version);
    const last = () => {
      let pos = 0;
      sheet.editor.state.doc.forEach((node, offset) => { if (node.isAtom) pos = offset; });
      sheet.editor.view.dispatch(sheet.editor.state.tr.setSelection(NodeSelection.create(sheet.editor.state.doc, pos)));
    };
    sheet.type("Prvi");
    sheet.editor.commands.insertPageBreak();
    last();
    expect(sheet.editor.commands.insertFormula("y")).toBe(true);
    expect(sheet.kinds()).toEqual(["paragraph:Prvi", "formula", "paragraph"]);
    sheet.editor.view.dispatch(sheet.editor.state.tr.delete(6 + 1, 6 + 3));
    last();
    expect(sheet.editor.commands.insertFormula("z")).toBe(true);
    expect(sheet.kinds()).toEqual(["paragraph:Prvi", "formula", "paragraph"]);
    await sheet.replays();
  });

  it("a new line at the start of the paragraph behind a block, and of the first one in a box", async () => {
    const sheet = open(version);
    sheet.type("Prvi");
    sheet.caret(1);
    sheet.editor.commands.insertPageBreak();
    sheet.caret(2);
    const id = sheet.editor.state.doc.child(1).attrs.nodeId;
    sheet.editor.commands.splitBlock();
    expect(sheet.kinds()).toEqual(["pageBreak", "paragraph", "paragraph:Prvi"]);
    expect(sheet.editor.state.doc.child(2).attrs.nodeId).toBe(id);
    sheet.caret(4);
    sheet.editor.commands.wrapBox("theorem");
    sheet.caret(5);
    sheet.editor.commands.splitBlock();
    expect(sheet.editor.state.doc.child(2).childCount).toBe(2);
    await sheet.replays();
  });

  it("text and a table pasted together at the end of a paragraph and between two blocks", async () => {
    const sheet = open(version);
    const { schema } = sheet.editor;
    const table = schema.nodes.table!.create({ rows: [["a"]], header: false, stripes: false, landscape: false });
    const text = (value: string) => schema.nodes.paragraph!.create(null, schema.text(value));
    sheet.type("Prvi");
    sheet.editor.view.dispatch(sheet.editor.state.tr.replaceSelection(new Slice(Fragment.from([text(" red"), table]), 1, 0)));
    sheet.editor.view.dispatch(sheet.editor.state.tr.insert(sheet.editor.state.doc.content.size, table));
    const between = sheet.editor.state.doc.content.size - 1;
    sheet.editor.view.dispatch(sheet.editor.state.tr.insert(between, [text("Izmedu"), table, text("dva")]));
    expect(sheet.kinds()).toEqual(["paragraph:Prvi red", "table", "paragraph:Izmedu", "table", "paragraph:dva", "table"]);
    await sheet.replays();
  });

  it("any run of insertions, typing, Enter, selections, Undo and Redo", async () => {
    const step = fc.tuple(
      fc.constantFrom("type", "enter", "caret", "range", "atom", "undo", "redo", "delete", ...Object.keys(BLOCKS)),
      fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }),
    );
    await fc.assert(fc.asyncProperty(fc.array(step, { minLength: 3, maxLength: 14 }), async (steps) => {
      const sheet = open(version);
      const { editor } = sheet;
      sheet.type("Prvi");
      for (const [kind, a, b] of steps) {
        const { doc, tr } = editor.state;
        const pos = (part: number) => doc.resolve(Math.floor(part * doc.content.size));
        sheet.pause();
        if (kind === "type") sheet.type("ab ");
        else if (kind === "enter") editor.commands.splitBlock();
        else if (kind === "caret") editor.view.dispatch(editor.state.tr.setSelection(Selection.near(pos(a))));
        else if (kind === "range") editor.view.dispatch(editor.state.tr.setSelection(TextSelection.between(pos(a), pos(b))));
        else if (kind === "atom") {
          const at = doc.content.content.findIndex((node) => node.isAtom);
          if (at >= 0) editor.view.dispatch(tr.setSelection(NodeSelection.create(doc, doc.content.content.slice(0, at).reduce((sum, node) => sum + node.nodeSize, 0))));
        } else if (kind === "undo") editor.commands.undo();
        else if (kind === "redo") editor.commands.redo();
        else if (kind === "delete") editor.commands.deleteSelection();
        else BLOCKS[kind]!(editor);
      }
      await sheet.replays();
    }), { numRuns: 60 });
  }, 60_000);
});
