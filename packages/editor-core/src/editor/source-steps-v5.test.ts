// @vitest-environment node
import { Editor } from "@tiptap/core";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { CITATION_ADDED_FIELDS_V5 } from "../document/document/schema";
import examples from "../document/document/sources-v5.vectors.json" with { type: "json" };
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { removedRangeCanonical } from "../document/forensics/replay/edit-steps-v1-rules";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

const hash = (value: unknown) => createHash("sha256").update(canonicalizeJcs(value as JcsJsonValue)).digest("hex");
const example = (name: string) => examples.documentsV5.find(test => test.name === name)!.value;
const citations = (value: ReturnType<typeof example>) => {
  const block = value.nodes[0];
  if (!block || !("children" in block)) throw new Error("Missing citation paragraph");
  return block.children;
};
const group = citations(example("v5-citation-several-sources"))[0]!;
const extended = example("v5-source-every-field").sources;

it.each(examples.documentsV5)("parses $name as steps in V5 only", ({ value }) => {
  const steps = value.sources.length > 0
    ? value.sources.map(source => ({ stepType: "sourceSet", source }))
    : [{ stepType: "replace", from: 1, to: 1, slice: { content: citations(value) } }];
  expect(parseEditSteps(EDIT_STEP_FORMAT_V5, steps)).toEqual({ ok: true, steps });
  expect(parseEditSteps(EDIT_STEP_FORMAT_V4, steps).ok).toBe(false);
});

it("captures a full source and a grouped citation and replays their exact document", async () => {
  const zero = revisionZeroDocumentV5();
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: canonicalToTiptapV5(zero) as object });
  try {
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    const recorder = new EvidenceRecorder(undefined, 5);
    let at = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all = [transaction, ...appendedTransactions];
      if (all.some(tr => tr.docChanged)) recorder.record(changeOf(all, "editor", (at += 1000)));
    });
    editor.view.dispatch(editor.state.tr.setDocAttribute("sources", extended));
    const { type, ...attrs } = group;
    editor.view.dispatch(editor.state.tr.insert(1, editor.schema.nodes[type]!.create(attrs)));
    recorder.close();
    const built = (await recorder.takeSegment({
      documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
      evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null,
    }))!;
    const final = tiptapToCanonicalV5(editor.getJSON());
    if (!final.ok) throw new Error(JSON.stringify(final.errors));
    expect(final.doc).toMatchObject({ sources: extended, nodes: [{ children: [group] }] });
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
    expect(JSON.stringify(replayed)).toContain(hash(final.doc));
  } finally { editor.destroy(); }
});

it("accepts a legacy citation deletion but never drops a stored locator when matching it", async () => {
  const replay = createBrowserAcademicReplayer(5);
  const remove = async (citation: object) => {
    const work = { schemaVersion: 5, sources: [], nodes: [{ ...example("v5-citation-several-sources").nodes[0], children: [citation] }] };
    const before = await replay.load(work as JcsJsonValue);
    const range = JSON.parse(removedRangeCanonical(before, 1, 2));
    for (const key of CITATION_ADDED_FIELDS_V5) delete range.content[0].attrs[key];
    const steps = [{ stepType: "replace", from: 1, to: 2, removedSha256: hash(range) }];
    return replay.toCanonical(await replay.apply(before, { steps } as never));
  };
  await expect(remove({ type: "citation", sourceId: group.sourceId, locator: "2" })).resolves.toMatchObject({ nodes: [{ children: [] }] });
  await expect(remove(group)).rejects.toThrow();
});
