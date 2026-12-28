// @vitest-environment node
// A citation cited through another work (`via`) or answering a request (`rq`) is recorded in v4 and v5 as in v3
// (contract v3 §3.2; the server reads both fields from a v3 budget on). Synthetic data only.
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5 } from "../document/document/edit-step";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

const context = {
  documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
  evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null,
};
const source = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "book", title: "Ogledna knjiga", year: 2021,
  authors: [{ kind: "person", family: "Ogledna", given: "Ana" }], place: "Zagreb", publisher: "Ogledna naklada",
};
const RQ = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const forms = {
  4: { zero: revisionZeroDocumentV4(), content: canonicalToTiptapV4(revisionZeroDocumentV4()), extensions: createEditorExtensionsV4, format: EDIT_STEP_FORMAT_V4 },
  5: { zero: revisionZeroDocumentV5(), content: canonicalToTiptapV5(revisionZeroDocumentV5()), extensions: createEditorExtensionsV5, format: EDIT_STEP_FORMAT_V5 },
} as const;

describe.each([4, 5] as const)("a citation with `via` or `rq` in a v%i work", (version) => {
  it.each([
    ["via", { via: "Ogledni, 1973" }, { via: "Drugi, 1980" }],
    ["rq", { rq: RQ }, { rq: RQ, locator: "12" }],
  ] as const)("%s: put in, changed, undone and removed, each an event that replays", async (_name, first, second) => {
    const { zero, content, extensions, format } = forms[version];
    const editor = new Editor({ element: null, extensions: extensions(), enableCoreExtensions: V4_CORE_EXTENSIONS, content });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const recorder = new EvidenceRecorder(undefined, version);
    let changes = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all: Transaction[] = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", 1000 * changes++));
    });
    const send = (tr: Transaction) => editor.view.dispatch(closeHistory(tr));
    const cited = () => editor.state.doc.nodeAt(1)!.attrs;

    send(editor.state.tr.setDocAttribute("sources", [source]));
    send(editor.state.tr.insertText("Tekst", 1));
    send(editor.state.tr.insert(1, editor.schema.nodes.citation!.create({ sourceId: source.id, ...first })));
    send(editor.state.tr.setNodeMarkup(1, undefined, { ...cited(), ...second }));
    expect(cited()).toMatchObject(second);
    expect(editor.commands.undo()).toBe(true);
    expect(cited()).toMatchObject(first);
    send(editor.state.tr.delete(1, 2));
    editor.destroy();

    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    expect(changes).toBe(6);
    expect(built.eventCount).toBe(changes);
    const cites = built.segment.events.map((event) => (event.steps as { slice?: { content: unknown[] } }[]).at(-1)?.slice?.content[0]);
    const written = { type: "citation", sourceId: source.id };
    expect([cites[2], cites[3], cites[4]]).toEqual([{ ...written, ...first }, { ...written, ...second }, { ...written, ...first }]);
    expect(await verifyCanonicalEvidencePayloadV2(built.bytes, format)).toMatchObject({ ok: true });
    expect(await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version)))
      .toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
  });
});
