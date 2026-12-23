// @vitest-environment node
// ED-POB-81: moving, duplicating and deleting whatever block the selection touches. Every step is recorded and
// replayed, so the evidence follows it. Every value is invented.
import { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "../editor/capture";
import { V4_CORE_EXTENSIONS } from "../editor/extensions-v4";
import { canonicalToTiptapV4 } from "../editor/interop-v4";
import { createEditorExtensionsV4 } from "../editor/schema";
import { duplicateBlocksInEditor, moveParagraphInEditor, removeBlocksInEditor } from "./index";

const zero = revisionZeroDocumentV4();
const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};
const GROUP = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

/** A sheet "Prvi", a table, "Drugi", a page break, "Treći". */
function open() {
  const editor = new Editor({
    element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(zero),
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, 4);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "unattributed", at += 1000));
  });
  const { paragraph, table, pageBreak } = editor.schema.nodes;
  const line = (text: string) => paragraph!.create(null, editor.schema.text(text));
  editor.view.dispatch(editor.state.tr.replaceWith(0, editor.state.doc.content.size, [
    line("Prvi"), table!.create({ rows: [["Grad", "Broj"], ["Ogled", "1"]], header: true, stripes: false, landscape: false }),
    line("Drugi"), pageBreak!.create(), line("Treći"),
  ]));
  const start = (index: number) => editor.state.doc.children.slice(0, index).reduce((sum, node) => sum + node.nodeSize, 0);
  const pick = (index: number) => editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, start(index))));
  const drag = (from: number, to: number) => editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to)));
  const blocks = () => editor.state.doc.children.map((node) => node.textContent || node.type.name);
  const ids = () => editor.state.doc.children.map((node) => node.attrs.nodeId as string);
  const replays = async () => {
    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
    expect(replayed).toMatchObject({ ok: true, documentSha256: built.segment.finalDocumentHash });
  };
  return { editor, start, pick, drag, blocks, ids, replays };
}

describe("blocks of the sheet", () => {
  it.each([["table", 1, "down", ["Prvi", "Drugi", "table", "pageBreak", "Treći"]], ["pageBreak", 3, "up", ["Prvi", "table", "pageBreak", "Drugi", "Treći"]]] as const)(
    "a selected %s moves, stays selected and keeps its id", async (type, index, direction, expected) => {
      const { editor, pick, blocks, ids, replays } = open();
      const before = ids();
      pick(index);
      expect(moveParagraphInEditor(editor, direction)).toBe(true);
      expect(blocks()).toEqual(expected);
      expect(ids()[blocks().indexOf(type)]).toBe(before[index]);
      expect((editor.state.selection as NodeSelection).node.type.name).toBe(type);
      await replays();
      editor.commands.undo();
      expect(ids()).toEqual(before);
    });

  it("several blocks move together, and the text stays marked", async () => {
    const { editor, start, drag, blocks, ids, replays } = open();
    const before = ids();
    drag(3, start(2) + 3);
    expect(moveParagraphInEditor(editor, "down")).toBe(true);
    expect(blocks()).toEqual(["pageBreak", "Prvi", "table", "Drugi", "Treći"]);
    expect(ids()).toEqual([before[3], before[0], before[1], before[2], before[4]]);
    expect(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, "|")).toBe("vi|Dr");
    expect(moveParagraphInEditor(editor, "up")).toBe(true);
    expect(ids()).toEqual(before);
    expect(moveParagraphInEditor(editor, "up")).toBe(false);
    await replays();
  });

  it("a mark dragged to the start of the next block does not take that block", () => {
    const { editor, start, drag, blocks } = open();
    drag(start(2) + 1, start(4) + 1);
    expect(removeBlocksInEditor(editor)).toBe(true);
    expect(blocks()).toEqual(["Prvi", "table", "Treći"]);
  });

  it("a copy stands behind the original with an id of its own, and is not one more version of it", async () => {
    const { editor, pick, drag, blocks, ids, replays } = open();
    pick(1);
    expect(duplicateBlocksInEditor(editor)).toBe(true);
    drag(2, 2);
    editor.commands.updateAttributes("paragraph", { variantGroup: GROUP });
    expect(duplicateBlocksInEditor(editor)).toBe(true);
    expect(blocks()).toEqual(["Prvi", "Prvi", "table", "table", "Drugi", "pageBreak", "Treći"]);
    expect(new Set(ids()).size).toBe(7);
    expect(editor.state.doc.children.slice(0, 2).map((node) => node.attrs.variantGroup)).toEqual([GROUP, null]);
    await replays();
  });

  it("a deleted block leaves the rest, and the last one leaves a line to write in", async () => {
    const { editor, pick, blocks, replays } = open();
    pick(1);
    expect(removeBlocksInEditor(editor)).toBe(true);
    expect(blocks()).toEqual(["Prvi", "Drugi", "pageBreak", "Treći"]);
    expect(editor.state.selection.$from.parent.textContent).toBe("Drugi");
    editor.commands.selectAll();
    expect(removeBlocksInEditor(editor)).toBe(true);
    expect(blocks()).toEqual(["paragraph"]);
    await replays();
    editor.commands.undo();
    expect(blocks()).toEqual(["Prvi", "Drugi", "pageBreak", "Treći"]);
  });

  it("does nothing in a work that cannot be written in", () => {
    const { editor, pick, blocks } = open();
    pick(1);
    const before = blocks();
    editor.setEditable(false);
    for (const act of [duplicateBlocksInEditor, removeBlocksInEditor, (e: Editor) => moveParagraphInEditor(e, "up")]) expect(act(editor)).toBe(false);
    expect(blocks()).toEqual(before);
  });
});
