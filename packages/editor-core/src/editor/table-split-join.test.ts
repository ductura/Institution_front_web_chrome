// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { changeOf, EvidenceRecorder } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { SourceObserver, sourceOfChange } from "./source";
import { changeTableStructure, tableStructureRefusal, type TableStructureAction } from "./table-split-join";

const id = (n: number) => "10000000-0000-4000-8000-" + String(n).padStart(12, "0");
const table = (n: number, fields: Record<string, unknown> = {}) => ({ type: "table", attrs: {
  nodeId: id(n), rows: [["A", "B"], ["C", "D"]], stripes: false, header: false, landscape: false, ...fields,
} });
const line = { type: "paragraph", attrs: { nodeId: id(3) } };
let editor: Editor;
afterEach(() => editor?.destroy());

function open(content: JSONContent[], version: 4 | 5 = 5) {
  const observer = new SourceObserver();
  editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: [...(version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4()), observer.extension],
    content: { type: "doc", content } });
  return observer;
}
const attrs = (pos = 0) => editor.state.doc.nodeAt(pos)!.attrs;
const join = (): TableStructureAction => ({ kind: "join", nextAttrs: editor.state.doc.nodeAt(1)?.attrs ?? null });
const split = { kind: "split", row: 2 } as const;

describe("split and join adjacent tables", () => {
  it.each([4, 5] as const)("preserves identities, layout, evidence and both history directions on v%i", async version => {
    const observer = open([table(1, {
      rows: [["Grad", "Broj"], ["A", "1"], ["B", ""], ["C", "3"]],
      header: true, headerFill: "#ffff00", title: "Gradovi", source: "Izvor",
      cellFills: [{ row: 1, column: 0, color: "#cccccc" }, { row: 3, column: 1, color: "#aaaaaa" }],
      merges: [{ row: 2, column: 0, rowSpan: 1, columnSpan: 2 }],
      ...(version === 5 && { rowHeights: [0, 0, 25, 0], columnWidths: [80, 120],
        verticalAlign: "center", cellAligns: [{ row: 3, column: 1, horizontal: "center" }],
        cellCitations: [{ row: 1, column: 1, sourceId: id(11) }, { row: 3, column: 0, sourceId: id(12), locator: "7" }],
        columnAligns: ["left", "right"], widthPercent: 75, align: "center" }),
    }), line], version);
    const canonical = () => {
      const result = (version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(editor.getJSON());
      if (!result.ok) throw new Error(JSON.stringify(result));
      return result.doc as unknown as JcsJsonValue;
    };
    const initial = canonical();
    const recorder = new EvidenceRecorder(undefined, version);
    const seen: string[] = [];
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all = [transaction, ...appendedTransactions];
      if (!all.some(tr => tr.docChanged)) return;
      const source = sourceOfChange(all, observer.take(all));
      seen.push(source);
      recorder.record(changeOf(all, source, seen.length * 1000));
      recorder.close();
    });
    expect(changeTableStructure(editor, 0, attrs(), split)).toBe(true);
    const divided = canonical();
    expect(attrs()).toMatchObject({ nodeId: id(1), title: "Gradovi", source: "Izvor", header: true, merges: null });
    expect(attrs(1)).toMatchObject({ rows: [["B", ""], ["C", "3"]], title: null, source: null, header: false,
      headerFill: null, merges: [{ row: 0, column: 0 }], cellFills: [{ row: 1, column: 1 }] });
    expect(attrs(1).nodeId).not.toBe(id(1));
    expect(attrs(2).nodeId).toBe(id(3));
    if (version === 5) {
      expect(attrs().rowHeights).toBeNull();
      expect(attrs().cellAligns).toBeNull();
      expect(attrs().cellCitations).toEqual([{ row: 1, column: 1, sourceId: id(11) }]);
      expect(attrs(1).cellCitations).toEqual([{ row: 1, column: 0, sourceId: id(12), locator: "7" }]);
      expect(attrs(1)).toMatchObject({ verticalAlign: "center", cellAligns: [{ row: 1, column: 1, horizontal: "center" }] });
      expect(attrs(1)).toMatchObject({ rowHeights: [25, 0], columnWidths: [80, 120], columnAligns: ["left", "right"] });
    }
    expect(editor.commands.undo()).toBe(true);
    expect(canonical()).toEqual(initial);
    expect(editor.commands.redo()).toBe(true);
    expect(canonical()).toEqual(divided);
    expect(changeTableStructure(editor, 0, attrs(), join())).toBe(true);
    expect(canonical()).toEqual(initial);
    expect(editor.commands.undo()).toBe(true);
    expect(canonical()).toEqual(divided);
    expect(editor.commands.redo()).toBe(true);
    expect(canonical()).toEqual(initial);
    expect(seen).toEqual(Array(6).fill("unattributed"));
    const built = (await recorder.takeSegment({ documentId: "rad", sessionId: "sesija", segmentId: "segment",
      evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null }))!;
    expect(built.eventCount).toBe(6);
    expect(await replayEvidenceSegmentsV2(initial, [built.segment], createBrowserAcademicReplayer(version)))
      .toMatchObject({ ok: true, canonicalDocument: new TextDecoder().decode(built.document) });
    expect(JSON.parse(new TextDecoder().decode(built.document))).toEqual(initial);
  });
});

describe("refusing table changes before touching the document", () => {
  function refused(action: TableStructureAction, reason: string) {
    const before = editor.state;
    expect(tableStructureRefusal(editor, 0, attrs(), action)).toBe(reason);
    expect(changeTableStructure(editor, 0, attrs(), action)).toBe(false);
    expect(editor.state).toBe(before);
    expect(editor.commands.undo()).toBe(false);
  }

  it("keeps a merged cell intact and refuses a missing or empty first part", () => {
    open([table(1, { rows: [["A", "B"], ["", "D"]], merges: [{ row: 0, column: 0, rowSpan: 2, columnSpan: 1 }] })]);
    refused({ kind: "split", row: 1 }, "merge");
    for (const row of [0, -1, 0.5, 2]) refused({ kind: "split", row }, "row");
    refused(join(), "neighbour");
  });

  it.each([
    ["caption", { title: "Drugi naslov" }], ["source", { source: "Drugi izvor" }],
    ["note", { note: "Druga napomena" }], ["lines", { lineStyle: "none" }],
    ["layout", { columnWidths: [80, 120] }], ["landscape", { landscape: true }],
    ["header colour", { header: true, headerFill: "#ffff00" }],
  ])("does not discard the second table's %s", (_name, fields) => {
    open([table(1), table(2, fields)]);
    refused(join(), "metadata");
  });

  it("never skips an intervening paragraph", () => {
    open([table(1), line, table(2)]);
    refused(join(), "neighbour");
  });

  it("requires the same width", () => {
    open([table(1), table(2, { rows: [["A"]] })]);
    refused(join(), "columns");
  });

  it("refuses a result over 3000 cells even when both inputs fit", () => {
    const rows = Array.from({ length: 751 }, () => ["A", "B"]);
    open([table(1, { rows }), table(2, { rows })]);
    refused(join(), "limit");
  });

  it("preserves a reference to the first table and the identity of both neighbours", () => {
    open([{ ...line, content: [{ type: "crossReference", attrs: { targetId: id(1) } }] }, table(1), table(2)]);
    const before = editor.state.doc;
    const pos = before.child(0).nodeSize;
    expect(changeTableStructure(editor, pos, attrs(pos), { kind: "join", nextAttrs: attrs(pos + 1) })).toBe(true);
    expect(editor.state.doc.child(0).eq(before.child(0))).toBe(true);
    expect(attrs(pos).nodeId).toBe(id(1));
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
  });

  it("protects a reference to the second table", () => {
    open([table(1), table(2), { ...line, content: [{ type: "crossReference", attrs: { targetId: id(2) } }] }]);
    refused(join(), "reference");
  });

  it("protects a table used by a chart", () => {
    open([table(1), table(2), { type: "image", attrs: { nodeId: id(4), widthPercent: 50, align: "center",
      landscape: false, chartSource: { tableId: id(2), kind: "bar", tableSha256: "a".repeat(64) } } }]);
    refused(join(), "reference");
  });

  it("cannot use stale attributes from either table or an invalid position", () => {
    open([table(1), table(2)]);
    const before = editor.state;
    expect(changeTableStructure(editor, 0, { ...attrs() }, join())).toBe(false);
    refused({ kind: "join", nextAttrs: { ...attrs(1) } }, "unavailable");
    expect(changeTableStructure(editor, 999, attrs(), join())).toBe(false);
    expect(editor.state.doc).toBe(before.doc);
  });

  it("returns false when filtered, then joins even a final table without dropping its header row", () => {
    open([table(1), table(2, { header: true, rowHeights: [25, 0] })]);
    let reject = true;
    editor.registerPlugin(new Plugin({ filterTransaction: tr => !reject || !tr.docChanged }));
    const before = editor.state.doc;
    const action = join();
    expect(changeTableStructure(editor, 0, attrs(), action)).toBe(false);
    expect(editor.state.doc).toBe(before);
    reject = false;
    expect(editor.commands.undo()).toBe(false);
    expect(changeTableStructure(editor, 0, attrs(), action)).toBe(true);
    expect(attrs()).toMatchObject({ nodeId: id(1), rowHeights: [0, 0, 25, 0], rows: [
      ["A", "B"], ["C", "D"], ["A", "B"], ["C", "D"],
    ] });
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
  });
});
