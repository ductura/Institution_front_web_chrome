// @vitest-environment node
import { Editor } from "@tiptap/core";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../document/document/edit-step";
import { revisionZeroDocumentV5 } from "../document/document/revision-zero";
import type { CanonicalDocumentV5 } from "../document/document/schema";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { removedRangeCanonical } from "../document/forensics/replay/edit-steps-v1-rules";
import { createBrowserAcademicReplayer, olderRemovedRangeForms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, fittingAttrs, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

// ED-POB-64: the optional fields of a table and an image in document v5 (the server's docs/contracts/
// document-schema-v5.md, §2.4 to §2.7, §9 and §11.1). Invented data only.

const T = "11111111-1111-4111-8111-111111111111";
const I = "22222222-2222-4222-8222-222222222222";
const P = "33333333-3333-4333-8333-333333333333";
const chart = { kind: "bar", tableId: T, tableSha256: "a".repeat(64) };
const table = (extra: Record<string, unknown> = {}) => ({ type: "table", id: T, rows: [["Rb.", "Grad"], ["1", "Ogled"]], header: true, stripes: false, landscape: false, ...extra });
const image = (extra: Record<string, unknown> = {}) => ({ type: "image", id: I, widthPercent: 40, align: "right", landscape: false, ...extra });
const LOOK = { widthPercent: 60, align: "center", rowHeights: [0, 24], columnAligns: ["left", "right"] };
const paragraph = { type: "paragraph", id: P, children: [] };
const doc = (...nodes: unknown[]) => ({ schemaVersion: 5, sources: [], nodes }) as unknown as CanonicalDocumentV5;
const errorsOf = (node: unknown, validate: typeof validateDocumentV4 | typeof validateDocumentV5 = validateDocumentV5, version = 5) => {
  const outcome = validate({ ...doc(node), schemaVersion: version });
  return outcome.ok ? [] : outcome.errors.map((error) => `${error.path.replace("$.nodes[0].", "")} ${error.code}`);
};
const sha = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

const editorOf = (content: CanonicalDocumentV5) => {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(content) as object });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
};

describe("the fields in the document", () => {
  it("takes every valid value and gives it back unchanged", () => {
    for (const node of [
      table({ columnWidths: [40, 160] }), table({ columnWidths: [100, 100] }), table({ columnWidths: [10, 190] }),
      image({ wrap: true }), image({ align: "left", wrap: true }), image({ chartSource: chart }),
      image({ alt: "Opis", wrap: true, chartSource: { ...chart, kind: "line", tableId: P } }),
    ]) expect(validateDocumentV5(doc(node))).toEqual({ ok: true, doc: doc(node) });
  });

  it("refuses widths that are not one share per column with the one sum", () => {
    for (const widths of [[200], [100, 100, 100], [100, 99], [9, 191], [99.5, 100.5], ["100", 100], [], null, "100,100", [-0, 200]]) {
      expect(errorsOf(table({ columnWidths: widths }))).toEqual(["columnWidths TABLE_COLUMN_WIDTHS_INVALID"]);
    }
    expect(errorsOf(table({ rows: [], columnWidths: [1] }))).toEqual(["rows TABLE_ROWS_INVALID"]);
    expect(errorsOf(image({ columnWidths: [100] }))).toEqual(["columnWidths UNKNOWN_FIELD"]);
  });

  it("takes the look of a table, and one look has one writing", () => {
    const look = { widthPercent: 60, align: "center", rowHeights: [0, 24], columnAligns: ["left", "right"] };
    for (const own of [look, { widthPercent: 20 }, { widthPercent: 99, align: "right" }, { rowHeights: [400, 0] }]) {
      expect(validateDocumentV5(doc(table(own)))).toEqual({ ok: true, doc: doc(table(own)) });
    }
    for (const [own, code] of [
      [{ widthPercent: 100 }, "TABLE_WIDTH_INVALID"], [{ widthPercent: 19 }, "TABLE_WIDTH_INVALID"], [{ widthPercent: 40, columnWidths: [10, 190] }, "TABLE_WIDTH_INVALID"],
      [{ align: "center" }, "TABLE_ALIGN_INVALID"], [{ widthPercent: 60, align: "left" }, "TABLE_ALIGN_INVALID"],
      [{ rowHeights: [0, 0] }, "TABLE_ROW_HEIGHTS_INVALID"], [{ rowHeights: [24] }, "TABLE_ROW_HEIGHTS_INVALID"], [{ rowHeights: [401, 0] }, "TABLE_ROW_HEIGHTS_INVALID"],
      [{ columnAligns: ["left", "left"] }, "TABLE_COLUMN_ALIGNS_INVALID"], [{ columnAligns: ["right"] }, "TABLE_COLUMN_ALIGNS_INVALID"],
    ] as const) expect(errorsOf(table(own)).map((error) => error.split(" ")[1])).toEqual([code]);
    expect(errorsOf(table(look), validateDocumentV4, 4)).toHaveLength(4);
  });

  it("takes the columns that stand on the decimal separator, each once and in order", () => {
    for (const decimalColumns of [[0], [0, 1]]) {
      expect(validateDocumentV5(doc(table({ decimalColumns })))).toEqual({ ok: true, doc: doc(table({ decimalColumns })) });
    }
    for (const decimalColumns of [[], [1, 0], [1, 1], [2], [-1], [0.5], ["0"], null]) {
      expect(errorsOf(table({ decimalColumns }))).toEqual(["decimalColumns TABLE_DECIMAL_COLUMNS_INVALID"]);
    }
    expect(errorsOf(table({ decimalColumns: [0] }), validateDocumentV4, 4)).toEqual(["decimalColumns UNKNOWN_FIELD"]);
  });

  it("refuses text beside a picture that leaves no side for it", () => {
    for (const extra of [{ wrap: false }, { wrap: null }, { wrap: "left" }, { wrap: true, align: "center" }, { wrap: true, landscape: true }]) {
      expect(errorsOf(image(extra))).toEqual(["wrap IMAGE_WRAP_INVALID"]);
    }
  });

  it("refuses a chart's table that is not named whole", () => {
    for (const source of [null, "x", {}, { ...chart, kind: "pie" }, { ...chart, tableId: T.toUpperCase().replace("1", "A") }, { ...chart, tableSha256: "A".repeat(64) }, { ...chart, tableSha256: "a" }]) {
      expect(errorsOf(image({ chartSource: source }))).toEqual(["chartSource IMAGE_CHART_SOURCE_INVALID"]);
    }
    expect(errorsOf(image({ chartSource: { ...chart, title: "x" } }))).toEqual(["chartSource.title UNKNOWN_FIELD"]);
  });

  it("knows none of them in document v4", () => {
    expect(errorsOf(table({ columnWidths: [100, 100] }), validateDocumentV4, 4)).toEqual(["columnWidths UNKNOWN_FIELD"]);
    expect(errorsOf(image({ wrap: true }), validateDocumentV4, 4)).toEqual(["wrap UNKNOWN_FIELD"]);
    expect(errorsOf(image({ chartSource: chart }), validateDocumentV4, 4)).toEqual(["chartSource UNKNOWN_FIELD"]);
  });
});

describe("the fields in the editor", () => {
  it("round-trips them, and an absent one stays absent", () => {
    for (const work of [doc(table({ columnWidths: [40, 160], ...LOOK, decimalColumns: [1] }), image({ alt: "Opis", wrap: true, chartSource: chart })), doc(table(), image())]) {
      const editor = editorOf(work);
      expect(tiptapToCanonicalV5(editor.getJSON())).toEqual({ ok: true, doc: work });
      editor.destroy();
    }
  });

  it("drops in the same step only a field the change leaves impossible", () => {
    const wide = { rows: [["a", "b"]], columnWidths: [40, 160] };
    expect(fittingAttrs(wide)).toEqual(wide);
    expect(fittingAttrs({ ...wide, rows: [["a", "b", "c"]] }).columnWidths).toBeNull();
    const beside = { align: "left", landscape: false, wrap: true, alt: "Opis" };
    expect(fittingAttrs(beside)).toEqual(beside);
    expect(fittingAttrs({ ...beside, align: "center" })).toEqual({ ...beside, align: "center", wrap: null });
    expect(fittingAttrs({ ...beside, landscape: true })).toEqual({ ...beside, landscape: true, wrap: null });
  });

  it("keeps a table's look with its rows and columns, and widens it before a column gets too narrow", () => {
    const four = [["a", "b", "c", "d"], ["1", "2", "3", "4"]];
    const look = { rows: four, widthPercent: 20, align: "right", rowHeights: [0, 24], columnAligns: ["left", "left", "left", "right"] };
    expect(fittingAttrs(look)).toEqual(look);
    expect(fittingAttrs({ ...look, rows: four.slice(0, 1) })).toEqual({ ...look, rows: four.slice(0, 1), rowHeights: null });
    expect(fittingAttrs({ ...look, rows: four.map((row) => [...row, ""]) })).toMatchObject({ widthPercent: 25, align: "right", rowHeights: [0, 24], columnAligns: null });
    expect(fittingAttrs({ ...look, rows: [Array(21).fill("")] })).toMatchObject({ widthPercent: null, align: null });
    expect(fittingAttrs({ ...look, rowHeights: [0, 0], columnAligns: Array(4).fill("left") })).toMatchObject({ rowHeights: null, columnAligns: null });
  });

  it("drops the decimal mark of a column that went", () => {
    const marked = { rows: [["a", "b", "c"]], decimalColumns: [0, 2] };
    expect(fittingAttrs(marked)).toEqual(marked);
    expect(fittingAttrs({ ...marked, rows: [["a", "b"]] }).decimalColumns).toEqual([0]);
    expect(fittingAttrs({ rows: [["a"]], decimalColumns: [1] }).decimalColumns).toBeNull();
  });

  it("keeps the document valid when a command adds a column or centres the picture", () => {
    const editor = editorOf(doc(table({ columnWidths: [40, 160] }), image({ wrap: true })));
    expect(editor.commands.updateBlockAtomAt(0, { title: "Naslov" })).toBe(true);
    expect(editor.state.doc.child(0).attrs.columnWidths).toEqual([40, 160]);
    expect(editor.commands.updateBlockAtomAt(0, { rows: [["a", "b", "c"]] })).toBe(true);
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 1)));
    expect(editor.commands.updateBlockAtom({ align: "center" })).toBe(true);
    const saved = tiptapToCanonicalV5(editor.getJSON());
    editor.destroy();
    expect(saved).toMatchObject({ ok: true, doc: { nodes: [{ rows: [["a", "b", "c"]] }, { align: "center" }] } });
    expect(JSON.stringify(saved)).not.toMatch(/columnWidths|wrap/);
  });
});

describe("the fields in the steps and the replay", () => {
  it("a step may set them in format v5 and never in v4", () => {
    const step = (node: Record<string, unknown>) => {
      const { id, ...fields } = node;
      return [{ stepType: "replace", from: 0, to: 1, removedSha256: "b".repeat(64), slice: { content: [{ ...fields, nodeId: id }] } }];
    };
    for (const node of [table({ columnWidths: [40, 160] }), table(LOOK), image({ alt: "Opis", wrap: true, chartSource: chart })]) {
      expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step(node))).toMatchObject({ ok: true });
      expect(parseEditSteps(EDIT_STEP_FORMAT_V4, step(node))).toMatchObject({ ok: false, code: "unknown_field" });
    }
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step(table({ columnWidths: [1, 199] })))).toMatchObject({ ok: false, code: "invalid_value" });
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, step(table({ columnWidths: null })))).toMatchObject({ ok: false, code: "invalid_value" });
  });

  it("records and replays a work that sets, changes and removes them", async () => {
    const zero = revisionZeroDocumentV5();
    const editor = editorOf(zero);
    const recorder = new EvidenceRecorder(undefined, 5);
    let at = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all: Transaction[] = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", (at += 1000)));
    });
    const { table: tableType, image: imageType } = editor.state.schema.nodes;
    const attrs = ({ id, type: _type, ...fields }: Record<string, unknown>) => ({ nodeId: id, ...fields });
    editor.view.dispatch(editor.state.tr.insert(0, tableType!.create(attrs(table({ columnWidths: [40, 160] })))));
    editor.view.dispatch(editor.state.tr.insert(1, imageType!.create(attrs(image({ alt: "Opis", wrap: true, chartSource: chart })))));
    const change = (pos: number, next: Record<string, unknown>) =>
      editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...editor.state.doc.nodeAt(pos)!.attrs, ...next }));
    change(0, { columnWidths: [120, 80] });
    const cell = { verticalAlign: "bottom", cellAligns: [{ row: 1, column: 1, horizontal: "center" }] };
    change(0, { ...LOOK, ...cell, decimalColumns: [1] });
    change(0, { rowHeights: null });
    change(1, { wrap: null });
    recorder.close();
    const built = (await recorder.takeSegment({
      documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
      evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
    }))!;
    const final = tiptapToCanonicalV5(editor.getJSON());
    editor.destroy();
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(5));
    expect(final).toMatchObject({ ok: true, doc: { nodes: [{ ...cell, columnWidths: [120, 80], widthPercent: 60, align: "center", columnAligns: ["left", "right"], decimalColumns: [1] }, { alt: "Opis", chartSource: chart }, {}] } });
    expect(JSON.stringify(replayed)).toContain(sha(canonicalizeJcs((final as unknown as { doc: JcsJsonValue }).doc)));
  });

  // An editor from before a field signed the removed range without its key.
  const removal = async (work: CanonicalDocumentV5, forget: readonly string[]) => {
    const replayer = createBrowserAcademicReplayer(5);
    const before = await replayer.load(work as unknown as JcsJsonValue);
    const range = JSON.parse(removedRangeCanonical(before, 0, 2)) as { content: { type: string; attrs: Record<string, unknown> }[] };
    // The look of a table shares two names with fields an image always had.
    for (const node of range.content) for (const field of forget) if (node.type === "table" || !Object.hasOwn(LOOK, field)) delete node.attrs[field];
    const steps = [{ stepType: "replace", from: 0, to: 2, removedSha256: sha(canonicalizeJcs(range as unknown as JcsJsonValue)) }];
    const after = await replayer.apply(before, { steps } as never);
    return replayer.toCanonical(after);
  };

  it("replays a removal signed before any of the fields, after some of them and after all", async () => {
    const work = doc(table(), image(), paragraph);
    const look = [...Object.keys(LOOK), "cellAligns", "verticalAlign", "decimalColumns"];
    expect(await removal(work, ["decimalColumns"])).toEqual(doc(paragraph));
    await expect(removal(work, ["wrap"])).rejects.toThrow();
    expect(await removal(work, ["cellAligns", "verticalAlign"])).toEqual(doc(paragraph));
    for (const forget of [[], look, [...look, "columnWidths", "wrap", "chartSource"], [...look, "columnWidths", "wrap", "chartSource", "alt"]]) {
      expect(await removal(work, forget)).toEqual(doc(paragraph));
    }
  });

  it("refuses a removal that leaves out a value the document holds", async () => {
    await expect(removal(doc(table({ verticalAlign: "center" }), image(), paragraph), ["cellAligns", "verticalAlign"])).rejects.toThrow();
    await expect(removal(doc(table({ columnWidths: [40, 160] }), image(), paragraph), ["columnWidths"])).rejects.toThrow();
    await expect(removal(doc(table({ rowHeights: [0, 24] }), image(), paragraph), Object.keys(LOOK))).rejects.toThrow();
    await expect(removal(doc(table({ decimalColumns: [1] }), image(), paragraph), ["decimalColumns"])).rejects.toThrow();
    await expect(removal(doc(table(), image(), paragraph), ["rowHeights"])).rejects.toThrow();
    await expect(removal(doc(table(), image({ wrap: true }), paragraph), ["wrap"])).rejects.toThrow();
    await expect(removal(doc(table({ title: "Naslov" }), image(), paragraph), ["title"])).rejects.toThrow();
  });

  it("gives each older form once, and none for a range without these atoms", () => {
    const oldList = (start: number | null) => [...olderRemovedRangeForms(canonicalizeJcs({ content: [
      { type: "orderedItem", attrs: { listStyle: null, start } }, { type: "bulletItem", attrs: { listStyle: null } },
    ] }))];
    expect(oldList(null)).toHaveLength(1);
    expect(oldList(2)).toEqual([]);
    const forms = [...olderRemovedRangeForms(canonicalizeJcs({ content: [
      { type: "table", attrs: { columnWidths: null, title: null } }, { type: "image", attrs: { alt: null, chartSource: null, wrap: true } },
    ] }))];
    // No original schema lacked columnWidths but already knew wrap.
    expect(forms).toEqual([]);
    const snapshots = [...olderRemovedRangeForms(canonicalizeJcs({ content: [
      { type: "table", attrs: { columnWidths: null, title: null } }, { type: "image", attrs: { alt: null, chartSource: null, wrap: null } },
    ] }))];
    expect(new Set(snapshots).size).toBe(2);
    expect(snapshots.every(form => form.includes('"title":null') && !form.includes('"wrap"'))).toBe(true);
    expect([...olderRemovedRangeForms(canonicalizeJcs({ content: [{ type: "paragraph", attrs: { align: null } }] }))]).toEqual([]);
  });
});
