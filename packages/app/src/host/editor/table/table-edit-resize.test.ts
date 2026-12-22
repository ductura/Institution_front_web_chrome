// ED-OGL-4 "Uredi tablicu": the size of a table changed through the shared table-ops.
import { describe, expect, it } from "vitest";

import { MAX_TABLE_CELLS, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import { resizeTable } from "./table-edit.ts";

const table = (rows: string[][], extra: Partial<TableState> = {}): TableState => ({ rows, header: true, stripes: false, landscape: false, ...extra });

describe("resizeTable", () => {
  const base = table([["a", "b"], ["c", "d"]]);

  it("adds empty rows and columns at the end and keeps the text", () => {
    expect(resizeTable(base, 3, 3)?.rows).toEqual([["a", "b", ""], ["c", "d", ""], ["", "", ""]]);
  });
  it("cuts the last rows and columns", () => {
    expect(resizeTable(table([["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"]]), 2, 1)?.rows).toEqual([["a"], ["d"]]);
  });
  it("returns the same cells for the same size", () => {
    expect(resizeTable(base, 2, 2)?.rows).toEqual(base.rows);
  });
  it("refuses less than one cell", () => {
    expect(resizeTable(base, 0, 2)).toBeNull();
    expect(resizeTable(base, 2, 0)).toBeNull();
    expect(resizeTable(base, 1.5, 2)).toBeNull();
  });
  it("refuses a size past the cell limit", () => {
    expect(resizeTable(base, MAX_TABLE_CELLS, 2)).toBeNull();
  });
  it("drops a merge with the line it lived in", () => {
    const merged = table([["a", "b"], ["c", "d"]], { merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }] });
    expect(resizeTable(merged, 2, 1)?.merges ?? []).toEqual([]);
  });
});
