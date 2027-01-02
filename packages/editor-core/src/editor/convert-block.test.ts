// @vitest-environment node
/**
 * ED-POB-99: a conversion keeps every word, tells what the new form cannot carry before anything changes, is one step of
 * undo, and is recorded so that the work replays to the same document. Synthetic text only.
 */
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5 } from "../document/document/edit-step";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { commentHighlightKey, commentHighlightPlugin } from "./comment-anchor";
import { convertTargets, currentKind, planConversion as planWith, type ConvertTarget, type OriginIn, type Separator } from "./convert-block";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "./interop-v4";
import { createEditorExtensions, createEditorExtensionsV2, createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

const context = { documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni", evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null };

/** Every text here is typed, unless a test says otherwise. */
const planConversion = (state: EditorState, target: ConvertTarget, origin: OriginIn = () => "typed", separator?: Separator) => planWith(state, target, origin, separator);

function open(version: 4 | 5 = 4) {
  const zero = version === 4 ? revisionZeroDocumentV4() : revisionZeroDocumentV5();
  const editor = new Editor({
    element: null, enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: version === 4 ? createEditorExtensionsV4() : createEditorExtensionsV5(),
    content: version === 4 ? canonicalToTiptapV4(zero as never) : canonicalToTiptapV5(zero as never),
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, version);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", at += 1000));
  });
  return {
    editor,
    lines(...texts: string[]) { texts.forEach((text, i) => { if (i) editor.commands.splitBlock(); if (text) editor.view.dispatch(editor.state.tr.insertText(text)); }); },
    all() { const { doc } = editor.state; editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, 1, doc.content.size - 1))); },
    /** The first atom block of the work, selected as a click on it does. */
    pick(name: string) { let pos = -1; editor.state.doc.forEach((node, offset) => { if (node.type.name === name) pos = offset; }); editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos))); },
    to(target: ConvertTarget) {
      const plan = planConversion(editor.state, target);
      if (plan.blocked === null) editor.view.dispatch(plan.tr);
      return plan.blocked ?? plan.losses;
    },
    kinds: () => editor.state.doc.children.map((node) => (node.textContent ? `${node.type.name}:${node.textContent}` : node.type.name)),
    ids: () => { const out: string[] = []; editor.state.doc.descendants((node) => { if (node.isTextblock) out.push(node.attrs.nodeId as string); }); return out; },
    async replays() {
      recorder.close();
      const built = await recorder.takeSegment(context);
      expect(recorder.intact).toBe(true);
      expect(await verifyCanonicalEvidencePayloadV2(built!.bytes, version === 4 ? EDIT_STEP_FORMAT_V4 : EDIT_STEP_FORMAT_V5)).toMatchObject({ ok: true });
      expect(await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built!.segment], createBrowserAcademicReplayer(version)))
        .toMatchObject({ ok: true, canonicalDocument: new TextDecoder().decode(built!.document) });
    },
  };
}

describe.each([4, 5] as const)("a conversion in a v%i work", (version) => {
  const TARGETS = convertTargets(open(version).editor.state).filter((target) => target !== "table");

  it.each(TARGETS)("to %s and on to every other kind keeps the text and the ids, undoes in one step and replays", async (first) => {
    const sheet = open(version);
    sheet.lines("Prvi redak", "Drugi redak");
    sheet.all();
    const ids = sheet.ids();
    const text = () => sheet.editor.state.doc.textContent;
    if (first !== "paragraph") expect(sheet.to(first)).toEqual([]);
    for (const next of TARGETS) {
      if (currentKind(sheet.editor.state) === next) continue;
      const before = sheet.editor.getJSON();
      expect(sheet.to(next)).toEqual([]);
      expect(currentKind(sheet.editor.state)).toBe(next);
      expect(text()).toBe("Prvi redakDrugi redak");
      expect(sheet.ids()).toEqual(ids);
      sheet.editor.commands.undo();
      expect(sheet.editor.getJSON()).toEqual(before);
      sheet.editor.commands.redo();
      sheet.all();
    }
    await sheet.replays();
  });

  it("makes rows of lines with | and lines of a table, with its title and source", async () => {
    const sheet = open(version);
    sheet.lines("Uvod", "Grad | Broj", "Zadar | 2 | luka", "Kraj");
    const { doc } = sheet.editor.state;
    sheet.editor.view.dispatch(sheet.editor.state.tr.setSelection(TextSelection.create(doc, doc.child(0).nodeSize + 3, doc.content.size - doc.child(3).nodeSize - 3)));
    const before = sheet.editor.getJSON();
    expect(sheet.to("table")).toEqual(["cellOrigin"]);
    expect(sheet.kinds()).toEqual(["paragraph:Uvod", "table", "paragraph:Kraj"]);
    expect(sheet.editor.state.doc.child(1).attrs).toMatchObject({ header: true, rows: [["Grad", "Broj", ""], ["Zadar", "2", "luka"]] });
    sheet.editor.commands.undo();
    expect(sheet.editor.getJSON()).toEqual(before);
    sheet.editor.commands.redo();
    sheet.pick("table");
    sheet.editor.commands.updateBlockAtom({ title: "Gradovi", source: "izrada autora" });
    expect(sheet.to("paragraph")).toEqual(["tableHeader", "tableCaption", "tableOrigin"]);
    expect(sheet.kinds()).toEqual(["paragraph:Uvod", "paragraph:Gradovi", "paragraph:Grad | Broj | ", "paragraph:Zadar | 2 | luka", "paragraph:izrada autora", "paragraph:Kraj"]);
    await sheet.replays();
  });
});

describe.each([[1, createEditorExtensions], [2, createEditorExtensionsV2], [3, createEditorExtensionsV3]] as const)("a work in schema v%i", (_version, extensions) => {
  it("offers only the kinds it can hold, and each keeps the text and the id and undoes in one step", () => {
    const editor = new Editor({ element: null, extensions: extensions(), content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Grad | Broj" }] }] } });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    editor.view.dispatch(editor.state.tr.insertText("Moj ", 1));
    const targets = convertTargets(editor.state);
    expect(targets).toEqual(["paragraph", "heading1", "heading2", "heading3", "bulletItem", "quote"]);
    expect(planConversion(editor.state, "table")).toEqual({ blocked: "nothing" });
    expect(planConversion(editor.state, "box:definition")).toEqual({ blocked: "nothing" });
    const id = editor.state.doc.firstChild!.attrs.nodeId as string;
    for (const target of [...targets.slice(1), "paragraph" as const]) {
      const before = editor.getJSON();
      const plan = planConversion(editor.state, target);
      if (plan.blocked !== null) throw new Error(`${target}: ${plan.blocked}`);
      editor.view.dispatch(plan.tr);
      expect(currentKind(editor.state)).toBe(target);
      expect(editor.state.doc.firstChild!.textContent).toBe("Moj Grad | Broj");
      expect(editor.state.doc.firstChild!.attrs.nodeId).toBe(id);
      editor.commands.undo();
      expect(editor.getJSON()).toEqual(before);
      editor.commands.redo();
    }
    editor.destroy();
  });
});

describe("what a conversion cannot carry", () => {
  it("is refused where a citation, a footnote or the trace of pasted text would be gone", () => {
    const sheet = open();
    sheet.lines("Tvrdnja | broj");
    sheet.editor.commands.insertContent({ type: "footnote", attrs: { text: "Ogledna bilješka" } });
    const before = sheet.editor.state.doc;
    expect(sheet.to("heading1")).toBe("atoms");
    expect(sheet.to("table")).toBe("atoms");
    expect(sheet.editor.state.doc).toBe(before);
    expect(sheet.to("quote")).toEqual([]);

    const pasted = open();
    const { schema, tr } = pasted.editor.state;
    pasted.editor.view.dispatch(tr.insert(1, schema.text("a | b", [schema.marks.paste!.create({ pasteId: "7a0f3a52-0000-4000-8000-000000000001" })])));
    expect(pasted.to("table")).toBe("origin");
    expect(pasted.to("heading1")).toEqual([]);
    expect(pasted.editor.state.doc.firstChild!.firstChild!.marks.map((mark) => mark.type.name)).toEqual(["paste"]);
  });

  it("asks the sheet's record of origin before text goes into cells, which keep none", () => {
    const sheet = open();
    sheet.lines("Uvod", "Grad | Broj");
    const { state } = sheet.editor;
    const asked: number[][] = [];
    expect(planConversion(state, "table", (from, to) => { asked.push([from, to]); return "other"; })).toEqual({ blocked: "origin" });
    expect(asked).toEqual([[6, 19]]);
    expect(planConversion(state, "table", () => "unknown")).toEqual({ blocked: "originUnknown" });
    expect(planConversion(state, "quote", () => "other")).toMatchObject({ blocked: null });
  });

  it("finds what stands between the columns: a tab, a |, a semicolon in every line, or nothing", () => {
    const split = (lines: string[], asked?: Separator) => {
      const sheet = open();
      sheet.lines(...lines);
      sheet.editor.commands.selectAll();
      const plan = planConversion(sheet.editor.state, "table", () => "typed", asked);
      return plan.blocked === null ? plan.split : plan;
    };
    expect(split(["Grad\tBroj; opis", "Zadar\t2 | 3"])).toEqual({ separator: "tab", rows: [["Grad", "Broj; opis"], ["Zadar", "2 | 3"]] });
    expect(split(["Grad | Broj", "Zadar; 2"])).toEqual({ separator: "pipe", rows: [["Grad", "Broj"], ["Zadar; 2", ""]] });
    expect(split(["Grad; Broj", "Zadar; 2"])).toEqual({ separator: "semicolon", rows: [["Grad", "Broj"], ["Zadar", "2"]] });
    expect(split(["Obična rečenica; s dodatkom.", "Druga rečenica."])).toEqual({ separator: "line", rows: [["Obična rečenica; s dodatkom."], ["Druga rečenica."]] });
    expect(split(["Grad; Broj", "Zadar; 2"], "line")).toEqual({ separator: "line", rows: [["Grad; Broj"], ["Zadar; 2"]] });
    expect(split([""])).toEqual({ blocked: "nothing" });
  });

  it("reads | round every line as a frame, and keeps the empty columns when a line has none", () => {
    const rows = (...lines: string[]) => {
      const sheet = open();
      sheet.lines(...lines);
      sheet.editor.commands.selectAll();
      const plan = planConversion(sheet.editor.state, "table");
      return plan.blocked === null ? plan.split!.rows : plan.blocked;
    };
    expect(rows("| Grad | Broj |", "| Zadar | |")).toEqual([["Grad", "Broj"], ["Zadar", ""]]);
    expect(rows("| Grad | Broj |", "Zadar | 2")).toEqual([["", "Grad", "Broj", ""], ["Zadar", "2", "", ""]]);
    expect(rows("|", "|")).toEqual([["", ""], ["", ""]]);
    expect(rows("Grad | Broj", "", "Zadar | 2 | luka", "")).toEqual([["Grad", "Broj", ""], ["Zadar", "2", "luka"]]);
  });

  it("leaves out the line of dashes under a header, says so, and keeps dashes that are data", async () => {
    const plan = (...lines: string[]) => {
      const sheet = open();
      sheet.lines(...lines);
      sheet.editor.commands.selectAll();
      const made = planConversion(sheet.editor.state, "table");
      return made.blocked === null ? { rows: made.split!.rows.length, told: made.losses.includes("divider") } : made.blocked;
    };
    expect(plan("| Grad | Broj |", "|---|:---:|", "| Zadar | 2 |")).toEqual({ rows: 2, told: true });
    expect(plan("Grad | Broj", "--- | ---", "Zadar | 2")).toEqual({ rows: 2, told: true });
    // Not under the header, narrower than it, a dash for "no data", nothing below, or another separator.
    expect(plan("Grad | Broj", "Zadar | 2", "--- | ---")).toEqual({ rows: 3, told: false });
    expect(plan("Grad | Broj | Luka", "--- | ---", "Zadar | 2 | da")).toEqual({ rows: 3, told: false });
    expect(plan("Grad | Broj", "- | -", "Zadar | 2")).toEqual({ rows: 3, told: false });
    expect(plan("Grad | Broj", "--- | ---")).toEqual({ rows: 2, told: false });
    expect(plan("Grad\tBroj", "---\t---", "Zadar\t2")).toEqual({ rows: 3, told: false });

    const sheet = open();
    sheet.lines("| Grad |  Broj |", "|---|---|", "| Zadar | 2 |");
    sheet.all();
    const before = sheet.editor.getJSON();
    expect(sheet.to("table")).toEqual(["divider", "cellOrigin"]);
    sheet.editor.commands.undo();
    expect(sheet.editor.getJSON()).toEqual(before);
    sheet.editor.commands.redo();
    await sheet.replays();
  });

  it("takes a heading and list items as rows, with all their text and one step of undo", async () => {
    const sheet = open();
    sheet.lines("Grad | Broj", "Zadar | 2");
    sheet.editor.commands.setTextSelection(2);
    expect(sheet.to("heading2")).toEqual([]);
    sheet.editor.commands.setTextSelection(sheet.editor.state.doc.content.size - 1);
    expect(sheet.to("bulletItem")).toEqual([]);
    sheet.all();
    const before = sheet.editor.getJSON();
    expect(sheet.to("table")).toEqual(["cellOrigin"]);
    expect(sheet.editor.state.doc.firstChild!.attrs.rows).toEqual([["Grad", "Broj"], ["Zadar", "2"]]);
    sheet.editor.commands.undo();
    expect(sheet.editor.getJSON()).toEqual(before);
    sheet.editor.commands.redo();
    await sheet.replays();
  });

  it("puts a tab between cells that hold |, so the columns come back as they were", async () => {
    const sheet = open();
    sheet.lines("Skup;Oznaka", "A;a | b", ";");
    sheet.editor.commands.selectAll();
    expect(sheet.to("table")).toEqual(["cellOrigin"]);
    sheet.pick("table");
    const rows = [["Skup", "Oznaka"], ["A", "a | b"], ["", ""]];
    sheet.editor.commands.updateBlockAtom({ rows });
    sheet.pick("table");
    const before = sheet.editor.getJSON();
    expect(sheet.to("paragraph")).toEqual(["tableHeader", "tableOrigin"]);
    expect(sheet.kinds()).toEqual(["paragraph:Skup\tOznaka", "paragraph:A\ta | b", "paragraph:\t", "paragraph"]);
    sheet.editor.commands.selectAll();
    expect(planConversion(sheet.editor.state, "table")).toMatchObject({ split: { separator: "tab", rows } });
    sheet.editor.commands.undo();
    expect(sheet.editor.getJSON()).toEqual(before);
    sheet.editor.commands.redo();
    await sheet.replays();
  });

  it("keeps the citation of a cell in its place of the line, and replays", async () => {
    const sheet = open(5);
    sheet.lines("Grad | Broj", "A | 1");
    sheet.all();
    sheet.to("table");
    sheet.pick("table");
    const { editor } = sheet;
    const at = editor.state.selection.from;
    const own = { sourceId: "00000000-0000-4000-8000-000000000011", locator: "12", also: [{ sourceId: "00000000-0000-4000-8000-000000000012" }] };
    editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...editor.state.doc.nodeAt(at)!.attrs, cellCitations: [{ row: 1, column: 0, ...own }] }));
    sheet.pick("table");
    sheet.to("paragraph");
    const last = editor.state.doc.child(1);
    expect(last.children.map((node) => node.isText ? node.text : node.attrs)).toEqual(["A ", expect.objectContaining(own), " | 1"]);
    await sheet.replays();
  });

  it("tells that a v5 table loses its measures and alignment, each on its own", () => {
    const looks = { columnWidths: [140, 60], widthPercent: 60, align: "center", columnAligns: ["left", "right"], rowHeights: [20, 30] };
    for (const [name, value] of Object.entries(looks)) {
      const sheet = open(5);
      sheet.lines("Grad | Broj", "Zadar | 2");
      sheet.all();
      sheet.to("table");
      sheet.pick("table");
      expect(planConversion(sheet.editor.state, "paragraph"), name).toMatchObject({ losses: ["tableHeader", "tableOrigin"] });
      const pos = sheet.editor.state.selection.from;
      sheet.editor.view.dispatch(sheet.editor.state.tr.setNodeAttribute(pos, name, value));
      sheet.pick("table");
      expect(planConversion(sheet.editor.state, "paragraph"), name).toMatchObject({ losses: ["tableHeader", "tableSizes", "tableOrigin"] });
    }
  });

  it("refuses a table chosen together with the text beside it, and changes nothing", () => {
    const sheet = open();
    sheet.lines("Uvod", "Grad | Broj");
    expect(sheet.to("table")).toEqual(["cellOrigin"]);
    sheet.editor.commands.selectAll();
    const before = sheet.editor.state.doc;
    expect(sheet.to("paragraph")).toBe("otherBlock");
    expect(sheet.to("table")).toBe("otherBlock");
    expect(sheet.editor.state.doc).toBe(before);
  });

  it("leaves one empty paragraph where a table held no text", () => {
    const sheet = open();
    sheet.lines("a |");
    sheet.to("table");
    sheet.pick("table");
    sheet.editor.commands.updateBlockAtom({ rows: [[""]], header: false });
    sheet.pick("table");
    expect(sheet.to("paragraph")).toEqual(["tableOrigin"]);
    expect(sheet.kinds()).toEqual(["paragraph", "paragraph"]);
    expect(sheet.editor.state.selection.$from.parent.type.name).toBe("paragraph");
  });

  it("is refused on a picture and for the kind the block already has", () => {
    const sheet = open();
    sheet.lines("Obična rečenica");
    expect(sheet.to("paragraph")).toBe("nothing");
    sheet.editor.commands.insertImage({});
    sheet.pick("image");
    expect(sheet.to("paragraph")).toBe("otherBlock");
  });

  it("is told: bold in a table, colours of a table, alignment in a list, level of an item", () => {
    const sheet = open();
    sheet.lines("Grad | Broj");
    sheet.all();
    sheet.editor.commands.toggleBold();
    expect(sheet.to("table")).toEqual(["cellOrigin", "marks"]);
    sheet.pick("table");
    sheet.editor.commands.updateBlockAtom({ stripes: true });
    expect(sheet.to("paragraph")).toEqual(["tableLook", "tableOrigin"]);

    const v5 = open(5);
    v5.lines("Redak");
    v5.editor.commands.updateAttributes("paragraph", { align: "center" });
    expect(v5.to("bulletItem")).toEqual(["align"]);
    v5.editor.commands.updateAttributes("bulletItem", { level: 1 });
    expect(v5.to("orderedItem")).toEqual([]);
    expect(v5.to("paragraph")).toEqual(["level"]);
  });

  it("takes the whole work after Ctrl+A, and leaves a block the selection only ends before", () => {
    const sheet = open();
    sheet.lines("Prvi", "Drugi");
    sheet.editor.commands.selectAll();
    expect(sheet.to("quote")).toEqual([]);
    expect(sheet.kinds()).toEqual(["quote:Prvi", "quote:Drugi"]);
    sheet.editor.view.dispatch(sheet.editor.state.tr.setSelection(TextSelection.create(sheet.editor.state.doc, 1, 7)));
    expect(sheet.to("paragraph")).toEqual([]);
    expect(sheet.kinds()).toEqual(["paragraph:Prvi", "quote:Drugi"]);
  });

  it("is told when a comment stands on the text that becomes a table", () => {
    const sheet = open();
    sheet.editor.registerPlugin(commentHighlightPlugin());
    sheet.lines("Grad | Broj");
    sheet.editor.view.dispatch(sheet.editor.state.tr.setMeta(commentHighlightKey, [{ from: 1, to: 5 }]));
    expect(planConversion(sheet.editor.state, "table")).toMatchObject({ losses: ["cellOrigin", "comments"] });
    expect(planConversion(sheet.editor.state, "quote")).toMatchObject({ losses: [] });
  });

  it("is told when a cross-reference would lose its target, and not when the heading only changes its level", () => {
    const sheet = open();
    sheet.lines("Metoda", "Vidi ");
    const first = sheet.editor.state.doc.firstChild!;
    sheet.editor.commands.insertContent({ type: "crossReference", attrs: { targetId: first.attrs.nodeId } });
    sheet.editor.view.dispatch(closeHistory(sheet.editor.state.tr).setSelection(TextSelection.create(sheet.editor.state.doc, 2)));
    expect(sheet.to("heading1")).toEqual([]);
    expect(sheet.to("heading2")).toEqual([]);
    expect(sheet.to("paragraph")).toEqual(["references"]);
  });
});

it("warns before changing list kind and never moves a numbered style to a bullet", async () => {
  const sheet = open(5);
  sheet.lines("Bilješka");
  expect(sheet.to("orderedItem")).toEqual([]);
  const { state, view } = sheet.editor;
  view.dispatch(state.tr.setNodeMarkup(0, undefined, { ...state.doc.nodeAt(0)!.attrs, listStyle: "upperRomanDot", start: 4 }));
  expect(sheet.to("bulletItem")).toEqual(["listMarker"]);
  expect(sheet.editor.state.doc.nodeAt(0)!.attrs.listStyle).toBeNull();
  expect(sheet.editor.commands.undo()).toBe(true);
  expect(sheet.editor.state.doc.nodeAt(0)!.attrs).toMatchObject({ listStyle: "upperRomanDot", start: 4 });
  await sheet.replays();
  sheet.editor.destroy();
});

// §2.19 and §2.20: a section is held by a heading alone and a definition by a paragraph alone.
describe("is told before a section or a definition goes", () => {
  const set = (sheet: ReturnType<typeof open>, attrs: object) => {
    const { state, view } = sheet.editor;
    view.dispatch(state.tr.setNodeMarkup(0, undefined, { ...state.doc.nodeAt(0)!.attrs, ...attrs }));
  };
  const section = { footers: {}, orientation: "landscape", gutter: 0 };

  it.each(["paragraph", "bulletItem", "orderedItem", "quote", "box:definition", "table"] as const)("a heading with a section made %s", (target) => {
    const sheet = open(5);
    sheet.lines("Predgovor");
    sheet.to("heading1");
    set(sheet, { section });
    expect(planConversion(sheet.editor.state, target)).toMatchObject({ losses: expect.arrayContaining(["section"]) });
  });

  it("but not when the heading only changes its level", () => {
    const sheet = open(5);
    sheet.lines("Predgovor");
    sheet.to("heading1");
    set(sheet, { section });
    expect(sheet.to("heading2")).toEqual([]);
    expect(sheet.editor.state.doc.nodeAt(0)!.attrs.section).toEqual(section);
  });

  it.each(["heading1", "bulletItem", "quote", "table"] as const)("a term made %s, under its own name", (target) => {
    const sheet = open(5);
    sheet.lines("Kompost");
    set(sheet, { definition: "term" });
    const plan = planConversion(sheet.editor.state, target);
    const losses = plan.blocked === null ? plan.losses : [];
    expect(losses).toContain("definition");
    expect(losses).not.toContain("align");
  });
});
