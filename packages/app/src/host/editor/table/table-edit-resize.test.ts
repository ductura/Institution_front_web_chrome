// ED-OGL-4 "Uredi tablicu": one entry changes the table at the cell with the cursor, through the shared table-ops.
import { describe, expect, it } from "vitest";

import { MAX_TABLE_CELLS, reorderLines, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { editAtCell, moveLines, tableAfter } from "./table-edit.ts";

const table = (rows: string[][], extra: Partial<TableState> = {}): TableState => ({ rows, header: true, stripes: false, landscape: false, ...extra });

describe("editAtCell", () => {
  const base = table([["a", "b"], ["c", "d"]]);

  it("keeps v5 alignment with each column, even without widths, and omits all-left", () => {
    const original = table(base.rows, { columnAligns: ["right", "left"] });
    const added = editAtCell(original, "columnAdd", { row: 1, column: 0 })!.table;
    expect(added.columnAligns).toEqual(["right", "left", "left"]);
    const moved = moveLines(added, { axis: "column", at: 0, border: 3 })!;
    expect(moved.rows[0]).toEqual(["", "b", "a"]);
    expect(moved.columnAligns).toEqual(["left", "left", "right"]);
    expect(editAtCell(moved, "columnDelete", { row: 0, column: 2 })!.table.columnAligns).toBeUndefined();
    expect(original.columnAligns).toEqual(["right", "left"]);
  });

  it("keeps the decimal mark on its column", () => {
    const original = table([["a", "b"]], { decimalColumns: [1] });
    const added = editAtCell(original, "columnAdd", { row: 0, column: 0 })!.table;
    expect(added.decimalColumns).toEqual([2]);
    const moved = moveLines(added, { axis: "column", at: 2, border: 0 })!;
    expect(moved.decimalColumns).toEqual([0]);
    expect(editAtCell(moved, "columnDelete", { row: 0, column: 0 })!.table.decimalColumns).toBeUndefined();
    expect(editAtCell(original, "rowAdd", { row: 0, column: 0 })!.table.decimalColumns).toEqual([1]);
  });

  it("adds an empty row under the cell and an empty column right of it, and keeps the text", () => {
    expect(editAtCell(base, "rowAdd", { row: 0, column: 1 })).toEqual({ table: table([["a", "b"], ["", ""], ["c", "d"]]), line: 0 });
    expect(editAtCell(base, "columnAdd", { row: 1, column: 0 })).toEqual({ table: table([["a", "", "b"], ["c", "", "d"]]), line: 0 });
  });
  it("takes off the row and the column of the cell, not the last ones", () => {
    const wide = table([["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"]]);
    expect(editAtCell(wide, "rowDelete", { row: 1, column: 2 })?.table.rows).toEqual([["a", "b", "c"], ["g", "h", "i"]]);
    expect(editAtCell(wide, "columnDelete", { row: 1, column: 0 })?.table.rows).toEqual([["b", "c"], ["e", "f"], ["h", "i"]]);
  });
  it("leaves the given table as it was", () => {
    editAtCell(base, "rowDelete", { row: 0, column: 0 });
    expect(base.rows).toEqual([["a", "b"], ["c", "d"]]);
  });
  it("refuses to take off the last row or column", () => {
    expect(editAtCell(table([["a", "b"]]), "rowDelete", { row: 0, column: 0 })).toBeNull();
    expect(editAtCell(table([["a"], ["b"]]), "columnDelete", { row: 0, column: 0 })).toBeNull();
  });
  it("refuses a table past the cell limit", () => {
    const full = table(Array.from({ length: MAX_TABLE_CELLS / 2 }, () => ["x", "y"]));
    expect(editAtCell(full, "rowAdd", { row: 0, column: 0 })).toBeNull();
    expect(editAtCell(full, "columnAdd", { row: 0, column: 0 })).toBeNull();
  });
  it("goes past a whole merged cell when it adds, and drops a merge with the line it lived in", () => {
    const merged = table([["a", ""], ["c", "d"]], { merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }] });
    expect(editAtCell(merged, "columnAdd", { row: 0, column: 0 })).toEqual({ table: table([["a", "", ""], ["c", "d", ""]], { merges: merged.merges! }), line: 1 });
    expect(editAtCell(merged, "rowDelete", { row: 0, column: 0 })?.table.merges ?? []).toEqual([]);
    expect(editAtCell(merged, "columnDelete", { row: 0, column: 0 })?.table).toEqual(table([["a"], ["d"]]));
  });
});

describe("v5 table layout", () => {
  const pos = { row: 1, column: 1 };
  const rect = { ...pos, rowSpan: 1, columnSpan: 1 };
  const alignment = { ...pos, horizontal: "center", vertical: "bottom" };
  const base = table([["Grad", "Broj"], ["Osijek", "12"]], {
    rowHeights: [0, 27], columnAligns: ["left", "right"], cellAligns: [alignment],
  });

  it("keeps overrides with the cell on insert, delete, drag and sort", () => {
    const row = tableAfter(base, "rowBefore", pos, rect);
    expect(row).toMatchObject({ rowHeights: [0, 0, 27], cellAligns: [{ ...alignment, row: 2 }] });
    const both = tableAfter(row, "columnBefore", pos, rect);
    expect(both).toMatchObject({ columnAligns: ["left", "left", "right"], cellAligns: [{ ...alignment, row: 2, column: 2 }] });
    const moved = reorderLines(reorderLines(both, "row", [0, 2, 1]), "column", [2, 0, 1]);
    expect(moved).toMatchObject({ rowHeights: [0, 27, 0], columnAligns: ["right", "left", "left"], cellAligns: [{ ...alignment, column: 0 }] });
    expect(moved.rows[1]![0]).toBe("12");
    expect(tableAfter(tableAfter(both, "columnDelete", pos, rect), "rowDelete", pos, rect)).toEqual(base);
    const removed = tableAfter(base, "rowDelete", pos, rect);
    expect(removed).not.toHaveProperty("cellAligns");
    expect(removed).not.toHaveProperty("rowHeights");
  });

  it("never covers an override, and keeps one on a surviving merge", () => {
    const area = { ...rect, column: 0, columnSpan: 2 };
    expect(tableAfter(base, "merge", pos, area)).toBe(base);
    const extended = tableAfter(base, "columnAdd", pos, rect);
    const merged = tableAfter(extended, "merge", pos, { ...rect, columnSpan: 2 });
    expect(merged.merges).toHaveLength(1);
    const result = tableAfter(merged, "columnDelete", pos, rect);
    expect(result.cellAligns).toEqual([alignment]);
    expect(result.rows[1]![1]).toBe("12");
  });
});
