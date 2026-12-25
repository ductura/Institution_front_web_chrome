// IP-3, attack 9: writing together changes nothing in the record of a work with one writer. The hashes were computed
// on the main without IP-3: v4 on 8981e464, v5 on cb9aee79, after #3061 brought the v5 document in line with the server's.
// Those of the timing and of the pastes: both on cb9aee79. A change of one means that evidence of today's works is written differently. Invented text only.
import { createHash } from "node:crypto";

import { Editor } from "@tiptap/core";
import { closeHistory, undo } from "@tiptap/pm/history";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import { afterEach, expect, it, vi } from "vitest";

import { EvidenceRecorder, type BuiltSegment } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { NO_OBSERVATION, recordWithSource, type SourceObservation } from "./source";

const ID = (letter: string) => `${letter.repeat(8)}-0000-4000-8000-${letter.repeat(12)}`;
const paragraph = (letter: string, ...content: object[]) => ({ type: "paragraph", attrs: { nodeId: ID(letter) }, content });
const source = { id: ID("f"), type: "book", title: "Probna", year: 2021, authors: [{ kind: "person", family: "Probić", given: "Ana" }], place: "Zagreb", publisher: "Probna naklada" };

afterEach(() => { vi.restoreAllMocks(); });

it.each([
  [4, { record: "0586e7346168825ce084970599c8c237deef79d936705ec8ffd5b9873f504dca", timing: "b82e512bb793b9c0c1caab9c2765b94ff27ede2a20b477a38597d524160b3694", pastes: { record: "8bfac790775296d14cc326a88ad1dc07afb5ffb5e86977a54cf86ff02f15c05f", timing: "82ffb25cbb0d0c466e2a1ed8c82bd8d4bbe89989f5a703dc4f4a945a1e3d6dfd" } }],
  [5, { record: "c309879c8c8c817822e1441c45525a8cb49d3cf7b305c5364573e238f8bb54f7", timing: "470c15bce7d98d69d6598ec3dc668440a61c97294a2e1e88a407cf36d0cfec67", pastes: { record: "8048718e7bbee82a62aa9f75849b5c45bcf45bc9e20903dfc2ed693520a181db", timing: "6439caaaff81182059e08abeca8d70b8e7977108722ea82ff211feb8a286163b" } }],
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
  let seen: SourceObservation = NO_OBSERVATION;
  editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recordWithSource(recorder, all, seen, at += 700);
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
  const written: BuiltSegment[] = [];
  const segments = async () => {
    const [record, timing] = [createHash("sha256"), createHash("sha256")];
    for (;;) {
      const last = written.at(-1);
      const sequenceFrom = (last?.segment.sequenceTo ?? 0) + 1;
      const built = await recorder.takeSegment({ documentId: "rad", sessionId: "sesija", segmentId: `segment-${sequenceFrom}`, evidenceProfileId: "profil", sequenceFrom, predecessorSegmentHash: last?.sha256 ?? null });
      if (built === null) return { record: record.digest("hex"), timing: timing.digest("hex") };
      record.update(built.bytes).update(built.document);
      timing.update(JSON.stringify(built.timing));
      written.push(built);
    }
  };
  const typed = await segments();
  // Pastes with every claim the clipboard can carry, two of them in a row.
  for (const pasted of [{ kind: "external", external: "word" }, { kind: "external", external: "word" }, { kind: "ductura-document", refId: ID("e") }, undefined] as const) {
    seen = { ...NO_OBSERVATION, clipboard: "paste", pasted };
    edit((tr) => tr.insertText("iz međuspremnika", 3).setMeta("paste", true).setMeta("uiEvent", "paste"));
  }
  recorder.close();
  const pastes = await segments();
  editor.destroy();
  expect(written.flatMap(({ segment }) => segment.events.map(({ source }) => source)).filter((source) => source === "paste")).toHaveLength(4);
  expect({ ...typed, pastes }).toEqual(expected);
});
