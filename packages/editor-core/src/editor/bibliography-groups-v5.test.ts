// @vitest-environment node
import { Editor } from "@tiptap/core";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { revisionZeroDocumentV5 } from "../document/document/revision-zero";
import type { CanonicalDocumentV5 } from "../document/document/schema";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

// The groups of the literature list (ED-POB-108): read, kept, recorded and replayed. Invented data only.

const P = "33333333-3333-4333-8333-333333333333";
const doc = (bibliographyGroups?: unknown) =>
  ({
    schemaVersion: 5,
    sources: [],
    nodes: [{ type: "paragraph", id: P, children: [] }],
    ...(bibliographyGroups === undefined ? {} : { bibliographyGroups }),
  }) as unknown as CanonicalDocumentV5;
const editorOf = (content: CanonicalDocumentV5) => {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(content) as object });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
};

describe("the groups of the literature list", () => {
  it("takes the one value and nothing else; v4 does not know the field", () => {
    expect(validateDocumentV5(doc("sourceType"))).toEqual({ ok: true, doc: doc("sourceType") });
    expect(validateDocumentV4({ ...doc("sourceType"), schemaVersion: 4 }).ok).toBe(false);
    for (const value of [null, "", "year", true]) {
      expect(validateDocumentV5(doc(value)), String(value)).toEqual({ ok: false, errors: [{ path: "$.bibliographyGroups", code: "BIBLIOGRAPHY_GROUPS_INVALID" }] });
    }
  });

  it("survives the editor, with and without the field", () => {
    for (const value of [doc("sourceType"), doc()]) {
      const editor = editorOf(value);
      expect(tiptapToCanonicalV5(editor.getJSON())).toEqual({ ok: true, doc: value });
      editor.destroy();
    }
  });

  it("a change and a removal are recorded and replay", async () => {
    const zero = revisionZeroDocumentV5();
    const editor = editorOf(zero);
    const recorder = new EvidenceRecorder(undefined, 5);
    let at = 0;
    editor.on("transaction", ({ transaction }) => {
      if (transaction.docChanged) recorder.record(changeOf([transaction], "editor", (at += 1000)));
    });
    for (const value of ["sourceType", null, "sourceType", "sourceType"]) {
      editor.view.dispatch(editor.state.tr.setDocAttribute("bibliographyGroups", value));
    }
    recorder.close();
    const { segment } = (await recorder.takeSegment({
      documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
      evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
    }))!;
    const final = tiptapToCanonicalV5(editor.getJSON());
    editor.destroy();
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [segment], createBrowserAcademicReplayer(5));
    expect(final).toMatchObject({ ok: true, doc: { bibliographyGroups: "sourceType" } });
    const sha = createHash("sha256").update(canonicalizeJcs((final as unknown as { doc: JcsJsonValue }).doc), "utf8").digest("hex");
    expect(JSON.stringify(replayed)).toContain(sha);
    // The last change set what was already set, so it wrote no step.
    expect(JSON.stringify(segment).match(/bibliographyGroupsSet/g)).toHaveLength(3);
  });

  it("a step is only of format v5, and one that changes nothing is refused", async () => {
    const set = { stepType: "bibliographyGroupsSet", bibliographyGroups: "sourceType" };
    const remove = { stepType: "bibliographyGroupsSet" };
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, [set, remove]).ok).toBe(true);
    expect(parseEditSteps(EDIT_STEP_FORMAT_V4, [set]).ok).toBe(false);
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, [{ ...set, bibliographyGroups: "year" }]).ok).toBe(false);
    const replayer = createBrowserAcademicReplayer(5);
    await expect(replayer.apply(replayer.load(doc("sourceType")), { steps: [set] } as never)).rejects.toThrow();
    await expect(replayer.apply(replayer.load(doc()), { steps: [remove] } as never)).rejects.toThrow();
  });
});
