// @vitest-environment node
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { TextSelection } from "@tiptap/pm/state";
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

/**
 * Undo of a removed box, in every form an author reaches it. The paragraphs of the box come back with their old ids;
 * the format takes a block a slice brings only without one, at any depth (owner decision 3), so the ids are written
 * in `attr` steps. The server refused the change, though the browser's own replay took it. Invented text only.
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

describe.each(VERSIONS)("Undo of a removed box, v$version", ({ version, format, zero, content, extensions }) => {
  /** "Prvi", a box with "drugi" and "treći", "zadnji"; then `edit`, and what the recorder wrote. */
  async function record(edit: (t: { editor: Editor; box: number; end: number; send(tr: Transaction): void; undo(): void; redo(): void }) => void) {
    const editor = new Editor({ element: null, extensions: extensions(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: content as object });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const recorder = new EvidenceRecorder(100, version);
    let at = 0;
    let changes = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all: Transaction[] = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) {
        recorder.record(changeOf(all, "editor", at));
        changes += 1;
      }
      at += 200;
    });
    const pause = () => editor.view.dispatch(closeHistory(editor.state.tr));
    const send = (tr: Transaction) => { editor.view.dispatch(tr); pause(); };
    send(editor.state.tr.insertText("Prvidrugitrećizadnji", 1));
    for (const cut of [15, 10, 5]) send(editor.state.tr.split(cut));
    const { doc, schema } = editor.state;
    const second = doc.child(0).nodeSize;
    const range = doc.resolve(second + 1).blockRange(doc.resolve(second + doc.child(1).nodeSize + 1))!;
    send(editor.state.tr.wrap(range, [{ type: schema.nodes.box!, attrs: { kind: "remark" } }]));
    expect(editor.state.doc.child(1).childCount).toBe(2);
    edit({
      editor, box: second, end: second + editor.state.doc.child(1).nodeSize, send,
      undo: () => { expect(editor.commands.undo()).toBe(true); pause(); },
      redo: () => { expect(editor.commands.redo()).toBe(true); pause(); },
    });
    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    // One segment with every change as an event of its own.
    expect(built.eventCount).toBe(changes);
    const after = editor.state.doc;
    editor.destroy();
    for (const event of built.segment.events) expect(parseEditSteps(format, event.steps)).toMatchObject({ ok: true });
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version));
    expect(replayed).toEqual({
      ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash,
    });
    return { after, last: built.segment.events.at(-1)! };
  }

  it("the box alone: its paragraphs come back with their own ids", async () => {
    let before: unknown;
    const { after, last } = await record(({ editor, box, end, send, undo }) => {
      before = editor.state.doc.toJSON();
      send(editor.state.tr.delete(box, end));
      undo();
    });
    expect(after.toJSON()).toEqual(before);
    // The box and its two paragraphs, each given its id after the slice.
    expect(last.steps.filter((step) => step.stepType === "attr")).toHaveLength(3);
  });

  it("again by Redo and Undo", async () => {
    await record(({ editor, box, end, send, undo, redo }) => {
      const before = editor.state.doc;
      send(editor.state.tr.delete(box, end));
      undo();
      redo();
      undo();
      expect(editor.state.doc.eq(before)).toBe(true);
    });
  });

  it.each([
    ["with the block in front of it", 0, 0],
    ["with the block behind it", 1, 1],
    ["with both", 0, 1],
  ])("the box %s", async (_name, front, behind) => {
    await record(({ editor, box, end, send, undo }) => {
      const before = editor.state.doc;
      send(editor.state.tr.delete(front === 0 ? 0 : box, behind === 1 ? before.content.size : end));
      undo();
      expect(editor.state.doc.eq(before)).toBe(true);
    });
  });

  it.each([
    ["from the text in front into the box", 3, 9],
    ["from the box into the text behind", 9, 24],
    ["one paragraph of the box", 7, 14],
    ["over the whole box from text to text", 3, 24],
  ])("a selection %s, removed and brought back", async (_name, from, to) => {
    await record(({ editor, send, undo }) => {
      const before = editor.state.doc;
      send(editor.state.tr.setSelection(TextSelection.between(before.resolve(from), before.resolve(to))));
      send(editor.state.tr.deleteSelection());
      expect(editor.state.doc.eq(before)).toBe(false);
      undo();
      expect(editor.state.doc.eq(before)).toBe(true);
    });
  });

  it("the parser refuses a paragraph inside a new box that names an id", () => {
    const step = (nodeId: string | null) => [{
      stepType: "replace", from: 2, to: 2,
      slice: {
        content: [{
          type: "box", attrs: { kind: "remark", nodeId: null },
          content: [{ type: "paragraph", attrs: { nodeId, variantGroup: null, ...(version === 5 && { align: null, indent: null }) } }],
        }],
      },
    }];
    expect(parseEditSteps(format, step(null))).toMatchObject({ ok: true });
    expect(parseEditSteps(format, step("aaaaaaaa-0000-4000-8000-000000000001"))).toEqual({
      ok: false, code: "new_block_has_id", path: "$[0].slice.content[0].content[0].attrs.nodeId",
    });
  });
});
