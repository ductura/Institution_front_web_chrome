// @vitest-environment jsdom
// ED-POB-132: a field in document v5. The editor opens, keeps, cuts and pastes one; nothing writes one yet.
// The vectors are the shape agreed with the server. Synthetic examples only.
import { createHash } from "node:crypto";
import { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection, type Transaction } from "@tiptap/pm/state";
import { closeHistory, undo } from "@tiptap/pm/history";
import { expect, it } from "vitest";
import examples from "../document/document/field-v5.vectors.json" with { type: "json" };
import { documentWordCountV4 } from "../document/document/consumers-v4";
import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { FIELD_KINDS } from "../document/document/schema";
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
const first = examples.documentsV5[0]!.value;
/** Where the field of `first` stands: after "Vrijednost: ". */
const AT = 13;
const paste = (html: string) => ({ type: "paste", isTrusted: true, clipboardData: { getData: () => html } }) as unknown as ClipboardEvent;

it.each(examples.documentsV5)("preserves $name through opening, writing after it and saving", ({ value, sha256 }) => {
  const editor = open(value);
  try {
    expect(saved(editor)).toEqual(value);
    expect(sha(saved(editor))).toBe(sha256);
    const fields = JSON.stringify(value).match(/"type": ?"field"/g)!.length;
    expect(editor.view.dom.querySelectorAll("span[data-ductura-field]")).toHaveLength(fields);
    editor.view.dispatch(editor.state.tr.insertText("Novo ", 1));
    expect(JSON.stringify(saved(editor)).match(/"type":"field"/g)).toHaveLength(fields);
  } finally { editor.destroy(); }
});

it.each([...examples.rejectedDocumentsV5, ...examples.rejectedAsV4])("refuses $name", ({ value, errors }) => {
  const checked = value.schemaVersion === 4 ? validateDocumentV4(value) : validateDocumentV5(value);
  expect(checked.ok ? [] : checked.errors.map((e) => [e.path, e.code])).toEqual(errors);
});

it("v4 neither has it nor reads it, and a footnote does not hold it", () => {
  expect(tiptapToCanonicalV4(canonicalToTiptapV5(docOf(first))).ok).toBe(false);
  expect(createEditorExtensionsV4().map((extension) => extension.name)).not.toContain("field");
  const note = { type: "footnote", text: "a", content: [{ type: "field", field: "date" }] };
  expect(validateDocumentV5({ ...first, nodes: [{ ...first.nodes[0], children: [note] }] }).ok).toBe(false);
});

it("counts no words", () => {
  expect(documentWordCountV4(docOf(first))).toBe(2);
  expect(documentWordCountV4(docOf({ ...first, nodes: [{ ...first.nodes[0], children: [{ type: "field", field: "date" }] }] }))).toBe(0);
});

it("is taken in a step of format v5 only, in a title too, with its kind checked", () => {
  const step = (content: unknown[]) => [{ stepType: "replace", from: 1, to: 1, slice: { content } }];
  const inBlock = (attrs: object, type: string, item: unknown) =>
    [{ stepType: "replace", from: 0, to: 0, slice: { content: [{ type, attrs: { nodeId: null, ...attrs }, content: [item] }] } }];
  for (const field of FIELD_KINDS) {
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step([{ type: "field", field }]))).toMatchObject({ ok: true });
    expect(parseEditSteps(EDIT_STEP_FORMAT_V4, step([{ type: "field", field }]))).toMatchObject({ ok: false, code: "invalid_node" });
  }
  expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step([{ type: "field", field: "mentor" }]))).toMatchObject({ ok: false, code: "invalid_value" });
  for (const extra of [{ marks: [] }, { attrs: { field: "date" } }, { value: "x" }]) {
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step([{ type: "field", field: "date", ...extra }]))).toMatchObject({ ok: false, code: "unknown_field" });
  }
  const date = { type: "field", field: "date" };
  expect(parseEditSteps(EDIT_STEP_FORMAT_V5, inBlock({ level: 1 }, "heading", date))).toMatchObject({ ok: true });
  expect(parseEditSteps(EDIT_STEP_FORMAT_V4, inBlock({ level: 1 }, "heading", date))).toMatchObject({ ok: false, code: "invalid_node" });
  expect(parseEditSteps(EDIT_STEP_FORMAT_V5, inBlock({ caption: null, language: null }, "codeBlock", date))).toMatchObject({ ok: false, code: "invalid_node" });
});

it.each(examples.removedRanges)("records and replays inserting, removing and undoing $field, with the removed range hashed as agreed", async ({ field, sha256 }) => {
  const zero = revisionZeroDocumentV5();
  const editor = open(zero);
  const recorder = new EvidenceRecorder(undefined, 5);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", (at += 1000)));
  });
  editor.view.dispatch(editor.state.tr.insert(1, editor.schema.nodes.field!.create({ field })));
  editor.view.dispatch(closeHistory(editor.state.tr).delete(1, 2));
  undo(editor.state, editor.view.dispatch);
  // Moved behind a word, and both undone one by one.
  editor.view.dispatch(closeHistory(editor.state.tr).insertText("Riječ ", 1));
  editor.view.dispatch(closeHistory(editor.state.tr).delete(7, 8).insert(1, editor.schema.nodes.field!.create({ field })));
  undo(editor.state, editor.view.dispatch);
  undo(editor.state, editor.view.dispatch);
  expect(saved(editor).nodes[0]).toMatchObject({ children: [{ type: "field", field }] });
  recorder.close();
  const built = (await recorder.takeSegment({ documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
    evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
  const steps = built.segment.events.flatMap((event) => event.steps) as { removedSha256?: string; slice?: { content: unknown[] } }[];
  expect(steps[0]!.slice!.content).toEqual([{ type: "field", field }]);
  expect(steps[1]!.removedSha256).toBe(sha256);
  const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
  expect(JSON.stringify(replayed)).toContain(sha(saved(editor)));
  editor.destroy();
});

it("is cut and pasted whole, and never pasted into v4", () => {
  const editor = open(first);
  try {
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, AT)));
    const { dom } = editor.view.serializeForClipboard(editor.state.selection.content());
    editor.commands.deleteSelection();
    expect(JSON.stringify(saved(editor))).not.toContain('"field"');
    editor.view.pasteHTML(dom.innerHTML, paste(dom.innerHTML));
    expect(saved(editor)).toEqual(first);

    const v4 = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS });
    v4.view.pasteHTML(dom.innerHTML, paste(dom.innerHTML));
    expect(tiptapToCanonicalV4(v4.getJSON()).ok).toBe(true);
    v4.destroy();
  } finally { editor.destroy(); }
});

it("takes no mark from bold over it, and stays when its paragraph becomes a title of any level", () => {
  const editor = open(first);
  try {
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, editor.state.doc.content.size - 1)));
    editor.commands.toggleBold();
    const bold = [{ type: "text", text: "Vrijednost: ", marks: ["bold"] }, { type: "field", field: "date" }, { type: "text", text: ".", marks: ["bold"] }];
    expect(saved(editor).nodes[0]).toMatchObject({ type: "paragraph", children: bold });
    for (const level of [1, 2, 3] as const) {
      expect(editor.commands.setNode("heading", { level })).toBe(true);
      expect(saved(editor).nodes[0]).toMatchObject({ type: "heading", level, children: [{}, { type: "field", field: "date" }, {}] });
    }
  } finally { editor.destroy(); }
});

it.each([
  ["<p>Rok: <span data-field=\"date\">12. svibnja</span> u podne</p>", "Rok: 12. svibnja u podne"],
  ["<h1>A <span data-field=\"chapter\">Uvod</span></h1>", "A Uvod"],
])("keeps the text of another page that names its own fields: %s", (html, text) => {
  const editor = open(revisionZeroDocumentV5());
  try {
    editor.view.pasteHTML(html, paste(html));
    expect(JSON.stringify(saved(editor))).not.toContain('"field"');
    expect(editor.state.doc.textContent).toBe(text);
  } finally { editor.destroy(); }
});

it("is never dropped by a code block: neither made of its paragraph nor joined with it", () => {
  const code = { type: "codeBlock", id: "00000000-0000-4000-8000-0000000000c1", children: [{ type: "text", text: "x = 1", marks: [] }] };
  const alone = open(first);
  const after = open({ ...first, nodes: [code, ...first.nodes] });
  const before = open({ ...first, nodes: [...first.nodes, code] });
  try {
    alone.commands.setTextSelection(3);
    alone.commands.setNode("codeBlock", { language: null, caption: null });
    expect(saved(alone)).toEqual(first);

    // Backspace at the start of the paragraph, and Delete at the end of the code.
    const joined = saved(after);
    const start = after.state.doc.firstChild!.nodeSize + 1;
    after.commands.setTextSelection(start);
    after.commands.joinBackward();
    expect(saved(after)).toEqual(joined);
    after.commands.setTextSelection(start - 2);
    after.commands.joinForward();
    expect(saved(after)).toEqual(joined);
    after.view.dispatch(after.state.tr.join(start - 1));
    expect(saved(after)).toEqual(joined);

    // The other way round the code comes into the paragraph, which keeps its field.
    before.view.dispatch(before.state.tr.join(before.state.doc.firstChild!.nodeSize));
    expect(before.state.doc.childCount).toBe(1);
    expect(JSON.stringify(saved(before)).match(/"type":"field"/g)).toHaveLength(1);
  } finally { [alone, after, before].forEach((editor) => editor.destroy()); }
});
