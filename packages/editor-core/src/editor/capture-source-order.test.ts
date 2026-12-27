// @vitest-environment node
// Undoing the removal or the merge of a source gives it back its place in the list, and the record says the same in the
// steps it has (contract v2 §5.3). Synthetic data only.
import { Editor, type JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V2, EDIT_STEP_FORMAT_V3, EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5 } from "../document/document/edit-step";
import { revisionZeroDocumentV3, revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { sourceListChange, sourceMoveRun } from "../document/document/source-order";
import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV2 } from "./interop-v2";
import { canonicalToTiptapV3 } from "./interop-v3";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "./interop-v4";
import { createEditorExtensionsV2, createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

const context = {
  documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
  evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null,
};
const zero2 = { ...revisionZeroDocumentV3(), schemaVersion: 2 as const };
const forms = {
  2: { zero: zero2, content: canonicalToTiptapV2(zero2 as never), extensions: createEditorExtensionsV2, format: EDIT_STEP_FORMAT_V2 },
  3: { zero: revisionZeroDocumentV3(), content: canonicalToTiptapV3(revisionZeroDocumentV3()), extensions: createEditorExtensionsV3, format: EDIT_STEP_FORMAT_V3 },
  4: { zero: revisionZeroDocumentV4(), content: canonicalToTiptapV4(revisionZeroDocumentV4()), extensions: createEditorExtensionsV4, format: EDIT_STEP_FORMAT_V4 },
  5: { zero: revisionZeroDocumentV5(), content: canonicalToTiptapV5(revisionZeroDocumentV5()), extensions: createEditorExtensionsV5, format: EDIT_STEP_FORMAT_V5 },
} as const;
type Version = keyof typeof forms;
type Source = { id: string; pages?: string };

const idOf = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const listOf = (count: number): Source[] => Array.from({ length: count }, (_, n) => ({
  id: idOf(n), type: "article", title: `Ogledni članak ${n}`, year: 2021,
  authors: [{ kind: "person", family: "Ogledna", given: "Ana" }], journal: "Ogledni časopis",
}));

/** A work with `count` sources, each of the first three cited, and a recorder that sees every change `gap` ms apart. */
function work(version: Version, count: number, gap = 1000) {
  const { zero, content, extensions, format } = forms[version];
  const editor = new Editor({
    element: null, extensions: extensions(), content: content as JSONContent,
    ...(version >= 4 && { enableCoreExtensions: V4_CORE_EXTENSIONS }),
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, version);
  let changes = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", gap * changes++));
  });
  const send = (tr: Transaction) => editor.view.dispatch(closeHistory(tr));
  const sources = () => editor.state.doc.attrs.sources as Source[];
  send(editor.state.tr.setDocAttribute("sources", listOf(count)));
  const cited = editor.state.tr.insertText("Tekst", 1);
  for (let n = 0; n < Math.min(3, count); n++) cited.insert(1, editor.schema.nodes.citation!.create({ sourceId: idOf(n) }));
  send(cited);
  return {
    editor, send, sources, changes: () => changes,
    ids: () => sources().map(({ id }) => id),
    async replayed() {
      editor.destroy();
      recorder.close();
      const built = (await recorder.takeSegment(context))!;
      expect(recorder.pendingEvents).toBe(0);
      expect(recorder.intact).toBe(true);
      expect(await verifyCanonicalEvidencePayloadV2(built.bytes, format)).toMatchObject({ ok: true });
      expect(await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version)))
        .toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
      return built;
    },
  };
}
type Work = ReturnType<typeof work>;

/** The source leaves the list; its citations leave with it or, in a merge, name the source that stays. */
function drop({ editor, sources, send }: Work, id: string, keep?: string) {
  const { tr } = editor.state;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== "citation" || node.attrs.sourceId !== id) return;
    if (keep) tr.setNodeMarkup(tr.mapping.map(pos), undefined, { ...node.attrs, sourceId: keep });
    else tr.delete(tr.mapping.map(pos), tr.mapping.map(pos + 1));
  });
  send(tr.setDocAttribute("sources", sources().filter((s) => s.id !== id)
    .map((s) => (s.id === keep ? { ...s, pages: "3-9" } : s))));
}

describe.each([2, 3, 4, 5] as const)("the order of the sources of a v%i work", (version) => {
  it.each([
    ["the first removed", 0, undefined], ["a middle one removed", 1, undefined],
    ["the first merged", 0, 2], ["a middle one merged", 1, 0], ["the last removed", 3, undefined],
  ] as const)("%s, undone, redone and undone: each change is an event that replays", async (_name, gone, keep) => {
    const w = work(version, 4);
    const whole = w.sources();
    const order = w.ids();
    drop(w, idOf(gone), keep === undefined ? undefined : idOf(keep));
    const without = w.ids();
    expect(without).toEqual(order.filter((id) => id !== idOf(gone)));
    expect(w.editor.commands.undo()).toBe(true);
    expect(w.sources()).toEqual(whole);
    expect(w.editor.commands.redo()).toBe(true);
    expect(w.ids()).toEqual(without);
    expect(w.editor.commands.undo()).toBe(true);
    expect(w.sources()).toEqual(whole);
    const built = await w.replayed();
    expect(w.changes()).toBe(6);
    expect(built.eventCount).toBe(6);
    expect(JSON.parse(new TextDecoder().decode(built.document)).sources.map((s: Source) => s.id)).toEqual(order);
  });

  it("writes only what stands behind the place of the source that came back", async () => {
    const w = work(version, 4);
    drop(w, idOf(1));
    w.editor.commands.undo();
    const last = (await w.replayed()).segment.events.at(-1)!.steps as unknown as { stepType: string; sourceId?: string; source?: Source }[];
    expect(last.flatMap((step) => step.sourceId ?? step.source?.id ?? [])).toEqual([2, 3, 1, 2, 3].map(idOf));
  });

  it("an undo right after the removal is an event of its own", async () => {
    const w = work(version, 4, 10);
    drop(w, idOf(0));
    w.editor.commands.undo();
    expect((await w.replayed()).segment.events).toHaveLength(2);
  });

  it("replays 200 sources with the first one removed and given back", async () => {
    const w = work(version, 200);
    drop(w, idOf(0));
    w.editor.commands.undo();
    const built = await w.replayed();
    expect(built.eventCount).toBe(4);
    expect(built.segment.events[3]!.steps.filter((step) => String((step as { stepType: string }).stepType).startsWith("source"))).toHaveLength(399);
  });
});

describe("the steps of a list of sources", () => {
  const steps = (removed: string[], appended: string[]) => [
    ...removed.map((sourceId) => ({ stepType: "sourceRemove", sourceId, removedSha256: "" })),
    ...appended.map((id) => ({ stepType: "sourceSet", source: { id } })),
  ];

  it("moves nothing while the kept sources stand in order", () => {
    expect(sourceListChange(["a", "b", "c"], ["a", "c", "d"])).toEqual({ removed: ["b"], appended: ["d"], moved: new Set() });
    expect(sourceListChange(["b", "c"], ["a", "b", "c"])).toEqual({ removed: ["b", "c"], appended: ["a", "b", "c"], moved: new Set(["b", "c"]) });
  });

  it("knows a move only by exactly its steps", () => {
    expect(sourceMoveRun(["b", "c"], steps(["b", "c"], ["a", "b", "c"]), 0)).toEqual({ end: 5, moved: new Set(["b", "c"]) });
    // Removed and given back, in any way: it left the work.
    expect(sourceMoveRun(["a", "b"], steps(["b"], ["b"]), 0)).toBeNull();
    expect(sourceMoveRun(["a", "b"], steps(["b", "a"], ["a", "b"]), 0)).toBeNull();
    expect(sourceMoveRun(["a", "b", "c"], steps(["b", "c"], ["c", "d"]), 0)).toBeNull();
    expect(sourceMoveRun(["a"], steps([], ["b"]), 0)).toBeNull();
  });
});
