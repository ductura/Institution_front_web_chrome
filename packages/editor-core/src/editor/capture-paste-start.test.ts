// @vitest-environment jsdom
// EVID-LIJEPLJENJE-NASLOV: blocks pasted at the start of a block of another kind (paragraphs in front of a heading)
// stopped the recorder, and evidence with it. So did a selection from the start of a heading into the paragraph below
// it, removed or typed over. Every value is invented.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import type { CanonicalDocumentV4 } from "../document/document/schema";
import { revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, tiptapToCanonicalV4 } from "./interop-v4";
import { createEditorExtensionsV4 } from "./schema";
import { SourceObserver, sourceOfChange } from "./source";

let editor: Editor;
afterEach(() => editor?.destroy());

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${n}`;
const KINDS = {
  heading: { type: "heading", id: id(2), level: 2 },
  paragraph: { type: "paragraph", id: id(2) },
  bulletItem: { type: "bulletItem", id: id(2) },
  orderedItem: { type: "orderedItem", id: id(2) },
} as const;

async function expectReplay({ initial, recorder }: ReturnType<typeof open>, events: number) {
  const built = (await recorder.takeSegment({
    documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
  }))!;
  expect(recorder.intact).toBe(true);
  expect(built.segment.events).toHaveLength(events);
  const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
  expect(replay).toMatchObject({ ok: true });
  const now = tiptapToCanonicalV4(editor.getJSON());
  expect(replay.ok && JSON.parse(replay.canonicalDocument)).toEqual(now.ok && now.doc);
}

function open(kind: keyof typeof KINDS, first: boolean) {
  const text = (value: string) => [{ type: "text", text: value, marks: [] }];
  const empty = revisionZeroDocumentV4();
  const initial = { ...empty, nodes: [
    ...(first ? [] : [{ type: "paragraph", id: id(1), children: text("Ispred.") }]),
    { ...KINDS[kind], children: text("Zatečeni tekst") },
    { type: "paragraph", id: id(3), children: text("Iza.") },
  ] } as unknown as CanonicalDocumentV4;
  const observer = new SourceObserver();
  const recorder = new EvidenceRecorder(undefined, 4);
  let clock = 0;
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: [...createEditorExtensionsV4(), observer.extension], content: canonicalToTiptapV4(initial) as JSONContent,
  });
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    if (!transaction.docChanged) return;
    const all = [transaction, ...appendedTransactions];
    recorder.record(changeOf(all, sourceOfChange(all, observer.take(all)), clock += 1000));
    recorder.close();
  });
  return { initial, recorder, at: first ? 1 : 10 };
}

const PASTES = {
  paragraphs: ["<p>Prvi.</p><p>Drugi.</p>", "Drugi."],
  "a heading last": ["<p>Prvi.</p><h3>Drugi.</h3>", "Drugi."],
  "a list last": ["<p>Prvi.</p><ul><li>Drugi.</li></ul>", "Drugi."],
  "an empty paragraph last": ["<p>Prvi.</p><p></p>", ""],
  "formatted text": ["<p>Prvi.</p><p><b>Dru</b>gi.</p>", "Drugi."],
} as const;

describe("blocks pasted at the start of a block", () => {
  for (const kind of Object.keys(KINDS) as (keyof typeof KINDS)[]) for (const [name, [html, last]] of Object.entries(PASTES)) for (const selected of [0, 4]) {
    it.each([true, false])(`${name} in front of a ${kind}, ${selected} characters selected, first block %s: recorded, replayed, undone`, async (first) => {
      const opened = open(kind, first);
      const { at } = opened;
      editor.commands.setTextSelection({ from: at, to: at + selected });
      editor.view.pasteHTML(html, { type: "paste", isTrusted: true, clipboardData: { getData: () => html } } as unknown as ClipboardEvent);
      const blocks = editor.state.doc.content.content;
      const held = blocks.find((block) => block.attrs.nodeId === id(2))!;
      expect(held.textContent).toBe(last + "Zatečeni tekst".slice(selected));
      editor.commands.undo();
      editor.commands.redo();
      editor.commands.insertContent("x");
      await expectReplay(opened, 4);
    });
  }
});

describe("a selection from the start of a block into the next one", () => {
  for (const kind of Object.keys(KINDS) as (keyof typeof KINDS)[]) for (const typed of ["", "Novo"]) {
    it.each([true, false])(`${kind}, ${typed ? "typed over" : "removed"}, first block %s: recorded, replayed, undone`, async (first) => {
      const opened = open(kind, first);
      editor.commands.setTextSelection({ from: opened.at, to: opened.at + 14 + 2 + 2 });
      editor.view.dispatch(typed ? editor.state.tr.insertText(typed) : editor.state.tr.deleteSelection());
      const held = editor.state.doc.lastChild!;
      expect([held.type.name, held.textContent, held.attrs.nodeId]).toEqual([typed ? kind : "paragraph", `${typed}a.`, id(3)]);
      editor.commands.undo();
      editor.commands.redo();
      editor.commands.insertContent("x");
      await expectReplay(opened, 4);
    });
  }
});
