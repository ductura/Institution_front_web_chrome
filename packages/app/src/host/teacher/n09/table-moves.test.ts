// Rows and columns that move, and sorted rows, in the replay: made by the editor's own table functions. Invented filler text only.
import { describe, expect, it } from "vitest";

import { REVISION_ZERO_V5_JCS } from "../../../../../editor-core/src/document/document/revision-zero";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, V4_START_JCS, type V4Edit } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4, createBrowserReplayStepsV5 } from "@/client/replay-record/replay-steps";
import { mergeCells, setCellText, unmergeCell, type TableState } from "@/components/editor/rich/table-image/table-ops";
import { sortByColumn } from "../../editor/table/table-calc";
import { moveAtCell, type CellMove } from "../../editor/table/table-edit";
import { changeTexts, groupChanges } from "./panel-model";
import { historiesOf } from "./video";

const TABLE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CITIES = [["Grad", "Broj"], ["Split", "tri"], ["Pula", "sedam"], ["Zadar", "devet"]];
const NOTHING = ["", ""];
/** The table goes after the one paragraph of an empty work. */
const put = (rows: string[][]): V4Edit => (s) =>
  s.tr.insert(s.doc.content.size, s.schema.nodes.table!.create({ header: true, stripes: false, landscape: false, nodeId: TABLE, rows }));
/** The table after the editor's own table functions, written in its place as the editor writes it. */
const edit = (...changes: ((table: TableState) => TableState)[]): V4Edit => (s) => {
  const { attrs, nodeSize, type } = s.doc.lastChild!;
  const { rows, merges } = changes.reduce((table, change) => change(table), { ...attrs, merges: attrs.merges ?? undefined, cellFills: undefined, columnWidths: undefined } as unknown as TableState);
  return s.tr.replaceWith(s.doc.content.size - nodeSize, s.doc.content.size, type.create({ ...attrs, rows, merges: merges ?? null }));
};
const move = (to: CellMove, row: number, column = 0) => (table: TableState) => moveAtCell(table, to, { row, column })!.table;
const sort = (column: number, down = false) => (table: TableState) => sortByColumn(table, { row: 1, column }, { row: 1, column, rowSpan: 1, columnSpan: 1 }, down)!.table;

async function replay(version: 4 | 5, ...edits: V4Edit[]) {
  const { segments, head } = await buildRecordV4([edits], { version });
  const player = await buildReplayPlayer({ startDocument: version === 5 ? REVISION_ZERO_V5_JCS : V4_START_JCS, segments, head, resumeDocuments: {} },
    (version === 5 ? createBrowserReplayStepsV5 : createBrowserReplayStepsV4)());
  if (!player.ok) throw new Error(player.reason);
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const texts = changeTexts(historiesOf(changes, player.paragraphHistory));
  return { player, changes, texts, rows: [...texts].sort(([a], [b]) => a - b).map(([, { removed, inserted }]) => [removed, inserted]) };
}

describe.each([4, 5] as const)("a table whose rows and columns move, in a work of form v%i", (version) => {
  it("counts no text for a row or a column that moved and for sorted rows, which stay a change of look", async () => {
    const { player, changes, texts, rows } = await replay(version, put(CITIES), edit(move("rowDown", 1)), edit(move("rowUp", 3)), edit(move("columnRight", 0)), edit(sort(0)), edit(sort(1, true)));
    expect(rows).toEqual([["", CITIES.flat().join("")], NOTHING, NOTHING, NOTHING, NOTHING, NOTHING]);
    expect(groupChanges(changes, texts, []).at(-1)).toMatchObject({ kind: "format", last: changes.length });
    expect(JSON.stringify(player.documentAt(changes.length))).toContain(JSON.stringify([["Broj", "Grad"], ["devet", "Zadar"], ["tri", "Split"], ["sedam", "Pula"]]));
  });

  it("counts no text for merged cells that move with their rows or columns", async () => {
    const tall = (table: TableState) => mergeCells(table, { row: 1, column: 0, rowSpan: 2, columnSpan: 1 });
    const wide = (table: TableState) => mergeCells(table, { row: 1, column: 0, rowSpan: 1, columnSpan: 2 });
    const start = [["Grad", "Broj", "Rijeka"], ["Split", "tri", "Jadro"], ["", "pet", "Žrnovnica"], ["Zadar", "", "Vruljica"]];
    const { player, rows } = await replay(version, put(start), edit(tall), edit(move("rowDown", 1)), edit(move("columnRight", 1)), edit((t) => unmergeCell(t, { row: 2, column: 1 })), edit(wide), edit(move("columnLeft", 0, 2)));
    expect(rows).toEqual([["", start.flat().join("")], ...Array.from({ length: 6 }, () => NOTHING)]);
    expect(JSON.stringify(player.documentAt(player.total))).toContain(JSON.stringify([["Rijeka", "Broj", "Grad"], ["Vruljica", "Zadar", ""], ["Jadro", "tri", "Split"], ["Žrnovnica", "pet", ""]]));
  });

  it("counts only the cell that was edited in the step that moved its row or another one", async () => {
    const { rows } = await replay(version, put(CITIES), edit(move("rowDown", 1), (t) => setCellText(t, { row: 2, column: 1 }, "trideset")),
      edit(move("columnRight", 0), (t) => setCellText(t, { row: 3, column: 0 }, "")));
    expect(rows).toEqual([["", CITIES.flat().join("")], ["", "deset"], ["devet", ""]]);
  });
});
