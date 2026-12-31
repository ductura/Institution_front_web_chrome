import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";

import { changeOf, EvidenceRecorder } from "../../../../packages/editor-core/src/editor/capture";
import { V4_CORE_EXTENSIONS } from "../../../../packages/editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV4 } from "../../../../packages/editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4 } from "../../../../packages/editor-core/src/editor/schema";
import { replayEvidenceSegmentsV2 } from "../../../../packages/editor-core/src/document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../../../../packages/editor-core/src/document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../../../../packages/editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";
import type { CanonicalDocumentV4 } from "../../../../packages/editor-core/src/document/document";
import { workPartsMessages as t } from "./messages.hr";
import { readWorkParts, writeWorkParts } from "./work-parts-document";

it.each(["paragraph", "table"] as const)("replays work part edits with a v4 %s at the end of the original work", async (last) => {
  const text = (value: string) => ({ type: "text", text: value, marks: [] });
  const id = (number: number) => `c805c8ab-f245-467a-bb39-b714cbd4430${number}`;
  const initial = {
    schemaVersion: 4, sources: [],
    nodes: [
      { type: "heading", id: id(1), level: 1, children: [text("Ogledni rad")] },
      { type: "heading", id: id(2), level: 2, children: [text(t.acknowledgments)] },
      { type: "paragraph", id: id(3), children: [] },
      { type: "heading", id: id(4), level: 2, children: [text("Uvod")] },
      last === "paragraph"
        ? { type: "paragraph", id: id(5), children: [text("Ogledni tekst rada.")] }
        : { type: "table", id: id(5), rows: [["Naziv", "Broj"], ["A", "3"]], header: true, stripes: false, landscape: false },
    ],
  } as unknown as CanonicalDocumentV4;
  const editor = new Editor({
    element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: canonicalToTiptapV4(initial),
  });
  try {
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const recorder = new EvidenceRecorder(undefined, 4);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      recorder.record(changeOf([transaction, ...appendedTransactions], "editor", 0));
    });
    const display = { abbreviations: false, romanNumerals: false, endnotes: false, index: false };
    const applyParts = (patch: Partial<NonNullable<ReturnType<typeof readWorkParts>>>) => {
      const parts = readWorkParts(editor.state.doc, display)!;
      const tr = editor.state.tr;
      expect(writeWorkParts(tr, { ...parts, ...patch })).toBe(true);
      editor.view.dispatch(tr);
    };
    applyParts({ dedication: { enabled: true, text: "Prva posveta." } });
    const beforeEdit = editor.state.doc;
    applyParts({ dedication: { enabled: true, text: "Druga posveta." } });
    expect(editor.state.doc.textContent.match(/Posveta/g)).toHaveLength(1);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(beforeEdit)).toBe(true);
    applyParts({ biography: { enabled: true, text: "Ogledni biografski tekst." } });
    applyParts({ acknowledgments: { enabled: true, text: "Prvi red zahvale.\nDrugi red zahvale." } });
    applyParts({ acknowledgments: { enabled: false, text: "" } });
    expect(editor.state.doc.textContent).toContain("Ogledni biografski tekst.");
    expect(editor.state.doc.textContent).not.toContain("Prvi red zahvale.");
    recorder.close();
    const built = await recorder.takeSegment({
      documentId: "rad", sessionId: "sesija", segmentId: "segment",
      evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
    });
    expect(built).not.toBeNull();
    const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built!.segment], createBrowserAcademicReplayer(4));
    expect(replay).toMatchObject({ ok: true, documentSha256: built!.segment.finalDocumentHash });
  } finally {
    editor.destroy();
  }
});
