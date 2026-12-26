// TABLICA-XLSX-CSV-UVOZ-WEB: the plan that puts an import into a work. Every document of the plan must be reachable from the
// one before it by steps the journal can record, and replaying all of them must give the imported sheet exactly.
import { describe, expect, it } from "vitest";

import { applySheetSteps, canonicalSheetDocument, validateSheetDocument, type SheetDocument, type SheetStep } from "../../../../../editor-core/src/sheet/index.ts";
import { stepsBetween } from "../sheet/SheetPage";
import { importCsvText, isRefusal, planReplace, CELLS_PER_CHANGE, type ImportedSheet } from "./model";

const sheetWith = (rows: number, columns: number, filled: number): SheetDocument => ({
  schemaVersion: 1,
  kind: "spreadsheet",
  sheets: [
    { id: "s1", name: "List1", rows, columns, cells: Object.fromEntries(Array.from({ length: filled }, (_, i) => [`${String.fromCharCode(65 + (i % columns))}${Math.floor(i / columns) + 1}`, { value: `star${i}` }])) },
    { id: "s2", name: "List2", rows: 2, columns: 2, cells: { A1: { value: "druga" } } },
  ],
});

function imported(rows: number, columns: number): ImportedSheet {
  const text = Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => (c === 0 ? `r${r}` : `${r},${c}`)).join(";")).join("\n");
  const s = importCsvText(text);
  if (isRefusal(s)) throw new Error("refused");
  return s;
}

async function replay(from: SheetDocument, plan: SheetDocument[]): Promise<SheetDocument> {
  let doc = from;
  for (const next of plan) {
    expect(validateSheetDocument(next).ok).toBe(true);
    const steps = await stepsBetween(doc, next);
    expect(steps).not.toBeNull();
    expect(steps!.length).toBeLessThanOrEqual(CELLS_PER_CHANGE + 2);
    const applied = await applySheetSteps(doc, steps as SheetStep[]);
    expect(applied.ok).toBe(true);
    doc = (applied as { ok: true; doc: SheetDocument }).doc;
    expect(canonicalSheetDocument(doc)).toBe(canonicalSheetDocument(next));
  }
  return doc;
}

describe("planReplace", () => {
  it("grows a small sheet to the import; the other sheet is untouched", async () => {
    const before = sheetWith(3, 2, 4);
    const sheet = imported(12, 5);
    const plan = planReplace(before, "s1", sheet)!;
    const last = await replay(before, plan);
    expect(last.sheets[0]).toEqual({ id: "s1", name: "List1", rows: 12, columns: 5, cells: sheet.cells });
    expect(last.sheets[1]).toEqual(before.sheets[1]);
  });

  it("shrinks a larger sheet and replaces its old cells", async () => {
    const before = sheetWith(30, 8, 120);
    const sheet = imported(4, 2);
    const last = await replay(before, planReplace(before, "s1", sheet)!);
    expect(last.sheets[0]).toEqual({ id: "s1", name: "List1", rows: 4, columns: 2, cells: sheet.cells });
  });

  it("writes a large import (100 x 15) in recordable batches over a half-full sheet", async () => {
    const before = sheetWith(40, 15, 600);
    const sheet = imported(100, 15);
    const plan = planReplace(before, "s1", sheet)!;
    const last = await replay(before, plan);
    expect(Object.keys(last.sheets[0]!.cells)).toHaveLength(1500);
    expect(last.sheets[0]).toEqual({ id: "s1", name: "List1", rows: 100, columns: 15, cells: sheet.cells });
  }, 60_000);

  it("writes imported formulas as recordable steps", async () => {
    const before = sheetWith(2, 2, 2);
    const sheet: ImportedSheet = { ...imported(2, 2), cells: { A1: { value: 1 }, B2: { value: null, formula: "=A1*2" } } };
    const last = await replay(before, planReplace(before, "s1", sheet)!);
    expect(last.sheets[0]!.cells).toEqual(sheet.cells);
  });

  it("returns nothing for an unknown sheet and leaves the input untouched", () => {
    const before = sheetWith(3, 2, 2);
    const copy = structuredClone(before);
    expect(planReplace(before, "nema", imported(2, 2))).toBeNull();
    planReplace(before, "s1", imported(5, 5));
    expect(before).toEqual(copy);
  });

  it("refuses a plan whose result would hold too many cells together with the other sheets", () => {
    const before = sheetWith(100, 15, 1);
    before.sheets.push({ id: "s3", name: "List3", rows: 200, columns: 5, cells: Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`${String.fromCharCode(65 + (i % 5))}${Math.floor(i / 5) + 1}`, { value: i }])) });
    expect(planReplace(before, "s1", imported(200, 15))).toBeNull();
  });
});
