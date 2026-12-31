// @vitest-environment jsdom
// ED-POB-159: a score in document v5. The editor opens, keeps, cuts and pastes one; nothing writes one yet.
// The vectors are the shape agreed with the server. Synthetic examples only.
import { createHash } from "node:crypto";
import { Editor } from "@tiptap/core";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";
import { closeHistory, undo } from "@tiptap/pm/history";
import { expect, it } from "vitest";
import examples from "../document/document/music-v5.vectors.json" with { type: "json" };
import { documentWordCountV4, textBlocksOfV4 } from "../document/document/consumers-v4";
import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

const sha = (value: unknown) => createHash("sha256").update(canonicalizeJcs(value as JcsJsonValue)).digest("hex");
const docOf = (value: unknown) => {
  const checked = validateDocumentV5(value);
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  return checked.doc;
};
const open = (value: unknown) => {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(docOf(value)) as object });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
};
const saved = (editor: Editor) => {
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.doc;
};
const score = examples.documentsV5[0]!.value.nodes[0]!;
const { id: scoreId, ...scoreFields } = score as Record<string, unknown>;
const paste = (html: string) => ({ type: "paste", isTrusted: true, clipboardData: { getData: () => html } }) as unknown as ClipboardEvent;
const selectFirst = (editor: Editor) => editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));

it.each(examples.documentsV5)("preserves $name through opening, writing beside it and saving", ({ value, sha256 }) => {
  const editor = open(value);
  try {
    expect(saved(editor)).toEqual(value);
    expect(sha(saved(editor))).toBe(sha256);
    editor.view.dispatch(editor.state.tr.insertText("Novi ", 2));
    expect(saved(editor).nodes[0]).toEqual(value.nodes[0]);
    expect(editor.view.dom.querySelector("pre code")!.textContent).toBe((value.nodes[0] as { source: string }).source);
  } finally { editor.destroy(); }
});

it.each([...examples.rejectedDocumentsV5, ...examples.rejectedAsV4])("refuses $name", ({ value, errors }) => {
  const checked = value.schemaVersion === 4 ? validateDocumentV4(value) : validateDocumentV5(value);
  expect(checked.ok ? [] : checked.errors.map((e) => [e.path, e.code])).toEqual(errors);
});

it("does not stand in a box, and v4 neither has it nor reads it", () => {
  const box = { type: "box", id: "22222222-2222-4222-8222-222222222222", kind: "definition", children: [score] };
  expect(validateDocumentV5({ schemaVersion: 5, sources: [], nodes: [box] }).ok).toBe(false);
  expect(tiptapToCanonicalV4(canonicalToTiptapV5(docOf(examples.documentsV5[0]!.value))).ok).toBe(false);
  expect(createEditorExtensionsV4().map((extension) => extension.name)).not.toContain("music");
});

it("counts no words and holds no text of the author", () => {
  const doc = docOf(examples.documentsV5[0]!.value);
  expect(textBlocksOfV4(doc)).toEqual([{ kind: "paragraph", text: "Tekst" }]);
  expect(documentWordCountV4(doc)).toBe(1);
});

it("is taken in a step of format v5 only, with its fields checked", () => {
  const step = (node: Record<string, unknown>) =>
    [{ stepType: "replace", from: 0, to: 1, removedSha256: "b".repeat(64), slice: { content: [{ ...node, nodeId: scoreId }] } }];
  const { caption: _caption, ...plain } = scoreFields;
  for (const node of [scoreFields, plain]) expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step(node))).toMatchObject({ ok: true });
  expect(parseEditSteps(EDIT_STEP_FORMAT_V4, step(scoreFields))).toMatchObject({ ok: false, code: "invalid_node" });
  for (const bad of [{ caption: null }, { caption: "" }, { notation: "midi" }, { source: " \n" }, { source: "X:1\u0000" }]) {
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step({ ...scoreFields, ...bad }))).toMatchObject({ ok: false, code: "invalid_value" });
  }
  expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step({ ...scoreFields, title: "Naslov" }))).toMatchObject({ ok: false, code: "unknown_field" });
});

it("records and replays inserting, changing, removing and undoing, with the removed range hashed whole", async () => {
  const zero = revisionZeroDocumentV5();
  const editor = open(zero);
  const recorder = new EvidenceRecorder(undefined, 5);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", (at += 1000)));
  });
  const { type: _type, ...fields } = scoreFields;
  editor.view.dispatch(editor.state.tr.insert(0, editor.schema.nodes.music!.create({ nodeId: scoreId, ...fields })));
  const nodeId = editor.state.doc.firstChild!.attrs.nodeId as string;
  const attrs = { ...editor.state.doc.firstChild!.attrs, source: "X:1\nK:G\nGABc|", caption: null };
  editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, attrs));
  expect(saved(editor).nodes[0]).toEqual({ type: "music", id: nodeId, notation: "abc", source: attrs.source });
  editor.view.dispatch(closeHistory(editor.state.tr).delete(0, 1));
  expect(saved(editor).nodes.map((node) => node.type)).toEqual(["paragraph"]);
  undo(editor.state, editor.view.dispatch);
  // Dragged below the paragraph, then a word written, then both undone.
  const moved = editor.state.doc.firstChild!;
  const last = editor.state.doc.content.size - 1;
  editor.view.dispatch(closeHistory(editor.state.tr).delete(0, 1).insert(last, moved));
  expect(saved(editor).nodes.map((node) => node.type)).toEqual(["paragraph", "music"]);
  editor.view.dispatch(closeHistory(editor.state.tr).insertText("Riječ", 1));
  undo(editor.state, editor.view.dispatch);
  undo(editor.state, editor.view.dispatch);
  expect(saved(editor).nodes[0]).toEqual({ type: "music", id: nodeId, notation: "abc", source: attrs.source });
  recorder.close();
  const built = (await recorder.takeSegment({ documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
    evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
  const steps = built.segment.events.flatMap((event) => event.steps) as { removedSha256?: string; slice?: { content: unknown[] } }[];
  expect(steps[0]!.slice!.content).toEqual([{ ...scoreFields, nodeId: null }]);
  // The same fields the other atom blocks sign: every attribute of the node, a missing caption as null.
  const range = (node: Record<string, unknown>) => sha({ content: [{ type: "music", attrs: node }] });
  const hashes = steps.flatMap((step) => step.removedSha256 ?? []);
  expect(hashes).toContain(range({ nodeId, notation: "abc", source: score.source, caption: "Ljestvica" }));
  expect(hashes).toContain(range(attrs));
  const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
  expect(JSON.stringify(replayed)).toContain(sha(saved(editor)));
  editor.destroy();
});

it("is cut and pasted whole, its lines kept, and never pasted into v4", () => {
  const editor = open(examples.documentsV5[0]!.value);
  try {
    selectFirst(editor);
    const { dom } = editor.view.serializeForClipboard(editor.state.selection.content());
    editor.commands.deleteSelection();
    expect(JSON.stringify(saved(editor))).not.toContain("music");
    editor.view.pasteHTML(dom.innerHTML, paste(dom.innerHTML));
    expect(saved(editor).nodes.filter((node) => node.type === "music")).toEqual([{ ...score, id: expect.any(String) }]);

    const v4 = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS });
    v4.view.pasteHTML(dom.innerHTML, paste(dom.innerHTML));
    expect(tiptapToCanonicalV4(v4.getJSON()).ok).toBe(true);
    v4.destroy();
  } finally { editor.destroy(); }
});

it("is left as it is by the command that tidies the fields of a block", () => {
  const editor = open(examples.documentsV5[0]!.value);
  try {
    expect(editor.commands.updateBlockAtomAt(0, { caption: "Druga" })).toBe(false);
    selectFirst(editor);
    expect(editor.commands.updateBlockAtom({ caption: "Druga" })).toBe(false);
    expect(saved(editor)).toEqual(examples.documentsV5[0]!.value);
  } finally { editor.destroy(); }
});
