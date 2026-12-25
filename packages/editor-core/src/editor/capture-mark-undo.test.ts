// @vitest-environment node
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { changeOf, EvidenceRecorder } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { stepParts } from "./step-parts";

/**
 * Undo and Redo of a mark change over several runs of text. ProseMirror holds the way back in one step (`markSet`)
 * the format does not know; the recorder stopped for good on it, while the text went on being saved. Invented text only.
 */

const VERSIONS = [
  {
    version: 4, format: EDIT_STEP_FORMAT_V4, zero: revisionZeroDocumentV4(),
    content: canonicalToTiptapV4(revisionZeroDocumentV4()), extensions: createEditorExtensionsV4,
  },
  {
    version: 5, format: EDIT_STEP_FORMAT_V5, zero: revisionZeroDocumentV5(),
    content: canonicalToTiptapV5(revisionZeroDocumentV5()), extensions: createEditorExtensionsV5,
  },
] as const;

const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};

type Bench = { editor: Editor; send(tr: Transaction): void; mark(name: string, from: number, to: number, attrs?: object): void };

const CASES: [name: string, prepare: (t: Bench) => void, change: (t: Bench) => void][] = [
  ["another address of a link",
    ({ mark }) => mark("link", 1, 5, { href: "https://prva.invalid/" }),
    ({ mark }) => mark("link", 1, 5, { href: "https://druga.invalid/" })],
  ["a link over two links and the text between",
    ({ mark }) => { mark("link", 1, 5, { href: "https://prva.invalid/" }); mark("link", 8, 11, { href: "https://druga.invalid/" }); },
    ({ mark }) => mark("link", 1, 11, { href: "https://treca.invalid/" })],
  ["bold around a footnote",
    ({ editor, send }) => send(editor.state.tr.insert(6, editor.schema.nodes.footnote!.create({ text: "Izmišljena bilješka." }))),
    ({ mark }) => mark("bold", 1, 12)],
  ["bold around two footnotes",
    ({ editor, send }) => { for (const at of [9, 5]) send(editor.state.tr.insert(at, editor.schema.nodes.footnote!.create({ text: "Izmišljena bilješka." }))); },
    ({ mark }) => mark("bold", 1, 13)],
  ["another highlight over two colours",
    ({ mark }) => { mark("highlight", 1, 5, { color: "#f2d24b" }); mark("highlight", 5, 9, { color: "#a8d08d" }); },
    ({ mark }) => mark("highlight", 1, 11, { color: "#9cc2e5" })],
];

describe.each(VERSIONS)("Undo and Redo of marks over several runs, v$version", ({ version, format, zero, content, extensions }) => {
  it.each(CASES)("%s", async (_name, prepare, change) => {
    const editor = new Editor({ element: null, extensions: extensions(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: content as object });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const recorder = new EvidenceRecorder(100, version);
    let at = 0;
    let changes = 0;
    let sets = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all: Transaction[] = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) {
        recorder.record(changeOf(all, "editor", at));
        changes += 1;
        sets += all.flatMap((tr) => tr.steps).filter((step) => stepParts(step)[0] !== step).length;
      }
      at += 200;
    });
    const pause = () => editor.view.dispatch(closeHistory(editor.state.tr));
    const send = (tr: Transaction) => { editor.view.dispatch(tr); pause(); };
    const mark: Bench["mark"] = (name, from, to, attrs) => send(editor.state.tr.addMark(from, to, editor.schema.marks[name]!.create(attrs)));
    const step = (name: "undo" | "redo", expected: PmNode) => {
      expect(editor.commands[name]()).toBe(true);
      pause();
      expect(editor.state.doc.toJSON()).toEqual(expected.toJSON());
    };

    send(editor.state.tr.insertText("Prvi drugi", 1));
    prepare({ editor, send, mark });
    const before = editor.state.doc;
    change({ editor, send, mark });
    const after = editor.state.doc;
    expect(after.eq(before)).toBe(false);
    step("undo", before);
    step("redo", after);
    step("undo", before);
    // Writing after it is recorded too.
    send(editor.state.tr.insertText("Još ", 1));

    expect(sets).toBeGreaterThan(0);
    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    expect(built.eventCount).toBe(changes);
    editor.destroy();
    for (const event of built.segment.events) expect(parseEditSteps(format, event.steps)).toMatchObject({ ok: true });
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version));
    expect(replayed).toEqual({
      ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash,
    });
  });

  it("the parts of such a step do what it does, also when one of them holds more", () => {
    const editor = new Editor({ element: null, extensions: extensions(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: content as object });
    const link = (href: string) => editor.schema.marks.link!.create({ href });
    const doc = editor.state.tr.insertText("Prvi drugi", 1).addMark(1, 5, link("https://prva.invalid/")).doc;
    const tr = editor.state.tr.insertText("Prvi drugi", 1).addMark(1, 5, link("https://prva.invalid/")).addMark(1, 5, link("https://druga.invalid/"));
    const undo = tr.steps.at(-1)!.invert(doc);
    const redo = undo.invert(tr.doc);
    for (const [step, from, to] of [[undo, tr.doc, doc], [redo, doc, tr.doc]] as const) {
      const parts = stepParts(step);
      expect(parts.length).toBeGreaterThan(1);
      expect(parts.map((part) => (part.toJSON() as { stepType: string }).stepType)).not.toContain("markSet");
      expect(parts.reduce((held, part) => part.apply(held).doc!, from).eq(to)).toBe(true);
    }
    expect(stepParts(tr.steps[0]!)).toEqual([tr.steps[0]]);
    editor.destroy();
  });
});
