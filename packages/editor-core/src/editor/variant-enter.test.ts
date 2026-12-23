// @vitest-environment node
// Enter in one of the versions of a paragraph: what is written on after it is ordinary text, so it stays when another
// version is kept. Every step is recorded and replayed. Every value is invented.
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4 } from "./interop-v4";
import { createEditorExtensionsV4 } from "./schema";
import { writingEnter } from "./text-block";

const GROUP = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const zero = revisionZeroDocumentV4();
const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};

/** A sheet whose only paragraph is a version, "Ogledna rečenica"; `replays` checks what was recorded. */
function open() {
  const editor = new Editor({
    element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(zero),
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, 4);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", at += 1000));
  });
  editor.view.dispatch(editor.state.tr.insertText("Ogledna rečenica", 1));
  editor.commands.updateAttributes("paragraph", { variantGroup: GROUP });
  const replays = async () => {
    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
    expect(replayed).toMatchObject({ ok: true, documentSha256: built.segment.finalDocumentHash });
  };
  const versions = () => editor.state.doc.content.content.map((node) => [node.textContent, node.attrs.variantGroup] as const);
  return { editor, replays, versions };
}

describe("Enter in a version of a paragraph", () => {
  it.each([
    ["at its end", 17, 17, [["Ogledna rečenica", GROUP], ["X", null]]],
    ["in its middle", 8, 8, [["Ogledna", GROUP], ["X rečenica", null]]],
    ["over a selection", 8, 13, [["Ogledna", GROUP], ["Xnica", null]]],
    ["before its first letter", 1, 1, [["", null], ["XOgledna rečenica", GROUP]]],
  ] as const)("%s leaves one version and ordinary text beside it", async (_where, from, to, expected) => {
    const { editor, replays, versions } = open();
    const id = editor.state.doc.firstChild!.attrs.nodeId;
    editor.commands.setTextSelection({ from, to });
    expect(writingEnter(editor)).toBe(true);
    editor.view.dispatch(editor.state.tr.insertText("X"));
    expect(versions()).toEqual(expected);
    const version = editor.state.doc.content.content.find((node) => node.attrs.variantGroup === GROUP)!;
    expect(version.attrs.nodeId).toBe(id);
    expect(new Set(editor.state.doc.content.content.map((node) => node.attrs.nodeId)).size).toBe(2);
    await replays();
    editor.commands.undo();
    editor.commands.undo();
    expect(versions()).toEqual([["Ogledna rečenica", GROUP]]);
  });
});
