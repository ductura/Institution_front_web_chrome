// TABLICA-XLSX-CSV-UVOZ-WEB: the CSV reader and the number reading. Invented data only.
import { describe, expect, it } from "vitest";

import { detectDelimiter, parseCsv } from "./csv";
import { importCsvText, isRefusal, parseImportedNumber, type ImportedSheet } from "./model";

const ok = (text: string): ImportedSheet => {
  const r = importCsvText(text);
  if (isRefusal(r)) throw new Error(`refused: ${JSON.stringify(r)}`);
  return r;
};

describe("parseCsv", () => {
  it("reads quotes, doubled quotes, delimiters and line breaks inside quotes", () => {
    expect(parseCsv('a;"b;c";"d ""q"" e"\n"x\ny";2;3\r\n').rows).toEqual([["a", "b;c", 'd "q" e'], ["x\ny", "2", "3"]]);
  });
  it("drops a byte order mark and ends the last row without a line break", () => {
    expect(parseCsv("\uFEFFa,b\n1,2").rows).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("picks the delimiter used outside quotes", () => {
    expect(detectDelimiter("a;b;c\n1,5;2,5;3")).toBe(";");
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectDelimiter("a\tb\n1\t2")).toBe("\t");
    expect(detectDelimiter('"a;b;c",d\n1,2')).toBe(",");
  });
  it("keeps empty fields and an empty quoted field as rows of text", () => {
    expect(parseCsv("a;;c\n;\"\";\n").rows).toEqual([["a", "", "c"], ["", "", ""]]);
  });
});

describe("parseImportedNumber", () => {
  it.each([
    ["12", 12], ["-3", -3], ["12,5", 12.5], ["12.5", 12.5], ["0,25", 0.25], ["1.234,56", 1234.56], ["1,234.56", 1234.56],
    ["1.234.567", 1234567], ["1,234,567", 1234567], ["1.234", 1.234], [" 7 ", 7], ["-0", 0],
  ])("%s is the number %s", (text, value) => expect(parseImportedNumber(text)).toBe(value));
  it.each(["007", "+5", "12%", "5 kn", "1e5", "1,2,3", "1..2", "", "abc", "1234567890123456", "00,5", "0x10", "١٢"])(
    "%j stays text", (text) => expect(parseImportedNumber(text)).toBeNull());
});

describe("importCsvText", () => {
  it("turns decimal commas into numbers and keeps text, with the header on row 1", () => {
    const s = ok("Naziv;Količina;Cijena\nOlovka;10;1,25\nSveska;3;12,5\n");
    expect(s.rows).toBe(3);
    expect(s.columns).toBe(3);
    expect(s.cells.A1).toEqual({ value: "Naziv" });
    expect(s.cells.C2).toEqual({ value: 1.25 });
    expect(s.cells.C3).toEqual({ value: 12.5 });
    expect(s.notes.header).toBe(true);
  });
  it("does not call a row of numbers a header, and a table with no number has no header", () => {
    expect(ok("1;2\n3;4").notes.header).toBe(false);
    expect(ok("a;b\nc;d").notes.header).toBe(false);
  });
  it("skips empty fields: empty cells are absent", () => {
    const s = ok("a;;c\n;;\n;b;");
    expect(Object.keys(s.cells).sort()).toEqual(["A1", "B3", "C1"]);
    expect(s.rows).toBe(3);
  });
  it("keeps text that starts with = as text and counts it", () => {
    const s = ok("a\n=1+1");
    expect(s.cells.A2).toEqual({ value: "=1+1" });
    expect(s.cells.A2!.formula).toBeUndefined();
    expect(s.notes.formulaLikeText).toBe(1);
  });
  it("refuses an empty file", () => {
    expect(importCsvText("")).toEqual({ kind: "empty" });
    expect(importCsvText("\n\n;;\n")).toEqual({ kind: "empty" });
  });
  it("refuses over the limits and says which one, never cutting", () => {
    const rows = Array.from({ length: 201 }, (_, i) => `r${i}`).join("\n");
    expect(importCsvText(rows)).toEqual({ kind: "too_large", limit: "rows", found: 201, allowed: 200 });
    const cols = Array.from({ length: 27 }, (_, i) => `c${i}`).join(";");
    expect(importCsvText(cols)).toEqual({ kind: "too_large", limit: "columns", found: 27, allowed: 26 });
    const cells = Array.from({ length: 150 }, (_, r) => Array.from({ length: 21 }, (_, c) => `${r}${c}x`).join(";")).join("\n");
    expect(importCsvText(cells)).toEqual({ kind: "too_large", limit: "cells", found: 3150, allowed: 3000 });
    expect(importCsvText("x".repeat(1001))).toEqual({ kind: "too_large", limit: "cell_text", found: 1001, allowed: 1000 });
  });
  it("accepts the largest sheet: 200 rows by 15 columns is 3000 cells", () => {
    const text = Array.from({ length: 200 }, (_, r) => Array.from({ length: 15 }, (_, c) => `t${r}_${c}`).join(";")).join("\n");
    const s = ok(text);
    expect([s.rows, s.columns, s.filled]).toEqual([200, 15, 3000]);
  });
  it("round trip: a cell with delimiter, quote and line break survives as text", () => {
    const s = ok('"a;b";"c ""d"" { } \\ ~";"x\ny"');
    expect([s.cells.A1!.value, s.cells.B1!.value, s.cells.C1!.value]).toEqual(["a;b", 'c "d" { } \\ ~', "x\ny"]);
  });
});
