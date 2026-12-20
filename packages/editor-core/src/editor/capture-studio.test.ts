import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { createEditorExtensionsV4 } from "./schema";
import { EvidenceRecorder } from "./capture";
import { asStudioImport, NO_OBSERVATION, recordWithSource, sourceOfChange } from "./source";
import { revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { canonicalToTiptapV4 } from "./interop-v4";

const receipt = {
  importId: "00000000-0000-4000-8000-0000000000a1",
  importManifestSha256: "e".repeat(64),
};
const context = {
  documentId: "rad", sessionId: "sesija", segmentId: "odsjecak", evidenceProfileId: "standard-v1",
  sequenceFrom: 1, predecessorSegmentHash: null,
};

describe("Studio import boundary", () => {
  it("isolates the command even beside other program edits and ignores a stray key", async () => {
    const schema = getSchema(createEditorExtensionsV4());
    let state = EditorState.create({ schema, doc: schema.nodeFromJSON(canonicalToTiptapV4(revisionZeroDocumentV4())) });
    const recorder = new EvidenceRecorder(undefined, 4);
    for (const [at, text] of ["X", "Y", "Z"].entries()) {
      const tr = state.tr.insertText(text, at + 1);
      const observation = at === 1 ? { ...NO_OBSERVATION, keyedInput: true } : NO_OBSERVATION;
      if (at === 1) {
        expect(sourceOfChange([tr.setMeta("studio", true)], observation)).toBe("editor");
        const binding = { ...receipt };
        asStudioImport(tr, binding);
        // A later mutation of the transport object cannot change the event.
        binding.importManifestSha256 = "0".repeat(64);
      }
      recordWithSource(recorder, [tr], observation, at);
      state = state.apply(tr);
    }
    recorder.close();
    const built = await recorder.takeSegment(context);
    expect(built?.segment.evidenceSchema).toBe("ductus-evidence-segment-v4");
    expect(built?.segment.events.map(event => event.source)).toEqual(["unattributed", "import", "unattributed"]);
    expect(built?.segment.events[1]).toMatchObject(receipt);
    expect(Object.keys(built!.segment.events[1]!).sort()).toEqual([
      "afterDocumentHash", "beforeDocumentHash", "importId", "importManifestSha256", "sequence", "source", "steps",
    ]);
  });

  it("does not accept transaction metadata as a receipt", async () => {
    const schema = getSchema(createEditorExtensionsV4());
    const state = EditorState.create({ schema, doc: schema.nodeFromJSON(canonicalToTiptapV4(revisionZeroDocumentV4())) });
    const recorder = new EvidenceRecorder(undefined, 4);
    recordWithSource(recorder, [state.tr.insertText("A", 1).setMeta("studio", receipt)], NO_OBSERVATION, 0);
    recorder.close();
    const built = await recorder.takeSegment(context);
    expect(built?.segment.events.map((event) => event.source)).toEqual(["unattributed"]);
    expect(new TextDecoder().decode(built?.bytes)).not.toContain(receipt.importId);
  });

  it("binds two consecutive receipts independently in the canonical bytes", async () => {
    const schema = getSchema(createEditorExtensionsV4());
    let state = EditorState.create({ schema, doc: schema.nodeFromJSON(canonicalToTiptapV4(revisionZeroDocumentV4())) });
    const recorder = new EvidenceRecorder(undefined, 4);
    const second = { importId: "00000000-0000-4000-8000-0000000000a2", importManifestSha256: "b".repeat(64) };
    for (const [i, binding] of [receipt, second].entries()) {
      const tr = asStudioImport(state.tr.insertText("B", i + 1), binding);
      recordWithSource(recorder, [tr], NO_OBSERVATION, i);
      state = state.apply(tr);
    }
    const built = (await recorder.takeSegment(context))!;
    const json = new TextDecoder().decode(built.bytes);
    expect(JSON.parse(json).events).toMatchObject([{ ...receipt, source: "import" }, { ...second, source: "import" }]);
    const digest = async (text: string) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).toString("hex");
    expect(await digest(json)).toBe(built.sha256);
    expect(await digest(json.replace(receipt.importManifestSha256, second.importManifestSha256))).not.toBe(built.sha256);
  });
});
