// @vitest-environment node
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { MAX_FOOTNOTE_TEXT_CODE_POINTS } from "../document/document/schema";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { replaceAllTransaction, replaceMatchTransaction, searchDocument } from "./find-replace";
import { canonicalToTiptapV4 } from "./interop-v4";
import { createEditorExtensionsV4 } from "./schema";

/**
 * ED-FR-1: find and replace reaches the text of a footnote and the cells of a table, in document order, and
 * "replace all" stays one recorded event that replays to what the editor holds. Invented text only.
 */

const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};
const zero = revisionZeroDocumentV4();
const table = {
  rows: [["Mlin", "Grad"], ["Stari mlin", ""]], header: true, stripes: false, landscape: false, title: null, source: null,
  headerFill: null, cellFills: null, merges: [{ row: 1, column: 0, rowSpan: 1, columnSpan: 2 }], nodeId: null,
};

/** A v4 work with "Mlin melje." and a note after it, then the table; every change is recorded. */
function work() {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(zero) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, 4);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", (at += 1000)));
  });
  const dispatch = (tr: Transaction) => editor.view.dispatch(tr);
  dispatch(editor.state.tr.insertText("Mlin melje.", 1));
  dispatch(editor.state.tr.insert(12, editor.schema.nodes.footnote!.create({ text: "Napomena o mlinu." })));
  dispatch(editor.state.tr.insert(editor.state.doc.content.size, editor.schema.nodes.table!.create(table)));
  const note = () => editor.state.doc.firstChild!.lastChild!;
  const cells = () => editor.state.doc.lastChild!.attrs.rows as string[][];
  return { editor, recorder, dispatch, note, cells };
}

describe("find and replace in notes and table cells", () => {
  it("finds the note and the table cells in document order", () => {
    const { editor } = work();
    const result = searchDocument(editor.state.doc, { text: "mlin", matchCase: false })!;
    expect(result.matches.map((m) => m.field ?? { text: editor.state.doc.textBetween(m.from, m.to) })).toEqual([
      { text: "Mlin" },
      { cell: null, from: 11, to: 15 },
      { cell: [0, 0], from: 0, to: 4 },
      { cell: [1, 0], from: 6, to: 10 },
    ]);
    // A field match covers its whole atom.
    expect(result.matches[1]).toMatchObject({ from: 12, to: 13 });
  });

  it("replace all changes the note and the cells in one recorded event that replays", async () => {
    const { editor, recorder, dispatch, note, cells } = work();
    const result = searchDocument(editor.state.doc, { text: "mlin", matchCase: false })!;
    const ids = [note().attrs.nodeId, editor.state.doc.lastChild!.attrs.nodeId];
    const outcome = replaceAllTransaction(editor.state, result, "Vodenica");
    expect(outcome.ok && outcome.count).toBe(4);
    if (outcome.ok) dispatch(outcome.tr);

    expect(editor.state.doc.firstChild!.textContent).toBe("Vodenica melje.");
    expect(note().attrs.text).toBe("Napomena o Vodenicau.");
    expect(cells()).toEqual([["Vodenica", "Grad"], ["Stari Vodenica", ""]]);
    expect(editor.state.doc.lastChild!.attrs.merges).toEqual(table.merges);
    // The rewritten atoms keep their identity.
    expect([note().attrs.nodeId, editor.state.doc.lastChild!.attrs.nodeId]).toEqual(ids);
    expect(ids[1]).toEqual(expect.any(String));

    editor.commands.undo();
    expect(note().attrs.text).toBe("Napomena o mlinu.");
    expect(cells()).toEqual(table.rows);

    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
    expect(replayed).toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
  });

  it("replaces one cell match alone, and takes the white space left at the edge of a note too", () => {
    const { editor, dispatch, note, cells } = work();
    const result = searchDocument(editor.state.doc, { text: "mlin", matchCase: false })!;
    const one = replaceMatchTransaction(editor.state, result, 3, "Kula");
    expect(one.ok && one.count).toBe(1);
    if (one.ok) dispatch(one.tr);
    expect(cells()).toEqual([["Mlin", "Grad"], ["Stari Kula", ""]]);

    // A note may not end in white space, so the space before its last word goes with the word.
    const dot = searchDocument(editor.state.doc, { text: "mlinu.", matchCase: true })!;
    expect(dot.matches).toHaveLength(1);
    for (const replacement of [" ", ""]) {
      const outcome = replaceAllTransaction(editor.state, dot, replacement);
      expect(outcome.ok && outcome.tr.doc.firstChild!.lastChild!.attrs.text).toBe("Napomena o");
    }
    const first = searchDocument(editor.state.doc, { text: "napomena", matchCase: false })!;
    const cut = replaceAllTransaction(editor.state, first, "");
    expect(cut.ok && cut.tr.doc.firstChild!.lastChild!.attrs.text).toBe("o mlinu.");
    expect(note().attrs.text).toBe("Napomena o mlinu.");
  });

  it("never empties a note: it says so for one match and counts the kept one beside the others", () => {
    const { editor, note } = work();
    const whole = searchDocument(editor.state.doc, { text: "Napomena o mlinu.", matchCase: false })!;
    expect(replaceAllTransaction(editor.state, whole, "")).toEqual({ ok: false, reason: "note_or_cell" });
    editor.view.dispatch(editor.state.tr.setNodeAttribute(12, "text", "Mlin"));
    expect(note().attrs.text).toBe("Mlin");
    const all = replaceAllTransaction(editor.state, searchDocument(editor.state.doc, { text: "mlin", matchCase: false })!, "");
    expect(all).toMatchObject({ ok: true, count: 3, kept: 1 });
  });

  it("refuses a replace all whose rewritten notes would not fit one event, though under the match cap", () => {
    const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(zero) });
    const long = (n: number) => editor.schema.nodes.footnote!.create({ text: `Mlin ${n} ${"a".repeat(MAX_FOOTNOTE_TEXT_CODE_POINTS - 20)}` });
    const add = (count: number) => {
      const notes = Array.from({ length: count }, (_, n) => long(n));
      editor.view.dispatch(editor.state.tr.insert(1, notes));
    };
    add(600);
    const many = searchDocument(editor.state.doc, { text: "mlin", matchCase: false })!;
    expect(many).toMatchObject({ overLimit: false });
    expect(many.matches).toHaveLength(600);
    expect(replaceAllTransaction(editor.state, many, "Vodenica")).toEqual({ ok: false, reason: "too_many" });

    // The same notes, fewer of them, fit and are replaced.
    editor.view.dispatch(editor.state.tr.delete(1, 1 + 500));
    const few = searchDocument(editor.state.doc, { text: "mlin", matchCase: false })!;
    expect(few.matches).toHaveLength(100);
    const outcome = replaceAllTransaction(editor.state, few, "Vodenica");
    expect(outcome.ok && outcome.count).toBe(100);
  });
});
