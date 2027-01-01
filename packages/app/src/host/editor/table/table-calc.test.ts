// ED-POB-88: the order of the rows by a column, and the sum and the average of the numbers above a cell. Invented cells.
import { describe, expect, it } from "vitest";

import { decimalOf, roundColumn, sortByColumn, sortRefusal, totalAbove, withTotal } from "./table-calc";
import type { TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";

const table = (rows: string[][], more: Partial<TableState> = {}): TableState => ({ rows, header: true, stripes: false, landscape: false, ...more });
const column = (cells: string[], more?: Partial<TableState>) => table([["N"], ...cells.map((cell) => [cell])], more);
const one = (row: number, col = 0) => ({ row, column: col, rowSpan: 1, columnSpan: 1 });
const sorted = (cells: string[], down = false) => sortByColumn(column(cells), { row: 1, column: 0 }, one(1), down)!.table.rows.slice(1).map((row) => row[0]);
const total = (kind: "sum" | "average", cells: string[]) => totalAbove(column([...cells, ""]), kind, { row: cells.length + 1, column: 0 });

describe("the order of the rows", () => {
  it("follows the Croatian alphabet", () => {
    expect(sorted(["Žito", "Ćuk", "Njiva", "Čaša", "Cvijet", "Nula", "Ljeto", "Luk", "Šuma", "Džep", "Duga", "Đak", "Zec"]))
      .toEqual(["Cvijet", "Čaša", "Ćuk", "Duga", "Džep", "Đak", "Luk", "Ljeto", "Nula", "Njiva", "Šuma", "Zec", "Žito"]);
  });
  it("puts numbers, shares and dates by their size, and empty cells last either way", () => {
    expect(sorted(["10", "", "9,5", "1.200", "-3"])).toEqual(["-3", "9,5", "10", "1.200", ""]);
    expect(sorted(["10", "", "9,5", "1.200", "-3"], true)).toEqual(["1.200", "10", "9,5", "-3", ""]);
    expect(sorted(["12,5 %", "7 %", "100%"])).toEqual(["7 %", "12,5 %", "100%"]);
    expect(sorted(["3. 2. 2026.", "14. 1. 2026.", "1. 12. 2025."])).toEqual(["1. 12. 2025.", "14. 1. 2026.", "3. 2. 2026."]);
    expect(sorted(["Skupina 10", "Skupina 2"])).toEqual(["Skupina 2", "Skupina 10"]);
  });
  it.each(["29. 2. 2024.", "29.02.2000", "28. 2. 1900", "30. 4. 2026.", "31.12.2025"])(
    "orders a valid month end %s chronologically, keeping equal dates stable both ways", (last) => {
      const first = "1. 1. 2027.", same = "01.01.2027";
      expect(sorted([first, "", last, same])).toEqual([last, first, same, ""]);
      expect(sorted([last, first, "", same], true)).toEqual([first, same, last, ""]);
    },
  );
  it.each(["0. 1. 2026.", "1. 0. 2026.", "29. 2. 1900.", "29.02.2025", "30. 2. 2024.", "31. 4. 2026.", "31.6.2026", "31.9.2026", "31.11.2026"])(
    "uses text order for the whole column when %s is not a date", (invalid) => {
      const earlier = "28. 2. 2026.", later = "1. 3. 2026.";
      const result = sorted([earlier, invalid, later]);
      expect(result).toContain(invalid);
      expect(result.filter((cell) => cell !== invalid)).toEqual([later, earlier]);
    },
  );
  it("moves whole rows with their colours, keeps equal rows as they stood, and leaves the heading and the totals", () => {
    const before = table([["Grad", "Broj"], ["B", "2"], ["A", "1"], ["C", "1"], ["Ukupno", "4"]], { cellFills: [{ row: 1, column: 0, color: "#F2F2F2" }] });
    const done = sortByColumn(before, { row: 1, column: 1 }, one(1, 1), false)!;
    expect(done.table.rows).toEqual([["Grad", "Broj"], ["A", "1"], ["C", "1"], ["B", "2"], ["Ukupno", "4"]]);
    expect(done.table.cellFills).toEqual([{ row: 3, column: 0, color: "#F2F2F2" }]);
    expect(done.cell).toEqual({ row: 3, column: 1 });
    expect(sortByColumn(done.table, done.cell, one(3, 1), false)!.changed).toBe(false);
  });
  it("sorts only the chosen rows when several are chosen", () => {
    expect(sortByColumn(column(["c", "b", "a"]), { row: 1, column: 0 }, { ...one(1), rowSpan: 2 }, false)!.table.rows.flat()).toEqual(["N", "b", "c", "a"]);
  });
  it("is refused for one row and for rows with merged cells", () => {
    expect(sortRefusal(column(["a"]), one(1))).toBe("few");
    expect(sortRefusal(column(["a", "Ukupno"]), one(1))).toBe("few");
    const merged = table([["x", "y"], ["Skupina", ""], ["b", "2"], ["a", "1"]], { merges: [{ row: 1, column: 0, rowSpan: 1, columnSpan: 2 }] });
    expect(sortRefusal(merged, one(2))).toBe("merged");
    expect(sortRefusal(merged, { ...one(2), rowSpan: 2 })).toBeNull();
  });
});

describe("the sum and the average", () => {
  it("reads only what is wholly a number", () => {
    for (const text of ["", "3.14", "1.23", "12 kg", "5 %", "2026.", "1,2,3", "1.000 000"]) expect(decimalOf(text), text).toBeNull();
    expect(decimalOf("−1 250,50")).toMatchObject({ units: -125050n, decimals: 2 });
  });
  it("adds without drift and writes the number as the column does", () => {
    expect(total("sum", ["0,1", "0,2"])).toEqual({ text: "0,3", count: 2, rounded: false });
    expect(total("sum", ["1.200", "", "850,50"])).toEqual({ text: "2.050,50", count: 2, rounded: false });
    expect(total("sum", ["900", "200"])!.text).toBe("1100");
    expect(total("sum", ["-0,5", "0,2"])!.text).toBe("-0,3");
    expect(total("sum", ["99999999999999999999", "1"])!.text).toBe("100000000000000000000");
  });
  it("says when the average is rounded", () => {
    expect(total("average", ["1", "2"])).toEqual({ text: "1,5", count: 2, rounded: false });
    expect(total("average", ["2", "4"])!.text).toBe("3");
    expect(total("average", ["1", "1", "2"])).toEqual({ text: "1,33", count: 3, rounded: true });
    expect(total("average", ["-1", "-1", "-3"])!.text).toBe("-1,67");
    expect(total("average", ["1,005", "1,006"])).toEqual({ text: "1,006", count: 2, rounded: true });
  });
  it("does not count an earlier total, and never writes over text or beside a cell that is no number", () => {
    const both = table([["", "Broj"], ["a", "2"], ["b", "4"], ["Ukupno", "6"], ["Prosjek", ""]]);
    expect(totalAbove(both, "average", { row: 4, column: 1 })!.text).toBe("3");
    expect(withTotal(both, "average", { row: 4, column: 1 })!.rows[4]).toEqual(["Prosjek", "3"]);
    expect(withTotal(both, "sum", { row: 3, column: 1 })).toBeNull();
    expect(total("sum", ["1", "oko 5"])).toBeNull();
    expect(total("sum", [])).toBeNull();
  });
});

describe("the decimals of a column (ED-POB-138)", () => {
  const rounded = (cells: string[], decimals: number) => roundColumn(column(cells), { row: 1, column: 0 }, one(1), decimals);
  const texts = (cells: string[], decimals: number) => rounded(cells, decimals).table.rows.slice(1).map((row) => row[0]);
  it("writes every number with the same decimals, half away from zero, and keeps percent, groups and the minus sign", () => {
    expect(texts(["1,005", "-2,345", "7", "1.234,5", "12,5 %", "\u22120,125"], 2)).toEqual(["1,01", "-2,35", "7,00", "1.234,50", "12,50 %", "\u22120,13"]);
    expect(texts(["2,5", "-2,5", "0,4", "-0,4"], 0)).toEqual(["3", "-3", "0", "0"]);
  });
  it("leaves text, empty cells and the heading, and counts only what changes", () => {
    expect(texts(["oko 5", "", "3,0"], 1)).toEqual(["oko 5", "", "3,0"]);
    expect(rounded(["oko 5", "", "3,0"], 1)).toMatchObject({ count: 1, changed: 0 });
    expect(rounded(["a"], 1).count).toBe(0);
  });
  it("keeps to the chosen rows", () => {
    const done = roundColumn(column(["1,25", "1,25", "1,25"]), { row: 1, column: 0 }, { ...one(1), rowSpan: 2 }, 1);
    expect(done.table.rows.flat()).toEqual(["N", "1,3", "1,3", "1,25"]);
  });
});
