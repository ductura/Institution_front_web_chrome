// IP-3, attack 9: writing together changes nothing in the record of a work with one writer. The hashes were computed
// on the main without IP-3: v4 on 8981e464, v5 on cb9aee79, after #3061 brought the v5 document in line with the server's.
// A change of one means that evidence of today's works is written differently. Invented text only.
import { createHash } from "node:crypto";

import { Editor } from "@tiptap/core";
import { closeHistory, undo } from "@tiptap/pm/history";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import { afterEach, expect, it, vi } from "vitest";

import { EvidenceRecorder } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { NO_OBSERVATION, recordWithSource } from "./source";

const ID = (letter: string) => `${letter.repeat(8)}-0000-4000-8000-${letter.repeat(12)}`;
const paragraph = (letter: string, ...content: object[]) => ({ type: "paragraph", attrs: { nodeId: ID(letter) }, content });
const source = { id: ID("f"), type: "book", title: "Probna", year: 2021, authors: [{ kind: "person", family: "Probić", given: "Ana" }], place: "Zagreb", publisher: "Probna naklada" };

afterEach(() => { vi.restoreAllMocks(); });

it.each([
  [4, "0586e7346168825ce084970599c8c237deef79d936705ec8ffd5b9873f504dca"],
  [5, "c309879c8c8c817822e1441c45525a8cb49d3cf7b305c5364573e238f8bb54f7"],
] as const)("one writer's record is byte for byte the one written before (v%i)", async (version, expected) => {
  let made = 0;
  vi.spyOn(globalThis.crypto, "randomUUID").mockImplementation(() => `${String(made += 1).padStart(8, "0")}-0000-4000-8000-000000000000`);
  const editor = new Editor({
    element: null, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: { type: "doc", attrs: { sources: [source] }, content: [
      paragraph("a", { type: "text", text: "Prvi odlomak." }),
      paragraph("b", { type: "text", text: "Drugi " }, { type: "citation", attrs: { sourceId: source.id, locator: null } }, { type: "text", text: " odlomak." }),
      paragraph("c", { type: "text", text: "Treći odlomak." }),
    ] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, version);
  let at = 1_800_000_000_000;
  editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recordWithSource(recorder, all, NO_OBSERVATION, at += 700);
  });
  const edit = (change: (tr: Transaction) => Transaction) => editor.view.dispatch(change(editor.state.tr));
  for (const letter of "Pišem") edit((tr) => tr.insertText(letter, 1));
  edit((tr) => tr.split(9));
  edit((tr) => tr.addMark(1, tr.doc.content.size - 1, tr.doc.type.schema.marks.bold!.create()));
  edit((tr) => tr.insertText("zalijepljeno 👩‍🎓 č", 3).setMeta("paste", true).setMeta("uiEvent", "paste"));
  edit((tr) => tr.setBlockType(1, 2, tr.doc.type.schema.nodes.heading!, { level: 1, ...tr.doc.firstChild!.attrs }));
  edit((tr) => closeHistory(tr).setSelection(TextSelection.create(tr.doc, 1, 12)).deleteSelection());
  recorder.close();
  undo(editor.state, editor.view.dispatch);
  edit((tr) => tr.insert(0, tr.doc.type.schema.nodes.paragraph!.create(null, tr.doc.type.schema.text("Novi odlomak."))));
  recorder.close();
  const hash = createHash("sha256");
  let from = 1;
  let previous: string | null = null;
  for (;;) {
    const built = await recorder.takeSegment({ documentId: "rad", sessionId: "sesija", segmentId: `segment-${from}`, evidenceProfileId: "profil", sequenceFrom: from, predecessorSegmentHash: previous });
    if (built === null) break;
    hash.update(built.bytes).update(built.document);
    from = built.segment.sequenceTo + 1;
    previous = built.sha256;
  }
  editor.destroy();
  expect(from).toBeGreaterThan(8);
  expect(hash.digest("hex")).toBe(expected);
});
