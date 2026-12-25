// @vitest-environment jsdom
// IP-4: an import from Studio on a sheet several people write. It waits as this writer's change, moves over what the
// other one saved in the meantime, and never holds back what is typed after it.
import { webcrypto } from "node:crypto";

import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { afterEach, expect, it, vi } from "vitest";

import { changeOrigin, createEditorExtensionsV4, createEditorExtensionsV5, NO_OBSERVATION } from "@/editor";
import { simultaneousPlugins } from "../../../../../editor-core/src/editor/foreign-steps";
import { UnsentChanges } from "../../../../../editor-core/src/editor/unsent-changes";
import { captureStudioTarget, insertStudio } from "./studio-insert";
import type { StudioBlock } from "./studio-package";

const BLOCK: StudioBlock = {
  id: "blk_" + "0".repeat(32), title: "Obala", kind: "text", hash: "a".repeat(64), history: null, fromVariant: null, exportedAt: "2026-12-01T10:00:00.000Z",
  data: { format: "ductura-tekst-1", paragraphs: [{ style: "h3", text: "Uvala" }, { style: "p", text: "More" }] }, assets: [],
};
const CODE: StudioBlock = { ...BLOCK, id: "blk_" + "1".repeat(32), kind: "code", data: { files: [{ name: "obala.py", body: "print(1)" }] } };
const RECEIPT = { importId: "55555555-5555-4555-8555-555555555555", packageHash: "e".repeat(64), acceptedIds: [BLOCK.id, CODE.id], attachments: {} };
const ID = (letter: string) => `${letter.repeat(8)}-0000-4000-8000-${letter.repeat(12)}`;
const block = (letter: string, type: string, attrs: object, text: string) => ({ type, attrs: { nodeId: ID(letter), ...attrs }, ...(text && { content: [{ type: "text", text }] }) });
const WORK = { type: "doc", content: [block("a", "heading", { level: 2 }, "Prvo"), block("b", "paragraph", {}, "LijevoDesno"), block("c", "paragraph", {}, ""), block("d", "paragraph", {}, "Kraj")] };

// jsdom has none, and a segment is hashed with it.
vi.stubGlobal("crypto", webcrypto);

type Saved = { revision: number; segment: Uint8Array };
const editors: Editor[] = [];
afterEach(() => { for (const editor of editors.splice(0)) editor.destroy(); });

function writer(name: string, version: 4 | 5, server: Saved[]) {
  const editor = new Editor({ element: document.createElement("div"), content: WORK, extensions: version === 5 ? createEditorExtensionsV5("") : createEditorExtensionsV4("") });
  editors.push(editor);
  editor.view.updateState(editor.state.reconfigure({ plugins: simultaneousPlugins(editor.extensionManager.plugins, name) }));
  let made = 0;
  const unsent = new UnsentChanges(editor, version, 0, { predecessorSegmentHash: null, sequenceFrom: 1 }, { documentId: "rad", sessionId: `sesija-${name}`, evidenceProfileId: "profil" }, () => `segment-${name}-${made += 1}`);
  let own = true;
  editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (own && all.some((tr) => tr.docChanged)) unsent.note(all, changeOrigin(all, NO_OBSERVATION, Date.parse("2026-12-01T12:00:00.000Z")));
  });
  const pull = async () => { own = false; expect(await unsent.receive(server)).toBe("received"); own = true; };
  const settle = async () => {
    for (let round = 0; round < 20 && unsent.waiting; round++) {
      await pull();
      const shipment = await unsent.next();
      if (!shipment) continue;
      server.push({ revision: server.length + 1, segment: shipment.segment });
      unsent.answered(shipment.clientTransactionId, { status: "accepted", revision: server.length });
    }
    await pull();
    expect(unsent.waiting).toBe(false);
  };
  return { editor, unsent, settle, type: (text: string, pos: number) => editor.view.dispatch(editor.state.tr.insertText(text, pos)) };
}

for (const version of [4, 5] as const) for (const [place, caret] of [["a split paragraph", 13], ["before an empty paragraph", 20], ["the end", null]] as const) for (const met of [false, true]) {
  it(`v${version}: an import at ${place}${met ? " that another writer wrote beside" : ""} is sent, and so is what is typed after it`, async () => {
    const server: Saved[] = [];
    const [ana, ivo] = [writer("ana", version, server), writer("ivo", version, server)];
    if (caret !== null) ana.editor.commands.setTextSelection(caret);
    expect(insertStudio(ana.editor, captureStudioTarget(ana.editor), caret === null ? "end" : "cursor", [BLOCK, CODE], RECEIPT).ok).toBe(true);
    ana.type("tipkano ", 1);
    if (met) { ivo.type("Ivo: ", 7); ivo.type("Ivo ", 25); await ivo.settle(); }
    await ana.settle();
    await ivo.settle();
    expect(ivo.editor.getJSON()).toEqual(ana.editor.getJSON());
    expect(ana.unsent.takeReturned()).toEqual([]);
    const events = server.flatMap(({ segment }) => (JSON.parse(new TextDecoder().decode(segment)) as { events: { source: string; steps: unknown }[] }).events);
    expect(events.filter(({ source }) => source === "import")).toHaveLength(1);
    for (const text of ["Uvala", "More", "print(1)", "tipkano "]) expect(JSON.stringify(events)).toContain(text);
  });
}
