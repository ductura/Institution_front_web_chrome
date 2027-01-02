// @vitest-environment node
import { Editor, getSchema } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { REVISION_ZERO_V5_JCS, REVISION_ZERO_V5_SHA256, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { validateDocumentV5 } from "../document/document/validate-v4";
import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { createHash } from "node:crypto";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { listItemEnterV5, pastedListLevel, shiftListLevel } from "./extensions-v5";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { textBlockEnter } from "./text-block";
import { createEditorExtensionsV4, createEditorExtensionsV5, sheetSchemaVersion } from "./schema";

// Document v5 (ED-OGL-POPISI): capture and replay of nested lists, alignment,
// indent and strike, recorded from a headless editor as in the app. Synthetic data only.

const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};
const zero = revisionZeroDocumentV5();

function editorV5(content: unknown = canonicalToTiptapV5(zero)) {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: content as object });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

async function run(edit: (editor: Editor, state: () => EditorState, record: (tr: Transaction) => void) => void) {
  const editor = editorV5();
  const recorder = new EvidenceRecorder(undefined, 5);
  let at = 0;
  let changes = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    recorder.record(changeOf(all, "editor", at));
    changes += 1;
    at += 1000;
  });
  edit(editor, () => editor.state, (tr) => editor.view.dispatch(tr));
  recorder.close();
  const built = (await recorder.takeSegment(context))!;
  expect({ events: built.eventCount, failure: (recorder as unknown as { failure: unknown }).failure }).toEqual({ events: changes, failure: null });
  const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
  const final = tiptapToCanonicalV5(editor.getJSON());
  editor.destroy();
  return { built, replayed, final };
}

/** Turns the document into three ordered items, typed and split by Enter as in the editor. */
function threeItems(editor: Editor, state: () => EditorState, record: (tr: Transaction) => void) {
  record(state().tr.insertText("Prvi", 1));
  record(state().tr.setBlockType(1, 1, state().schema.nodes.orderedItem!));
  for (const text of ["Drugi", "Treći"]) {
    record(state().tr.setSelection(TextSelection.atEnd(state().doc)));
    expect(listItemEnterV5(editor)).toBe(true);
    record(state().tr.insertText(text));
  }
}

function selectIn(editor: Editor, index: number) {
  let pos = 0;
  editor.state.doc.forEach((_node, offset, i) => { if (i === index) pos = offset + 1; });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)));
}

describe("document v5 capture and replay", () => {
  it("records Enter, a delete across blocks and undo on formatted blocks", async () => {
    const layout = { lineSpacing: 150, border: { sides: ["top"], style: "single", width: 8 } };
    const { built, replayed, final } = await run((editor, state, record) => {
      record(state().tr.insertText("Prvi", 1));
      record(state().tr.setNodeMarkup(0, undefined, { ...state().doc.firstChild!.attrs, layout }));
      record(state().tr.setSelection(TextSelection.atEnd(state().doc)));
      expect(textBlockEnter(editor, "paragraph") || editor.commands.splitBlock()).toBe(true);
      record(state().tr.insertText("Drugi"));
      record(state().tr.delete(3, state().doc.content.size - 3));
      expect(editor.commands.undo()).toBe(true);
    });
    expect(final.ok).toBe(true);
    if (!final.ok) return;
    expect(replayed).toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
    expect(JSON.parse(new TextDecoder().decode(built.document))).toEqual(final.doc);
    expect(final.doc.nodes).toMatchObject([{ layout }, { layout }]);
  });

  it("revision zero v5 hashes to its constant", () => {
    expect(createHash("sha256").update(REVISION_ZERO_V5_JCS, "utf8").digest("hex")).toBe(REVISION_ZERO_V5_SHA256);
    expect(sheetSchemaVersion(5)).toBe(5);
  });

  it("replays an indent ending at the next item, its undo and redo with the original ids", async () => {
    const { built, replayed, final } = await run((editor, state, record) => {
      threeItems(editor, state, record);
      const before = state().doc;
      const ids = before.children.map(node => node.attrs.nodeId);
      expect(new Set(ids).size).toBe(3);
      const third = before.child(0).nodeSize + before.child(1).nodeSize + 1;
      record(state().tr.setSelection(TextSelection.create(before, third, 1)));
      expect(shiftListLevel(editor, 1)).toBe(true);
      const after = state().doc;
      expect(after.children.map(node => node.attrs.level)).toEqual([1, 1, null]);
      expect(after.children.map(node => node.attrs.nodeId)).toEqual(ids);
      expect(after.child(2)).toBe(before.child(2));
      expect(editor.commands.undo()).toBe(true);
      expect(state().doc.eq(before)).toBe(true);
      expect(editor.commands.redo()).toBe(true);
      expect(state().doc.eq(after)).toBe(true);
    });
    expect(replayed).toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
    expect(JSON.parse(new TextDecoder().decode(built.document))).toEqual(final.ok && final.doc);
  });

  it("replays a nested list built with Tab and Shift+Tab to the final state", async () => {
    const { built, replayed, final } = await run((editor, state, record) => {
      threeItems(editor, state, record);
      selectIn(editor, 1);
      expect(shiftListLevel(editor, 1)).toBe(true);
      selectIn(editor, 2);
      expect(shiftListLevel(editor, 1)).toBe(true);
      expect(shiftListLevel(editor, 1)).toBe(true);
      // The cap is level 8: a further Tab changes nothing.
      for (let at = 2; at < 10; at += 1) expect(shiftListLevel(editor, 1)).toBe(true);
      selectIn(editor, 1);
      expect(shiftListLevel(editor, -1)).toBe(true);
      expect(shiftListLevel(editor, 1)).toBe(true);
    });
    expect(built.segment.initialDocumentHash).toBe(REVISION_ZERO_V5_SHA256);
    expect(built.segment.captureContext.transactionFormat).toBe(EDIT_STEP_FORMAT_V5);
    expect(await verifyCanonicalEvidencePayloadV2(built.bytes, EDIT_STEP_FORMAT_V5)).toMatchObject({ ok: true });
    expect(replayed).toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
    expect(final.ok && final.doc.nodes.map((node) => [node.type, (node as { level?: number }).level])).toEqual([
      ["orderedItem", undefined], ["orderedItem", 1], ["orderedItem", 8],
    ]);
    expect(JSON.parse(new TextDecoder().decode(built.document))).toEqual(final.ok && final.doc);
  });

  it.each(["bulletItem", "orderedItem"])("Enter at the start keeps the original nested %s and its id", async (type) => {
    const { replayed } = await run((editor, state, record) => {
      record(state().tr.insertText("Prvi", 1));
      record(state().tr.setBlockType(1, 1, state().schema.nodes[type]!, { level: 2 }));
      selectIn(editor, 0);
      const original = state().doc.child(0);
      expect(listItemEnterV5(editor)).toBe(true);
      expect(state().doc.child(0).type.name).toBe(type);
      expect(state().doc.child(0).attrs.level).toBe(2);
      expect(state().doc.child(0).attrs.nodeId).not.toBe(original.attrs.nodeId);
      expect(state().doc.child(1).eq(original)).toBe(true);
      selectIn(editor, 0);
      expect(listItemEnterV5(editor)).toBe(true);
      expect(state().doc.child(0).attrs.level).toBe(1);
      expect(editor.commands.undo()).toBe(true);
      expect(state().doc.child(0).attrs.level).toBe(2);
      expect(state().doc.child(1).eq(original)).toBe(true);
    });
    expect(replayed).toMatchObject({ ok: true });
  });

  it("replays alignment, indent and strike", async () => {
    const { built, replayed } = await run((_editor, state, record) => {
      record(state().tr.insertText("Ogledni tekst", 1));
      record(state().tr.setNodeMarkup(0, undefined, { ...state().doc.child(0).attrs, align: "center", indent: 2 }));
      record(state().tr.addMark(1, 6, state().schema.marks.strike!.create()));
      record(state().tr.addMark(1, 6, state().schema.marks.underline!.create()));
    });
    expect(replayed).toMatchObject({ ok: true });
    const doc = JSON.parse(new TextDecoder().decode(built.document));
    expect(doc.nodes[0]).toMatchObject({ align: "center", indent: 2, children: [{ text: "Ogled", marks: ["underline", "strike"] }, { text: "ni tekst" }] });
    expect(validateDocumentV5(doc).ok).toBe(true);
  });

  // EVID-DROP-NOVI-BLOK: text dropped below a heading and after the last block lands as paragraphs of their own;
  // as prosemirror-view does, the parsed paragraph is open on both sides and replaceRange closes it between blocks.
  it("replays paragraphs dropped between blocks and after the last block", async () => {
    const dropped = (state: () => EditorState, text: string) =>
      Slice.maxOpen(Fragment.from(state().schema.nodes.paragraph!.create(null, state().schema.text(text))));
    const { built, replayed, final } = await run((_editor, state, record) => {
      record(state().tr.insertText("Uvod", 1));
      record(state().tr.setBlockType(1, 1, state().schema.nodes.heading!, { level: 2 }));
      const end = state().doc.content.size;
      record(state().tr.replaceRange(end, end, dropped(state, "Ispusteno na kraju")));
      const below = state().doc.child(0).nodeSize;
      record(state().tr.replaceRange(below, below, dropped(state, "Ispusteno ispod naslova")));
      expect(state().doc.childCount).toBe(3);
    });
    expect(replayed).toMatchObject({ ok: true });
    expect(final.ok).toBe(true);
    const doc = JSON.parse(new TextDecoder().decode(built.document));
    expect(doc).toEqual(final.ok && final.doc);
    expect(doc.nodes.map((node: { type: string }) => node.type)).toEqual(["heading", "paragraph", "paragraph"]);
    expect(validateDocumentV5(doc).ok).toBe(true);
  });

  // Contract v5 §9: the server keeps a written `level: 0` or `indent: 0` as a field of the document, so an editor
  // that wrote one would sign another hash than the server computes, and the whole record would be refused.
  it.each(["bulletItem", "orderedItem", "paragraph"])("a %s at its default is recorded without a value", async (type) => {
    const { built, replayed } = await run((editor, state, record) => {
      record(state().tr.insertText("Prvi", 1));
      record(state().tr.setBlockType(1, 1, state().schema.nodes[type === "paragraph" ? "bulletItem" : type]!, { level: 1 }));
      if (type === "paragraph") record(state().tr.setBlockType(1, 1, state().schema.nodes.paragraph!));
      else expect(shiftListLevel(editor, -1)).toBe(true);
    });
    expect(replayed).toMatchObject({ ok: true });
    const last = built.segment.events.at(-1)!.steps[0] as { slice: { content: { type: string; attrs: Record<string, unknown> }[] } };
    const { nodeId: _id, ...attrs } = last.slice.content[0]!.attrs;
    expect(attrs).toEqual(type === "paragraph" ? { align: null, definition: null, indent: null, layout: null, variantGroup: null }
      : { layout: null, level: null, listStyle: null, ...(type === "orderedItem" ? { start: null } : { checked: null, marker: null }) });
    const first = JSON.parse(new TextDecoder().decode(built.document)).nodes[0];
    expect(first).not.toHaveProperty(type === "paragraph" ? "indent" : "level");
    expect(first).not.toHaveProperty("listStyle");
    expect(first).not.toHaveProperty("start");
  });

  it("replays an explicit list start and style through a level change", async () => {
    const { built, replayed } = await run((editor, state, record) => {
      record(state().tr.insertText("Prvi", 1));
      record(state().tr.setBlockType(1, 1, state().schema.nodes.orderedItem!, { listStyle: "upperRomanDot", start: 4 }));
      expect(shiftListLevel(editor, 1)).toBe(true);
      record(state().tr.setSelection(TextSelection.atEnd(state().doc)));
      expect(listItemEnterV5(editor)).toBe(true);
      record(state().tr.insertText("Drugi"));
    });
    expect(replayed).toMatchObject({ ok: true });
    const nodes = JSON.parse(new TextDecoder().decode(built.document)).nodes;
    expect(nodes[1]).toMatchObject({ type: "orderedItem", level: 1, listStyle: "upperRomanDot" });
    expect(nodes[1]).not.toHaveProperty("start");
    expect(nodes[0]).toMatchObject({
      type: "orderedItem", level: 1, listStyle: "upperRomanDot", start: 4,
    });
  });

  it("Tab outside a list and on a table changes no level", () => {
    const editor = editorV5();
    editor.view.dispatch(editor.state.tr.insertText("Odlomak", 1));
    expect(shiftListLevel(editor, 1)).toBe(false);
    const { table } = editor.state.schema.nodes;
    editor.view.dispatch(editor.state.tr.insert(editor.state.doc.content.size, table!.create()));
    const at = editor.state.doc.content.size - editor.state.doc.lastChild!.nodeSize;
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at)));
    const before = editor.state.doc.toJSON();
    expect(shiftListLevel(editor, 1)).toBe(false);
    expect(editor.state.doc.toJSON()).toEqual(before);
    editor.destroy();
  });

  it("the v4 step format refuses every v5 field, v5 takes them", () => {
    const level = { stepType: "replaceAround", from: 0, to: 5, gapFrom: 1, gapTo: 4, insert: 1, structure: true,
      slice: { content: [{ type: "orderedItem", attrs: { level: 1, nodeId: null } }] } };
    const strike = { stepType: "addMark", from: 1, to: 2, mark: { type: "strike" } };
    for (const step of [level, strike]) {
      expect(parseEditSteps(EDIT_STEP_FORMAT_V4, [step]).ok).toBe(false);
      expect(parseEditSteps(EDIT_STEP_FORMAT_V5, [step])).toMatchObject({ ok: true });
    }
    const tooDeep = { ...level, slice: { content: [{ type: "orderedItem", attrs: { level: 9, nodeId: null } }] } };
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, [tooDeep]).ok).toBe(false);
  });

  it("a pasted nested ul/ol becomes levels in v5 (at most 8) and stays flat in v4", () => {
    // The node environment has no DOM: a stub with what pastedListLevel reads (tag, parent, data-level).
    type Stub = { tagName: string; parentElement: Stub | null; getAttribute: (name: string) => string | null };
    const el = (tagName: string, parentElement: Stub | null, level: string | null = null): Stub =>
      ({ tagName, parentElement, getAttribute: (name) => (name === "data-level" ? level : null) });
    const nest = (tags: string[]) => tags.reduce<Stub | null>((parent, tag) => el(tag, parent), null)!;
    const at = (stub: Stub) => pastedListLevel(stub as unknown as HTMLElement);
    expect(at(nest(["BODY", "UL", "LI"]))).toBe(0);
    expect(at(nest(["BODY", "OL", "LI", "UL", "LI"]))).toBe(1);
    expect(at(nest(["BODY", "UL", "LI", "OL", "LI", "UL", "LI"]))).toBe(2);
    expect(at(nest(["BODY", "UL", "LI", "UL", "LI", "UL", "LI", "UL", "LI"]))).toBe(3);
    expect(at(nest(["BODY", "P"]))).toBe(0);
    // Our own copied HTML keeps its level; a level above the cap is cut to it.
    expect(at(el("LI", nest(["BODY", "OL"]), "1"))).toBe(1);
    expect(at(el("LI", nest(["BODY", "OL"]), "12"))).toBe(8);
    // v4 has no level: its list items carry no such attribute, so a paste there stays flat.
    const v4 = getSchema(createEditorExtensionsV4());
    const v5 = getSchema(createEditorExtensionsV5());
    for (const type of ["bulletItem", "orderedItem"]) {
      expect(Object.keys(v4.nodes[type]!.spec.attrs ?? {})).not.toContain("level");
      expect(Object.keys(v5.nodes[type]!.spec.attrs ?? {})).toContain("level");
    }
  });

  it("round-trips every v5 field through the editor JSON", () => {
    const doc = {
      schemaVersion: 5 as const, sources: [], nodes: [
        { type: "paragraph", id: "11111111-1111-4111-8111-111111111111", align: "justify", indent: 1, children: [{ type: "text", text: "a", marks: ["strike"] }] },
        { type: "bulletItem", id: "22222222-2222-4222-8222-222222222222", level: 2, children: [{ type: "text", text: "b", marks: [] }] },
        { type: "image", id: "33333333-3333-4333-8333-333333333333", widthPercent: 50, align: "center", landscape: false, alt: "Ogledni opis" },
        { type: "table", id: "44444444-4444-4444-8444-444444444444", rows: [["a"]], header: true, stripes: false, landscape: false },
      ],
    };
    const checked = validateDocumentV5(doc);
    expect(checked.ok).toBe(true);
    const editor = editorV5(canonicalToTiptapV5(checked.ok ? checked.doc : (undefined as never)));
    const back = tiptapToCanonicalV5(editor.getJSON());
    editor.destroy();
    expect(back).toEqual({ ok: true, doc: checked.ok && checked.doc });
  });
});

describe("paragraph styles (v5 §2.24)", () => {
  const STYLE = "77777777-7777-4777-8777-000000000001";
  const styles = [{ align: "center", id: STYLE, marks: ["bold"], name: "Istaknuto" }];

  it("records the list and the paragraph that names it, and replays to the same bytes", async () => {
    const { built, replayed, final } = await run((_editor, state, record) => {
      record(state().tr.insertText("Ogledni tekst", 1));
      record(state().tr.setDocAttribute("paragraphStyles", styles));
      record(state().tr.setNodeMarkup(0, undefined, { ...state().doc.child(0).attrs, style: STYLE }));
    });
    expect(final.ok).toBe(true);
    if (!final.ok) return;
    expect(replayed).toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
    expect(JSON.parse(new TextDecoder().decode(built.document))).toEqual(final.doc);
    expect(final.doc).toMatchObject({ paragraphStyles: styles, nodes: [{ style: STYLE }] });
    // Reopened from what was saved, the work has them again.
    const reopened = editorV5(canonicalToTiptapV5(final.doc));
    expect(tiptapToCanonicalV5(reopened.getJSON())).toEqual(final);
    reopened.destroy();
  });

  it("a paragraph without a style writes none", async () => {
    const { built } = await run((_editor, state, record) => {
      record(state().tr.insertText("Ogledni tekst", 1));
      record(state().tr.setNodeMarkup(0, undefined, { ...state().doc.child(0).attrs, align: "center" }));
    });
    expect(new TextDecoder().decode(built.bytes)).not.toContain('"style"');
  });
});
