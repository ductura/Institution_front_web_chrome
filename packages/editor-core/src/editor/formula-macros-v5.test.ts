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

// The formula macros of a work (server v5 §2.27): read, kept, recorded and replayed. Invented data only.

const sha = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const P = "33333333-3333-4333-8333-333333333333";
const macros = [
  { args: 0, body: "\\mathbb{R}", name: "\\R" },
  { args: 1, body: "\\left\\| #1 \\right\\| \\# \\{", name: "\\norm" },
];
const doc = (formulaMacros?: unknown) =>
  ({
    schemaVersion: 5,
    sources: [],
    nodes: [{ type: "paragraph", id: P, children: [] }],
    ...(formulaMacros === undefined ? {} : { formulaMacros }),
  }) as unknown as CanonicalDocumentV5;
const codes = (value: unknown) => {
  const outcome = validateDocumentV5(doc(value));
  return outcome.ok ? [] : outcome.errors.map((error) => `${error.path} ${error.code}`);
};
const one = (extra: Record<string, unknown>) => [{ args: 1, body: "x", name: "\\a", ...extra }];

describe("the list in the document", () => {
  it("takes a valid list and gives it back; v4 does not know the field", () => {
    expect(validateDocumentV5(doc(macros))).toEqual({ ok: true, doc: doc(macros) });
    expect(validateDocumentV4({ ...doc(macros), schemaVersion: 4 }).ok).toBe(false);
  });

  it("refuses what the server refuses", () => {
    const many = Array.from({ length: 101 }, () => one({})[0]);
    for (const value of [[], null, many, ["x"]]) expect(codes(value).join()).toContain("FORMULA_MACROS_INVALID");
    for (const name of ["a", "\\a1", `\\${"a".repeat(33)}`, "\\def", "\\href"]) {
      expect(codes(one({ name }))).toEqual(["$.formulaMacros[0].name FORMULA_MACRO_NAME_INVALID"]);
    }
    expect(codes([...one({}), ...one({})])).toEqual(["$.formulaMacros[1].name FORMULA_MACRO_NAME_INVALID"]);
    for (const args of [-1, 10, 1.5, null]) expect(codes(one({ args }))).toEqual(["$.formulaMacros[0].args FORMULA_MACRO_ARGS_INVALID"]);
    for (const body of ["", "x".repeat(501), "#2", "##", "{", "}{", "\\", "x%y", "^^5c", "\\@x", "\\a", "\\input{x}", "x\ny"]) {
      expect(codes(one({ body })), body).toEqual(["$.formulaMacros[0].body FORMULA_MACRO_BODY_INVALID"]);
    }
    expect(codes(one({ extra: 1 }))).toEqual(["$.formulaMacros[0].extra UNKNOWN_FIELD"]);
  });
});

const editorOf = (content: CanonicalDocumentV5) => {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(content) as object });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
};

describe("the list in the editor and the record", () => {
  it("survives the editor", () => {
    expect(tiptapToCanonicalV5(editorOf(doc(macros)).getJSON())).toEqual({ ok: true, doc: doc(macros) });
    expect(tiptapToCanonicalV5(editorOf(doc()).getJSON())).toEqual({ ok: true, doc: doc() });
  });

  it("a change and a removal are recorded with the hash of the old list and replay", async () => {
    const zero = revisionZeroDocumentV5();
    const editor = editorOf(zero);
    const recorder = new EvidenceRecorder(undefined, 5);
    let at = 0;
    editor.on("transaction", ({ transaction }) => {
      if (transaction.docChanged) recorder.record(changeOf([transaction], "editor", (at += 1000)));
    });
    for (const value of [macros, [macros[0]!], null, macros]) {
      editor.view.dispatch(editor.state.tr.setDocAttribute("formulaMacros", value));
    }
    recorder.close();
    const { segment } = (await recorder.takeSegment({
      documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
      evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
    }))!;
    const final = tiptapToCanonicalV5(editor.getJSON());
    editor.destroy();
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [segment], createBrowserAcademicReplayer(5));
    expect(final).toMatchObject({ ok: true, doc: { formulaMacros: macros } });
    expect(JSON.stringify(replayed)).toContain(sha(canonicalizeJcs((final as unknown as { doc: JcsJsonValue }).doc)));
    const steps = JSON.parse(JSON.stringify(segment)) as unknown;
    expect(JSON.stringify(steps).match(/formulaMacrosSet/g)).toHaveLength(4);
  });

  it("a step of the list is not a step of format v4, and its old hash is checked", async () => {
    const set = { stepType: "formulaMacrosSet", formulaMacros: macros };
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, [set]).ok).toBe(true);
    expect(parseEditSteps(EDIT_STEP_FORMAT_V4, [set]).ok).toBe(false);
    const replayer = createBrowserAcademicReplayer(5);
    for (const step of [set, { ...set, removedSha256: "a".repeat(64) }, { stepType: "formulaMacrosSet", removedSha256: "a".repeat(64) }]) {
      await expect(replayer.apply(replayer.load(doc([macros[0]])), { steps: [step] } as never)).rejects.toThrow();
    }
  });
});
