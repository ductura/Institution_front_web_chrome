// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { cellRangeInput, planCellPaste } from "./cell-paste";
import { loadTableReader } from "./table-reader";

await loadTableReader();

const corner = { row: 0, column: 0 };
const at = { row: 1, column: 1 };
const table = { rows: [["A", "B"], ["C", ""]] };

describe("a TSV range in an existing table", () => {
  it.each(["\r", "\n", "\r\n"])("keeps quoted separators, doubled quotes and empty columns with %j", (end) => {
    const raw = ['\ufeff"a\tb"\t"c""d"\t', '\t\t', '"e' + end + 'f"\t2\t3', ""].join(end);
    expect(planCellPaste(table, at, raw)?.rows).toEqual([
      ["A", "B", "", ""], ["C", "a b", 'c"d', ""], ["", "", "", ""], ["", "e f", "2", "3"],
    ]);
  });

  it("keeps spaces inside quotes and trims ordinary fields", () => {
    expect(planCellPaste(table, corner, '"  A  "\t  B  \n"  "\t""')?.rows).toEqual([["  A  ", "B"], ["  ", ""]]);
  });

  it("only requests replacement when an occupied cell changes, including clearing it", () => {
    expect(planCellPaste(table, corner, "A\tB")?.replace).toBe(false);
    expect(planCellPaste(table, at, "A\tB")?.replace).toBe(false);
    expect(planCellPaste(table, corner, "A\t")?.replace).toBe(true);
    expect(planCellPaste(table, corner, "X\tB")?.replace).toBe(true);
    expect(table.rows).toEqual([["A", "B"], ["C", ""]]);
  });

  it("drops the formulas that a paste no longer leaves valid", () => {
    const attrs = { rows: [["1", "22"]], cellFormulas: [{ row: 0, column: 1, formula: "=A1+1" }] };
    const formulas = (cell: { row: number; column: number }, raw: string) => planCellPaste(attrs, cell, raw)?.attrs.cellFormulas;
    expect(formulas(corner, "7\t22")).toEqual(attrs.cellFormulas);
    expect(formulas(corner, "7\t8")).toBeNull();
    expect(formulas(corner, "7\t8\n9\t10")).toBeNull();
  });

  it("grows around other merges, fills and v5 dimensions without resetting the existing values", () => {
    const attrs = {
      ...table, merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }],
      rows: [["A", ""], ["C", ""]], cellFills: [{ row: 1, column: 0, color: "#ffff00" }],
      columnWidths: [80, 120], columnAligns: ["right", "left"], rowHeights: [0, 18], widthPercent: 80,
    };
    expect(planCellPaste(attrs, at, "1\t2\n3\t4")?.attrs).toEqual({
      ...attrs, rows: [["A", "", ""], ["C", "1", "2"], ["", "3", "4"]],
      columnWidths: [80, 120, 100], columnAligns: ["right", "left", "left"], rowHeights: [0, 18, 0],
    });
    expect(planCellPaste(attrs, corner, "1\t2")).toBeNull();
    expect(planCellPaste({ ...attrs, widthPercent: 20 }, at, "1\t2\t3")).toBeNull();
  });

  it.each(['"one\ttwo"', 'a\t"b', 'a\t"b"x', "a\tb\nc", "a\tb\nc\td\te", "a\tb\u200b"])(
    "refuses a malformed or non-rectangular grid as a whole: %j", (raw) => {
      expect(planCellPaste(table, at, raw)).toBeNull();
    },
  );

  it("limits the resulting rectangle and counts Unicode code points in every field", () => {
    const raw = Array<string>(999).fill("a\tb").join("\n");
    expect(planCellPaste(table, at, raw)?.rows).toHaveLength(1000);
    expect(planCellPaste(table, at, raw + "\na\tb")).toBeNull();
    expect(planCellPaste(table, at, "a\t" + "😀".repeat(1000))).not.toBeNull();
    expect(planCellPaste(table, at, "a\t" + "😀".repeat(1001))).toBeNull();
    expect(planCellPaste(table, corner, "\t".repeat(3000))).toBeNull();
  });
});

describe("clipboard representations of a range", () => {
  const html = "<table><tr><td>A</td></tr><tr><td></td></tr><tr><td>B</td></tr></table>";
  const data = { getData: () => html } as unknown as DataTransfer;

  it("uses a single-column Word rectangle even when plain text contains just paragraphs", () => {
    const input = cellRangeInput(data, "A\n\nB")!;
    expect(planCellPaste(table, at, input)?.rows).toEqual([["A", "B"], ["C", "A"], ["", ""], ["", "B"]]);
    expect(planCellPaste({ ...table, merges: [{ row: 0, column: 1, rowSpan: 2, columnSpan: 1 }] }, at, input)).toBeNull();
  });

  it("retains exact quoted Excel fields and never interprets plain text as markup", () => {
    const raw = '"  A  "\t"b""c"';
    expect(planCellPaste(table, corner, cellRangeInput(data, raw)!)?.rows[0]).toEqual(["  A  ", 'b"c']);
    expect(cellRangeInput({ getData: () => "" } as unknown as DataTransfer, html)).toBeNull();
    expect(planCellPaste(table, corner, { html: html + html })).toBeNull();
  });
});
