// @vitest-environment jsdom
// A paste that holds a table, put in at every place of every kind of text block or over a selection across two blocks:
// recorded, replayed to the same document and undone. Every value is invented.
import { Editor, type JSONContent } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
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
const text = (value: string) => [{ type: "text", text: value, marks: [] }];
const par = (n: number, value: string) => ({ type: "paragraph", id: id(n), children: text(value) });
const box = (...children: unknown[]) => ({ type: "box", id: id(9), kind: "theorem", children });
const TARGETS: Record<string, unknown> = {
  paragraph: par(2, "Zatečeni tekst"),
  heading: { ...par(2, "Zatečeni tekst"), type: "heading", level: 2 },
  bulletItem: { ...par(2, "Zatečeni tekst"), type: "bulletItem" },
  orderedItem: { ...par(2, "Zatečeni tekst"), type: "orderedItem" },
  quote: { ...par(2, "Zatečeni tekst"), type: "quote" },
  "only paragraph of a box": box(par(2, "Zatečeni tekst")),
  "first paragraph of a box": box(par(2, "Zatečeni tekst"), par(4, "Drugi u okviru")),
  "last paragraph of a box": box(par(4, "Prvi u okviru"), par(2, "Zatečeni tekst")),
  "middle paragraph of a box": box(par(4, "Prvi u okviru"), par(2, "Zatečeni tekst"), par(5, "Treći u okviru")),
};
const TABLE = "<table><tr><td>A</td><td>B</td></tr></table>";
const PASTES: Record<string, string> = {
  "table": TABLE,
  "table, text": `${TABLE}<p>Poslije.</p>`,
  "text, table": `<p>Prije.</p>${TABLE}`,
  "text, table, text": `<p>Prije.</p>${TABLE}<p>Poslije.</p>`,
  "heading, text, table, text": `<h2>Naslov</h2><p>Prije.</p>${TABLE}<p>Poslije.</p>`,
  "table, item, table, item": `${TABLE}<ul><li>Prva.</li></ul>${TABLE}<ul><li>Druga.</li></ul>`,
};

function open(nodes: unknown[]) {
  const initial = { ...revisionZeroDocumentV4(), nodes } as unknown as CanonicalDocumentV4;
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
  return { initial, recorder };
}

/** The position at `offset` in the text of the block `n`. */
function at(n: number, offset: number): number {
  let found = -1;
  editor.state.doc.descendants((node, pos) => { if (node.attrs.nodeId === id(n)) found = pos + 1 + offset; });
  return found;
}

async function pasteAndReplay({ initial, recorder }: ReturnType<typeof open>, html: string, from: number, to: number) {
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to)));
  const before = editor.state.doc.textContent.length - editor.state.doc.textBetween(from, to).length;
  editor.view.pasteHTML(html, { type: "paste", isTrusted: true, clipboardData: { getData: () => html } } as unknown as ClipboardEvent);
  const pasted = new DOMParser().parseFromString(html, "text/html");
  pasted.querySelectorAll("table").forEach((table) => table.remove());
  const words = pasted.body.textContent;
  expect(editor.state.doc.textContent.length).toBe(before + words.length);
  expect(recorder.intact, "paste").toBe(true);
  editor.commands.undo();
  expect(recorder.intact, "undo").toBe(true);
  editor.commands.redo();
  expect(recorder.intact, "redo").toBe(true);
  editor.commands.insertContent("x");
  const built = (await recorder.takeSegment({
    documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
  }))!;
  expect(built.segment.events).toHaveLength(4);
  // The text the work already held is never written as pasted.
  expect(JSON.stringify(built.segment.events[0]!.steps)).not.toMatch(/tekst|okviru/u);
  const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
  const now = tiptapToCanonicalV4(editor.getJSON());
  expect(replay.ok && JSON.parse(replay.canonicalDocument)).toEqual(now.ok && now.doc);
}

const PLACES = { start: 0, middle: 5, end: 14 } as const;

describe.each(Object.entries(PASTES))("pasting %s", (_name, html) => {
  for (const [target, node] of Object.entries(TARGETS)) for (const [place, offset] of Object.entries(PLACES)) {
    it.each(["first", "between", "last"])(`at the ${place} of: ${target}, %s in the work`, async (where) => {
      const opened = open([...(where === "first" ? [] : [par(1, "Ispred.")]), node, ...(where === "last" ? [] : [par(3, "Iza.")])]);
      await pasteAndReplay(opened, html, at(2, offset), at(2, offset));
    });
  }
  const FLAT = ["paragraph", "heading", "orderedItem"];
  for (const upper of FLAT) for (const lower of FLAT) {
    it.each([[0, 5], [5, 5], [5, 0], [14, 5], [5, 14]])(`over a selection from ${upper} at %i to ${lower} at %i`, async (from, to) => {
      const opened = open([par(1, "Ispred."), TARGETS[upper], { ...(TARGETS[lower] as object), id: id(6) }, par(3, "Iza.")]);
      await pasteAndReplay(opened, html, at(2, from), at(6, to));
    });
  }
});
