// @vitest-environment jsdom
// ED-POB-11: a pasted alignment must not leave a step the replay refuses (open_start_block, open_end_block), which stops
// the sending of the work. Every paste here is recorded and replayed. Invented texts.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";
import { SourceObserver, sourceOfChange } from "./source";

let editor: Editor;
afterEach(() => editor?.destroy());

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${n}`;
const text = (value: string) => [{ type: "text", text: value, marks: [] }];
const google = (inside: string) => `<b style="font-weight:normal" id="docs-internal-guid-0">${inside}</b>`;
const p = (word: string, align = "justify") => `<p dir="ltr" style="text-align: ${align};"><span style="font-weight:400">${word}</span></p>`;
const PASTES = {
  "two paragraphs": p("Prvi.") + p("Drugi."),
  "three paragraphs": p("Prvi.") + p("Srednji.", "center") + p("Drugi."),
  "one paragraph": p("Jedan."),
  "a heading and a paragraph": `<h2 dir="ltr"><span>Naslov.</span></h2>${p("Drugi.")}`,
  "a list and a paragraph": `<ul><li dir="ltr">${p("Stavka.")}</li></ul>${p("Drugi.")}`,
  "a plain paragraph last": p("Prvi.") + "<p><span style=\"font-weight:400\">Obican.</span></p>",
};
// Positions in: a heading "Naslov rada", then "Prvi odlomak", "Drugi odlomak" (aligned right), "Treci odlomak".
const PLACES = {
  "a selection over two paragraphs": [18, 34],
  "a selection over three paragraphs": [18, 48],
  "a selection from the heading into a paragraph": [4, 20],
  "a selection into the aligned paragraph": [18, 33],
  "the cursor at the start": [14, 14],
  "a word at the start": [14, 18],
  "the cursor in the middle": [18, 18],
  "the cursor at the end": [26, 26],
  "the whole of a paragraph": [14, 26],
  "the start of the aligned paragraph": [28, 28],
  "the middle of the aligned paragraph": [32, 32],
} as const;

describe("a paste of aligned paragraphs into v5", () => {
  for (const [place, [from, to]] of Object.entries(PLACES)) for (const [name, html] of Object.entries(PASTES)) {
    it(`${name} over ${place}: recorded, replayed, undone`, async () => {
      const initial = { ...revisionZeroDocumentV5(), nodes: [
        { type: "heading", id: id(1), level: 2, children: text("Naslov rada") },
        { type: "paragraph", id: id(2), children: text("Prvi odlomak") },
        { type: "paragraph", id: id(3), align: "right", children: text("Drugi odlomak") },
        { type: "paragraph", id: id(4), children: text("Treci odlomak") },
      ] };
      const observer = new SourceObserver();
      const recorder = new EvidenceRecorder(undefined, 5);
      let clock = 0;
      editor = new Editor({
        element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
        extensions: [...createEditorExtensionsV5(), observer.extension], content: canonicalToTiptapV5(initial as never) as JSONContent,
      });
      editor.on("transaction", ({ transaction, appendedTransactions }) => {
        if (!transaction.docChanged) return;
        const all = [transaction, ...appendedTransactions];
        recorder.record(changeOf(all, sourceOfChange(all, observer.take(all)), clock += 1000));
        recorder.close();
      });
      editor.commands.setTextSelection({ from, to });
      editor.view.pasteHTML(google(html), { type: "paste", isTrusted: true, clipboardData: { getData: () => google(html) } } as unknown as ClipboardEvent);
      editor.commands.undo();
      editor.commands.redo();
      const built = (await recorder.takeSegment({
        documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
      }))!;
      expect(recorder.intact).toBe(true);
      const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
      expect(replay).toMatchObject({ ok: true });
      const now = tiptapToCanonicalV5(editor.getJSON());
      expect(replay.ok && JSON.parse(replay.canonicalDocument)).toEqual(now.ok && now.doc);
    });
  }
});

describe("a word copied from an aligned paragraph of the app itself", () => {
  it.each([
    ["from the app", '<p data-pm-slice="1 1 []" data-align="center">Rijec</p>', id(1)],
    ["from a Google document", google(p("Rijec", "center")), null],
  ])("into an empty paragraph, %s", (_, html, kept) => {
    editor = new Editor({
      element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
      content: canonicalToTiptapV5({ ...revisionZeroDocumentV5(), nodes: [{ type: "paragraph", id: id(1), children: [] }] } as never) as JSONContent,
    });
    editor.view.pasteHTML(html, { type: "paste", isTrusted: true, clipboardData: { getData: () => html } } as unknown as ClipboardEvent);
    const first = editor.state.doc.firstChild!;
    expect(first.textContent).toBe("Rijec");
    // The app's own copy goes into the paragraph that was there; a Google one takes its place, aligned.
    expect([first.attrs.nodeId === id(1), first.attrs.align]).toEqual(kept ? [true, null] : [false, "center"]);
  });
});
