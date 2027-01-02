// @vitest-environment node
import { Editor } from "@tiptap/core";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { figurePictures, joinNextImage, moveInGroup, setImageGroup, ungroupImages } from "./image-groups";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { withoutUnusedKeptAttrs } from "./kept-fields";
import { canonicalToTiptapV5, fittingAttrs, tiptapToCanonicalV5 } from "./interop-v4";
import { withKeptFormulas } from "./kept-fields";
import { replaceAllTransaction, searchDocument } from "./find-replace";
import { createEditorExtensionsV5 } from "./schema";

// Fields of v5 the editor keeps but does not set: opened, edited elsewhere, saved and replayed. Synthetic data only.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const text = (value: string, marks: object[] = []) => ({ type: "text", text: value, marks });
const paragraph = (n: number, value: string, marks?: object[]) => ({ type: "paragraph", id: id(n), children: [text(value, marks)] });
const image = (n: number, fields: object) => ({ type: "image", id: id(n), widthPercent: 60, align: "center", landscape: false, ...fields });
const table = (n: number, fields: object = {}) => ({ type: "table", id: id(n), rows: [["Skup"], ["Broj"]], header: true, stripes: false, landscape: false, ...fields });
const heading = (fields: object = {}) => ({ type: "heading", id: id(2), level: 1, children: [text("Prilog")], ...fields });
const code = (fields: object = {}) => ({ type: "codeBlock", id: id(3), children: [text("jedan\ndva\ntri")], ...fields });

const referring = (n: number, fields: object = {}) => ({ type: "paragraph", id: id(n), children: [{ type: "crossReference", targetId: id(7), ...fields }] });

const noted = (n: number, fields: object = {}) => ({ type: "paragraph", id: id(n), children: [text("Vidi "), { type: "footnote", text: "Bilj.", ...fields }] });

const CASES: readonly [string, object][] = [
  ["an index entry with its words", paragraph(2, "Pojam", [{ type: "indexTerm", term: "Pojam", sub: "Niži", see: "Drugi", seeAlso: "Treći" }])],
  ["a bare index entry", paragraph(2, "Pojam", [{ type: "indexTerm" }])],
  ["an appendix", heading({ appendix: true })],
  ["a chapter without a number", heading({ unnumbered: true })],
  ["highlighted lines, origin and role of a code block", code({ highlightLines: [{ from: 1, to: 2 }], origin: { fileName: "a.py", fromLine: 1, toLine: 3 }, role: "output" })],
  ["the group of an image", image(4, { group: { id: id(9), columns: 2, title: "Skup" } })],
  ["the usage right of an image", image(4, { usageRight: "own" })],
  ["the lines and the note of a table", table(4, { lineStyle: "three", note: "Ogledna napomena." })],
  ["the licence of an image", image(4, { license: "CC BY 4.0" })],
  ["the scale and the marks of an image", image(4, {
    attachmentId: id(7),
    attachmentSha256: "b".repeat(64),
    scale: { width: 2500, unit: "um" },
    annotations: [
      { kind: "arrow", color: "red", from: { x: 1000, y: 1000 }, to: { x: 4000, y: 3500 } },
      { kind: "scaleBar", color: "blue", at: { x: 500, y: 9500 }, length: 500 },
    ],
  })],
  ["the error columns and regression of a chart", image(4, { chartSource: { kind: "scatter", tableId: id(8), tableSha256: "a".repeat(64), errorColumns: [2], regression: "linear" } })],
  ["the formulas of a table", { type: "table", id: id(4), header: false, landscape: false, stripes: false, rows: [["1", "2"]], cellFormulas: [{ column: 1, formula: "=A1+1", row: 0 }] }],
  ["the citations in the cells of a table", table(4, { cellCitations: [{ column: 0, row: 1, sourceId: id(11), locator: "12", also: [{ sourceId: id(12) }] }] })],
  ["the form of a cross reference", { type: "paragraph", id: id(6), children: [text("Vidi "), { type: "crossReference", targetId: id(7), form: "page" }] }],
  ["the id of a footnote", noted(6, { id: id(7) })],
];

function documentOf(...nodes: object[]) {
  const validated = validateDocumentV5({ schemaVersion: 5, sources: [], nodes });
  if (!validated.ok) throw new Error(JSON.stringify(validated.errors));
  return validated.doc;
}

function open(start: ReturnType<typeof documentOf>) {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(start) as object });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

const saved = (editor: Editor) => {
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return documentOf(...result.doc.nodes);
};

/** Opens the document, edits it and replays what was recorded from the same start. */
async function run(start: ReturnType<typeof documentOf>, edit: (editor: Editor, send: (tr: Transaction) => void) => void) {
  const editor = open(start);
  const recorder = new EvidenceRecorder(undefined, 5);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", (at += 1000)));
  });
  edit(editor, (tr) => editor.view.dispatch(tr));
  recorder.close();
  const built = (await recorder.takeSegment({
    documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
    evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
  }))!;
  expect((recorder as unknown as { failure: unknown }).failure).toBeNull();
  const replayed = await replayEvidenceSegmentsV2(start as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
  const final = saved(editor);
  editor.destroy();
  return { built, replayed, final };
}

/** The replay ends in exactly the saved document. */
const same = (built: Awaited<ReturnType<typeof run>>["built"]) => ({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });

/** Types at the end of the first paragraph. */
const typeFirst = (editor: Editor, send: (tr: Transaction) => void) => send(editor.state.tr.insertText(" dalje", 6));

describe("the fields the editor keeps", () => {
  it.each(CASES)("%s: an edit elsewhere loses nothing and replays", async (_name, node) => {
    const start = documentOf(paragraph(1, "Uvod."), node);
    const { built, replayed, final } = await run(start, typeFirst);
    expect(final.nodes[1]).toEqual(start.nodes[1]);
    expect(replayed).toEqual(same(built));
  });

  it.each(CASES)("%s: its block is removed and the removal replays", async (_name, node) => {
    const start = documentOf(paragraph(1, "Uvod."), node, paragraph(5, "Kraj."));
    const { built, replayed, final } = await run(start, (editor, send) => {
      const from = editor.state.doc.child(0).nodeSize;
      send(editor.state.tr.delete(from, from + editor.state.doc.child(1).nodeSize));
    });
    expect(final.nodes).toEqual([start.nodes[0], start.nodes[2]]);
    expect(replayed).toEqual(same(built));
  });

  it.each([
    [{ lineStyle: "all" }, "TABLE_LINE_STYLE_INVALID"],
    [{ note: "" }, "TABLE_NOTE_INVALID"],
    [{ note: " rub " }, "TABLE_NOTE_INVALID"],
    [{ note: "a".repeat(1001) }, "TABLE_NOTE_INVALID"],
  ])("a table with %o is refused", (fields, code) => {
    const result = validateDocumentV5({ schemaVersion: 5, sources: [], nodes: [table(1, fields)] });
    expect(result.ok ? [] : result.errors.map((error) => error.code)).toEqual([code]);
  });

  it("the words of a cell change and its citation stays", async () => {
    const cellCitations = [{ column: 0, row: 1, sourceId: id(11), locator: "12" }];
    const start = documentOf(paragraph(1, "Uvod."), table(4, { cellCitations }));
    const { built, replayed, final } = await run(start, (editor, send) => {
      const outcome = replaceAllTransaction(editor.state, searchDocument(editor.state.doc, { text: "Broj", matchCase: false })!, "Iznos");
      if (!outcome.ok) throw new Error(outcome.reason);
      send(outcome.tr);
    });
    expect(final.nodes[1]).toMatchObject({ rows: [["Skup"], ["Iznos"]], cellCitations });
    expect(replayed).toEqual(same(built));
  });

  // The server hashes a removed range with these two as one group.
  it.each([
    ["scale", { scale: { width: 2500, unit: "um" }, annotations: null }],
    ["marks", { annotations: [{ kind: "scaleBar" }], scale: null }],
  ])("a removed image with only its %s names the other field as null", (_name, attrs) => {
    const slice = { content: [{ type: "image", attrs: { ...attrs, group: null } }] };
    expect(withoutUnusedKeptAttrs(slice)).toEqual({ content: [{ type: "image", attrs }] });
  });

  it("a work without them is recorded without their names", async () => {
    const start = documentOf(paragraph(1, "Uvod."), heading(), code(), image(4, {}), table(6), referring(8), noted(9), paragraph(5, "Kraj."));
    const { built, replayed } = await run(start, (editor, send) => {
      typeFirst(editor, send);
      send(editor.state.tr.delete(editor.state.doc.child(0).nodeSize, editor.state.doc.content.size));
    });
    expect(replayed).toEqual(same(built));
    expect(JSON.stringify(built.segment)).not.toMatch(/appendix|unnumbered|highlightLines|origin\\*":\{|role|usageRight|license|scale|annotations|group|indexTerm|lineStyle|\bnote\b|form\\*":|"id\\*":\\*"00000000-0000-4000-8000-000000000007/);
  });

  it("an appendix that stops being a chapter stops being an appendix", async () => {
    const start = documentOf(paragraph(1, "Uvod."), heading({ appendix: true }));
    const { built, replayed, final } = await run(start, (editor) => {
      editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 2);
      editor.commands.setNode("heading", { level: 2 });
      editor.commands.setNode("heading", { level: 1 });
    });
    expect(final.nodes[1]).toEqual({ type: "heading", id: id(2), level: 1, children: [text("Prilog")] });
    expect(replayed).toEqual(same(built));
  });

  it("a chapter without a number that becomes a subheading loses the mark", async () => {
    const start = documentOf(paragraph(1, "Uvod."), heading({ unnumbered: true }));
    const { built, replayed, final } = await run(start, (editor) => {
      editor.commands.setTextSelection(editor.state.doc.child(0).nodeSize + 2);
      editor.commands.setNode("heading", { level: 2 });
    });
    expect(final.nodes[1]).toEqual({ type: "heading", id: id(2), level: 2, children: [text("Prilog")] });
    expect(replayed).toEqual(same(built));
  });

  it("a chapter made an appendix is numbered by its letter, not left without a number", async () => {
    const start = documentOf(paragraph(1, "Uvod."), heading({ unnumbered: true }));
    const { built, replayed, final } = await run(start, (editor, send) => {
      const from = editor.state.doc.child(0).nodeSize;
      send(editor.state.tr.setNodeMarkup(from, undefined, { ...editor.state.doc.child(1).attrs, appendix: true }));
    });
    expect(final.nodes[1]).toEqual({ type: "heading", id: id(2), level: 1, children: [text("Prilog")], appendix: true });
    expect(replayed).toEqual(same(built));
  });

  it("highlights follow the lines the code block still has", async () => {
    const start = documentOf(paragraph(1, "Uvod."), code({ highlightLines: [{ from: 1, to: 1 }, { from: 2, to: 3 }] }));
    const { built, replayed, final } = await run(start, (editor, send) => {
      const from = editor.state.doc.child(0).nodeSize + 1;
      send(editor.state.tr.delete(from + "jedan\ndva".length, from + "jedan\ndva\ntri".length));
    });
    expect(final.nodes[1]).toMatchObject({ highlightLines: [{ from: 1, to: 1 }, { from: 2, to: 2 }] });
    expect(replayed).toEqual(same(built));
  });

  it("an index entry is added to the replay with its text", async () => {
    const start = documentOf(paragraph(1, "Uvod."));
    const { built, replayed, final } = await run(start, (editor, send) => {
      send(editor.state.tr.addMark(1, 5, editor.schema.marks.indexTerm!.create({ term: "Uvod" })));
      send(editor.state.tr.removeMark(1, 3, editor.schema.marks.indexTerm!));
    });
    expect(final.nodes[0]).toMatchObject({ children: [{ text: "Uv" }, { text: "od", marks: [{ type: "indexTerm", term: "Uvod" }] }, { text: "." }] });
    expect(replayed).toEqual(same(built));
  });

  it("no text is set beside a picture of a group", () => {
    expect(fittingAttrs({ wrap: true, align: "left", landscape: false, group: { id: id(9), columns: 2 } }).wrap).toBeNull();
  });

  it("a cursor after an index entry does not extend it", () => {
    const editor = open(documentOf(paragraph(1, "Pojam", [{ type: "indexTerm", term: "Pojam" }])));
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 6)));
    editor.view.dispatch(editor.state.tr.insertText("i"));
    expect(saved(editor).nodes[0]).toMatchObject({ children: [{ text: "Pojam", marks: [{ type: "indexTerm" }] }, { text: "i" }] });
    editor.destroy();
  });
});

describe("a change of a code block with highlights", () => {
  it("keeps them all and replays", async () => {
    const start = documentOf(paragraph(1, "Uvod."), code({ highlightLines: [{ from: 2, to: 3 }] }));
    const { built, replayed, final } = await run(start, (editor, send) => {
      const pos = editor.state.doc.child(0).nodeSize;
      send(editor.state.tr.setNodeMarkup(pos, undefined, { ...editor.state.doc.child(1).attrs, language: "python" }));
    });
    expect(final.nodes[1]).toMatchObject({ language: "python", highlightLines: [{ from: 2, to: 3 }] });
    expect(replayed).toEqual(same(built));
  });
});

describe("the group of pictures in the record", () => {
  const pictures = () => documentOf(paragraph(1, "Uvod."), image(4, {}), image(5, { widthPercent: 40, align: "left", wrap: true }), image(6, {}), paragraph(7, "Kraj."));
  type Send = (tr: Transaction) => void;
  const at = (editor: Editor, n: number) => figurePictures(editor.state.doc)[n]!.pos;
  const joinAll = (editor: Editor, send: Send) => {
    send(joinNextImage(editor.state, at(editor, 0), () => id(9))!);
    send(joinNextImage(editor.state, at(editor, 0), () => id(9))!);
  };
  const THEN: readonly [string, (editor: Editor, send: Send) => void][] = [
    ["joining", () => {}],
    ["columns and a title", (editor, send) => send(setImageGroup(editor.state, at(editor, 0), { columns: 3, title: "Skup" })!)],
    ["a swap", (editor, send) => send(moveInGroup(editor.state, at(editor, 0), 1)!.tr)],
    ["taking apart", (editor, send) => send(ungroupImages(editor.state, at(editor, 0))!)],
    ["undo", (editor) => { editor.commands.undo(); }],
  ];

  it.each(THEN)("%s replays to the saved document and keeps every id", async (_name, then) => {
    const { built, replayed, final } = await run(pictures(), (editor, send) => { joinAll(editor, send); then(editor, send); });
    expect(replayed).toEqual(same(built));
    expect(final.nodes.map((node) => node.id).sort()).toEqual([1, 4, 5, 6, 7].map(id));
  });
});

describe("the formulas of a table after a change", () => {
  const before = {
    rows: [["1", "2"], ["3", "4"]],
    cellFormulas: [{ row: 0, column: 1, formula: "=A1+1" }, { row: 1, column: 1, formula: "=A2+1" }],
  };
  const after = (changed: object) => withKeptFormulas(before, { ...before, ...changed }).cellFormulas;

  it("stay while their cells keep their place and text", () => {
    expect(after({ rows: [["9", "2"], ["3", "4"]] })).toEqual(before.cellFormulas);
    expect(after({ merges: [] })).toEqual(before.cellFormulas);
  });
  it("leave a cell whose text changed", () => {
    expect(after({ rows: [["1", "2"], ["3", "5"]] })).toEqual(before.cellFormulas.slice(0, 1));
    expect(after({ rows: [["1", "7"], ["3", "5"]] })).toBeNull();
  });
  it.each([
    ["a row is added", { rows: [...before.rows, ["", ""]] }],
    ["a column is added", { rows: before.rows.map((row) => [...row, ""]) }],
    ["rows change places", { rows: [before.rows[1], before.rows[0]] }],
    ["columns change places", { rows: before.rows.map((row) => [row[1], row[0]]) }],
    ["cells are merged", { merges: [{ row: 0, column: 0, rowSpan: 2, columnSpan: 1 }] }],
  ])("all go when %s", (_name, changed) => {
    expect(after(changed)).toBeNull();
  });
});

describe("a change of a table with formulas in the editor", () => {
  it("records nothing of formulas for a table without them", async () => {
    const plain = documentOf(paragraph(1, "Uvod"), { type: "table", id: id(4), header: false, landscape: false, stripes: false, rows: [["1", "2"]] });
    const { built } = await run(plain, (editor) => { expect(editor.commands.updateBlockAtomAt(editor.state.doc.child(0).nodeSize, { rows: [["5", "2"]] })).toBe(true); });
    expect(JSON.stringify(built)).not.toContain("cellFormulas");
  });

  const start = () => documentOf(paragraph(1, "Uvod"), { type: "table", id: id(4), header: false, landscape: false, stripes: false,
    rows: [["1", "2"]], cellFormulas: [{ column: 1, formula: "=A1+1", row: 0 }] });
  const change = (rows: string[][]) => (editor: Editor) => {
    let pos = -1;
    editor.state.doc.forEach((node, offset) => { if (node.type.name === "table") pos = offset; });
    expect(editor.commands.updateBlockAtomAt(pos, { rows })).toBe(true);
  };

  it("loses the formula of a cell that find and replace rewrites", async () => {
    const { final } = await run(start(), (editor) => {
      const outcome = replaceAllTransaction(editor.state, searchDocument(editor.state.doc, { text: "2", matchCase: false })!, "55");
      if (!outcome.ok) throw new Error(outcome.reason);
      editor.view.dispatch(outcome.tr);
    });
    expect((final.nodes[1] as { rows?: unknown }).rows).toEqual([["1", "55"]]);
    expect((final.nodes[1] as { cellFormulas?: unknown }).cellFormulas).toBeUndefined();
  });

  it.each([
    ["another cell is rewritten", [["5", "2"]], [{ column: 1, formula: "=A1+1", row: 0 }]],
    ["a row is added", [["1", "2"], ["", ""]], undefined],
  ])("replays when %s", async (_name, rows, formulas) => {
    const { built, replayed, final } = await run(start(), change(rows));
    expect(replayed).toEqual(same(built));
    expect((final.nodes[1] as { cellFormulas?: unknown }).cellFormulas).toEqual(formulas);
  });
});

describe("the form of a cross reference", () => {
  const of = (schemaVersion: number, fields: object) => ({ schemaVersion, sources: [], nodes: [referring(2, fields)] });

  it.each(["short", "number", "page"])("takes %s in v5 only", (form) => {
    expect(validateDocumentV5(of(5, { form })).ok).toBe(true);
    expect(validateDocumentV4(of(4, { form })).ok).toBe(false);
  });

  it.each([null, "", "full", 1])("refuses %j", (form) => {
    expect(validateDocumentV5(of(5, { form })).ok).toBe(false);
  });
});

describe("the id of a footnote", () => {
  const of = (schemaVersion: number, ...nodes: object[]) => ({ schemaVersion, sources: [], nodes });

  it("is a v5 field, unique among the ids of the document", () => {
    expect(validateDocumentV5(of(5, noted(2, { id: id(7) }))).ok).toBe(true);
    expect(validateDocumentV4(of(4, noted(2, { id: id(7) }))).ok).toBe(false);
    for (const bad of [null, "", "7"]) expect(validateDocumentV5(of(5, noted(2, { id: bad }))).ok).toBe(false);
    expect(validateDocumentV5(of(5, noted(2, { id: id(7) }), noted(3, { id: id(7) }))).ok).toBe(false);
    expect(validateDocumentV5(of(5, noted(2, { id: id(2) }))).ok).toBe(false);
  });

  it.each([["before", 0], ["after", -1]])("stays with the note when a copy is pasted %s it", async (_where, side) => {
    const start = documentOf(noted(2, { id: id(7) }), paragraph(5, "Kraj."));
    const { built, replayed, final } = await run(start, (editor, send) => {
      const note = editor.state.doc.child(0).child(1);
      send(editor.state.tr.insert(side === 0 ? 1 : editor.state.doc.content.size - 1, note));
    });
    const notes = final.nodes.flatMap((node) => ("children" in node ? (node.children as { type: string }[]) : [])).filter((child) => child.type === "footnote");
    expect(notes).toHaveLength(2);
    expect(notes[side === 0 ? 1 : 0]).toMatchObject({ id: id(7) });
    expect(notes[side === 0 ? 0 : 1]).not.toHaveProperty("id");
    expect(replayed).toEqual(same(built));
  });
});
