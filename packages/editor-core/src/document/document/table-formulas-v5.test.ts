import { describe, expect, it } from "vitest";

import { validateDocumentV5 } from "./validate-v4";

// §2.25 of document v5: the formulas of a table (srv#2254). Invented data only.

const table = (cellFormulas: unknown, merges?: unknown) => ({
  schemaVersion: 5,
  sources: [],
  nodes: [
    {
      type: "table",
      id: "11111111-1111-4111-8111-111111111111",
      rows: [["Grad", "Broj"], ["Osijek", "15"], ["Ukupno", "15"]],
      header: true,
      stripes: false,
      landscape: false,
      ...(merges ? { merges } : {}),
      cellFormulas,
    },
  ],
});
const codes = (value: unknown) => {
  const outcome = validateDocumentV5(value);
  return outcome.ok ? [] : outcome.errors.map((error) => error.code);
};

describe("formulas of a v5 table", () => {
  it("keeps the formula of a cell, the header row being row 1 of the sheet", () => {
    const formulas = [{ row: 2, column: 1, formula: "=SUM(B2:B2)" }];
    const outcome = validateDocumentV5(table(formulas));
    expect(outcome.ok && outcome.doc.nodes[0]).toMatchObject({ cellFormulas: formulas });
  });

  it.each([
    ["an empty list", []],
    ["null", null],
    ["no equals sign", [{ row: 2, column: 1, formula: "SUM(B2)" }]],
    ["a broken formula", [{ row: 2, column: 1, formula: "=SUM(" }]],
    ["a cell outside the table", [{ row: 3, column: 0, formula: "=1" }]],
    ["the same cell twice", [{ row: 2, column: 1, formula: "=1" }, { row: 2, column: 1, formula: "=2" }]],
    ["cells out of order", [{ row: 2, column: 1, formula: "=1" }, { row: 1, column: 1, formula: "=2" }]],
  ])("refuses %s", (_name, formulas) => {
    expect(codes(table(formulas))).toContain("TABLE_CELL_FORMULAS_INVALID");
  });

  it("refuses an extra key of an item as an unknown field", () => {
    expect(codes(table([{ row: 2, column: 1, formula: "=1", value: "1" }]))).toContain("UNKNOWN_FIELD");
  });

  it("refuses a formula in a cell that a merge covers", () => {
    const merges = [{ row: 2, column: 0, rowSpan: 1, columnSpan: 2 }];
    expect(codes(table([{ row: 2, column: 1, formula: "=1" }], merges))).toContain("TABLE_CELL_FORMULAS_INVALID");
  });
});
