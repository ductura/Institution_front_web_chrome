// @vitest-environment node
// ED-D-PRIHVATI: an assistant's text put into the work is an event of its own; with a binding a v4 recorder
// writes it as `ai-transfer` with the id and hash of the transfer record. Every text and id is invented.
import { Editor, getSchema } from "@tiptap/core";
import { EditorState, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { revisionZeroDocumentV3, revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { sha256WebCrypto } from "../document/forensics/crypto";
import { EVIDENCE_SEGMENT_SCHEMA_V4 } from "../document/forensics/evidence-segment-v2";
import { EvidenceRecorder } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV3 } from "./interop-v3";
import { canonicalToTiptapV4 } from "./interop-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "./schema";
import { aiTransferText, asAiTransfer, NO_OBSERVATION, recordWithSource, type SourceObservation } from "./source";

const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};
const BINDING = { aiTransferId: "00000000-0000-4000-8000-0000000000a1", aiTransferSha256: "d".repeat(64) };
const OTHER = { aiTransferId: "00000000-0000-4000-8000-0000000000a2", aiTransferSha256: "e".repeat(64) };
const KEY: SourceObservation = { ...NO_OBSERVATION, keyedInput: true };

/** A headless editor whose every change goes through `recordWithSource`, 100 ms apart (one quiet window). */
function setup() {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(revisionZeroDocumentV4()) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, 4);
  let at = 0;
  let observation = NO_OBSERVATION;
  const seen: Transaction[][] = [];
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    seen.push(all);
    recordWithSource(recorder, all, observation, at);
    at += 100;
  });
  const dispatch = (tr: Transaction, as: SourceObservation = NO_OBSERVATION) => {
    observation = as;
    editor.view.dispatch(tr);
  };
  const end = async () => {
    recorder.close();
    return (await recorder.takeSegment(context))!;
  };
  return { editor, dispatch, end, seen };
}

describe("an assistant's text in the evidence", () => {
  it("is one ai-transfer event with the record's id and hash, in a v4 segment", async () => {
    const { editor, dispatch, end } = setup();
    dispatch(editor.state.tr.insertText("a", 1), KEY);
    dispatch(asAiTransfer(editor.state.tr.insertText("Sintetična rečenica.", 2), BINDING));
    dispatch(editor.state.tr.insertText("b", 22), KEY);
    const built = await end();
    expect(built.segment.evidenceSchema).toBe(EVIDENCE_SEGMENT_SCHEMA_V4);
    expect(built.segment.events.map((e) => e.source)).toEqual(["editor", "ai-transfer", "editor"]);
    const [, transfer] = built.segment.events;
    expect(transfer).toMatchObject(BINDING);
    expect(Object.keys(transfer!).sort()).toEqual(["afterDocumentHash", "aiTransferId", "aiTransferSha256", "beforeDocumentHash", "sequence", "source", "steps"]);
  });

  it("never joins two transfers in one event, even close together", async () => {
    const { editor, dispatch, end } = setup();
    dispatch(asAiTransfer(editor.state.tr.insertText("Prvi.", 1), BINDING));
    dispatch(asAiTransfer(editor.state.tr.insertText(" Drugi.", 6), OTHER));
    const built = await end();
    expect(built.segment.events.map((e) => ["aiTransferId" in e ? e.aiTransferId : null, e.source])).toEqual([
      [BINDING.aiTransferId, "ai-transfer"], [OTHER.aiTransferId, "ai-transfer"],
    ]);
  });

  it("without a record is an unattributed event of its own", async () => {
    const { editor, dispatch, end } = setup();
    dispatch(editor.state.tr.insertText("Program.", 1));
    dispatch(asAiTransfer(editor.state.tr.insertText(" Asistent.", 9), null));
    dispatch(editor.state.tr.insertText(" Opet program.", 19));
    const built = await end();
    expect(built.segment.events.map((e) => e.source)).toEqual(["unattributed", "unattributed", "unattributed"]);
    expect(built.segment.evidenceSchema).not.toBe(EVIDENCE_SEGMENT_SCHEMA_V4);
  });

  it("ORIG-REGISTAR-WEB: the old meta key is no transfer and carries no binding", async () => {
    const { editor, dispatch, end } = setup();
    dispatch(editor.state.tr.insertText("Krivotvoreno.", 1).setMeta("aiTransfer$", BINDING));
    const built = await end();
    expect(built.segment.events.map((e) => e.source)).not.toContain("ai-transfer");
    expect(built.segment.events.some((e) => "aiTransferId" in e)).toBe(false);
  });

  it("an older recorder keeps the change and drops the binding", async () => {
    const schema = getSchema(createEditorExtensionsV3());
    const state = EditorState.create({ schema, doc: schema.nodeFromJSON(canonicalToTiptapV3(revisionZeroDocumentV3())) });
    const recorder = new EvidenceRecorder(undefined, 3);
    recordWithSource(recorder, [asAiTransfer(state.tr.insertText("Sintetično.", 1), BINDING)], NO_OBSERVATION, 0);
    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    expect(built.segment.events.map((e) => e.source)).toEqual(["unattributed"]);
    expect(built.segment.evidenceSchema).not.toBe(EVIDENCE_SEGMENT_SCHEMA_V4);
  });

  it("names the inserted text exactly as written, with no normalisation", async () => {
    const text = "Čađa  i šuma, „navod”.";
    const { editor, dispatch, seen } = setup();
    dispatch(asAiTransfer(editor.state.tr.insertText(text, 1), BINDING));
    expect(aiTransferText(seen[0]!)).toBe(text);
    expect(await sha256WebCrypto(aiTransferText(seen[0]!))).toBe(await sha256WebCrypto(text));
  });
});
