// TABLICA-XLSX-CSV-UVOZ-WEB: reading invented .xlsx files, the zip bounds and the file kinds.
import { describe, expect, it } from "vitest";

import { importParsedGrid, isRefusal, type ImportedSheet } from "./model";
import { openImportFile } from "./read-file";
import { serialToDateText, moveFormula, openXlsx, XlsxError } from "./xlsx";
import { STYLES, xlsxOf, zipOf } from "./xlsx-fixture";

const file = (name: string, bytes: Uint8Array) => ({ name, size: bytes.byteLength, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });

const SHEET1 = `<sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>
<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>10</v></c><c r="C2" s="3"><v>1.25</v></c></row>
<row r="3"><c r="A3" t="inlineStr"><is><r><t>Sve</t></r><r><t>ska</t></r></is></c><c r="B3"><f>B2*2</f><v>20</v></c><c r="C3" t="b"><v>1</v></c></row>
<row r="4"><c r="A4" s="1"><v>45000</v></c><c r="B4" s="2"><v>45000.5</v></c><c r="C4" t="e"><v>#DIV/0!</v></c></row>
<row r="5"><c r="A5" t="str"><f>"a"&amp;"b"</f><v>ab &amp; c</v></c><c r="D5"/><c r="E5" t="s"><v>9</v></c></row>
</sheetData>`;
const STRINGS = ["Naziv", "Količina", "Cijena", "Olovka"];

describe("openXlsx", () => {
  it("reads strings, numbers, inline text, calculated values, booleans, errors and dates", async () => {
    const book = await openXlsx(await xlsxOf({ sheets: [{ name: "Prvi", xml: SHEET1 }], strings: STRINGS, styles: STYLES }));
    expect(book.sheets).toEqual([{ name: "Prvi", hidden: false }]);
    const grid = await book.readSheet(0);
    const at = (row: number, column: number) => grid.cells.find((c) => c.row === row && c.column === column)?.value;
    expect([at(1, 1), at(1, 2), at(1, 3), at(2, 1)]).toEqual(["Naziv", "Količina", "Cijena", "Olovka"]);
    expect([at(2, 2), at(2, 3)]).toEqual([10, 1.25]);
    expect(at(3, 1)).toBe("Svesk" + "a");
    expect(at(3, 2)).toBe(20);
    expect(at(3, 3)).toBe("ISTINA");
    expect(at(4, 1)).toBe("15.3.2023.");
    expect(at(4, 2)).toBe("15.3.2023. 12:00");
    expect(at(4, 3)).toBe("#DIV/0!");
    expect(at(5, 1)).toBe("ab & c");
    expect(at(5, 5)).toBeUndefined();
    expect(grid.notes).toMatchObject({ formulas: 2, dates: 2, errors: 1, merged: 0 });
    expect([grid.rows, grid.columns]).toEqual([5, 3]);
  });

  it("imports only the last value of a formula the editor does not know", async () => {
    const book = await openXlsx(await xlsxOf({ sheets: [{ name: "F", xml: `<sheetData><row r="1"><c r="A1"><f>HYPERLINK("http://x","y")</f><v>7</v></c></row></sheetData>` }] }));
    const r = importParsedGrid(await book.readSheet(0)) as ImportedSheet;
    expect(r.cells.A1).toEqual({ value: 7 });
  });

  it("splits merged ranges: the value stays in the first cell and the count is reported", async () => {
    const xml = `<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Naslov</t></is></c><c r="B1" t="inlineStr"><is><t>skriveno</t></is></c></row>
<row r="2"><c r="A2"><v>1</v></c><c r="B2"><v>2</v></c></row></sheetData><mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>`;
    const book = await openXlsx(await xlsxOf({ sheets: [{ name: "M", xml }] }));
    const grid = await book.readSheet(0);
    expect(grid.notes.merged).toBe(1);
    expect(grid.cells.map((c) => `${c.row}:${c.column}`)).toEqual(["1:1", "2:1", "2:2"]);
  });

  it("reads the chosen sheet and marks hidden ones", async () => {
    const book = await openXlsx(await xlsxOf({
      sheets: [
        { name: "Prvi", xml: `<sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData>` },
        { name: "Drugi", hidden: true, xml: `<sheetData><row r="1"><c r="A1"><v>2</v></c></row></sheetData>` },
      ],
    }));
    expect(book.sheets).toEqual([{ name: "Prvi", hidden: false }, { name: "Drugi", hidden: true }]);
    expect((await book.readSheet(1)).cells[0]!.value).toBe(2);
    await expect(book.readSheet(2)).rejects.toMatchObject({ code: "no_sheet" });
  });

  it("uses the 1904 date system when the workbook says so", async () => {
    expect(serialToDateText(0, true)).toBe("1.1.1904.");
    expect(serialToDateText(1, false)).toBe("1.1.1900.");
    expect(serialToDateText(60, false)).toBeNull();
    expect(serialToDateText(61, false)).toBe("1.3.1900.");
    expect(serialToDateText(-1, false)).toBeNull();
  });

  it("refuses what is not a workbook", async () => {
    await expect(openXlsx(new Uint8Array([1, 2, 3]))).rejects.toMatchObject({ code: "not_zip" });
    await expect(openXlsx(await zipOf([{ name: "a.txt", data: new Uint8Array([65]) }]))).rejects.toBeInstanceOf(XlsxError);
  });

  it("refuses an encrypted part and a part that expands past its bound", async () => {
    const book = await openXlsx(await xlsxOf({ sheets: [{ name: "E", xml: `<sheetData/>` }], encrypted: true }));
    await expect(book.readSheet(0)).rejects.toMatchObject({ code: "encrypted" });
    const big = `<sheetData>${"<row r=\"1\"></row>".repeat(1_000_000)}</sheetData>`;
    const bomb = await openXlsx(await xlsxOf({ sheets: [{ name: "B", xml: big }] }));
    await expect(bomb.readSheet(0)).rejects.toMatchObject({ code: "too_large" });
  });

  it("refuses a sheet with more cells than it will scan", async () => {
    const cells = Array.from({ length: 200_001 }, (_, i) => `<c r="A${i + 1}"/>`).join("");
    const book = await openXlsx(await xlsxOf({ sheets: [{ name: "C", xml: `<sheetData><row r="1">${cells}</row></sheetData>` }] }));
    await expect(book.readSheet(0)).rejects.toMatchObject({ code: "too_many_cells" });
  });
});

describe("openImportFile", () => {
  it("reads a workbook and a CSV; the choice is by content, not name", async () => {
    const xlsx = await xlsxOf({ sheets: [{ name: "Prvi", xml: SHEET1 }], strings: STRINGS, styles: STYLES });
    const opened = await openImportFile(file("neka.csv", xlsx));
    expect(opened.kind).toBe("workbook");
    if (opened.kind === "workbook") {
      const first = await opened.read(0);
      expect(isRefusal(first as never)).toBe(false);
      expect((first as ImportedSheet).cells.B2).toEqual({ value: 10 });
    }
    const csv = await openImportFile(file("tablica.xlsx", new TextEncoder().encode("a;b\n1,5;2")));
    expect(csv.kind).toBe("csv");
  });

  it("reads a Windows-1250 CSV and says so", async () => {
    const bytes = Uint8Array.from([0x8a, 0x6b, 0x6f, 0x6c, 0x61, 0x3b, 0x31, 0x2c, 0x35]); // "Škola;1,5"
    const opened = await openImportFile(file("a.csv", bytes));
    expect(opened.kind).toBe("csv");
    if (opened.kind === "csv" && !isRefusal(opened.result)) {
      expect(opened.result.cells.A1).toEqual({ value: "Škola" });
      expect(opened.result.cells.B1).toEqual({ value: 1.5 });
      expect(opened.result.notes.legacyEncoding).toBe(true);
    }
  });

  it("names the files it cannot use", async () => {
    expect(await openImportFile({ name: "x.csv", size: 2 * 1024 * 1024 + 1 })).toEqual({ kind: "failed", reason: "file_too_big" });
    expect(await openImportFile(file("x.xls", Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0])))).toEqual({ kind: "failed", reason: "old_office" });
    expect(await openImportFile(file("x.csv", Uint8Array.from([65, 0, 66])))).toEqual({ kind: "failed", reason: "not_a_table" });
    expect(await openImportFile(file("x.xlsx", await zipOf([{ name: "a", data: new Uint8Array([1]) }])))).toEqual({ kind: "failed", reason: "unsupported_zip" });
    const enc = await openImportFile(file("x.xlsx", await xlsxOf({ sheets: [{ name: "E", xml: `<sheetData/>` }], encrypted: true })));
    expect(enc.kind).toBe("workbook");
    if (enc.kind === "workbook") expect(await enc.read(0)).toEqual({ kind: "failed", reason: "encrypted" });
  });

  it("an empty sheet is refused as empty", async () => {
    const opened = await openImportFile(file("x.xlsx", await xlsxOf({ sheets: [{ name: "E", xml: `<sheetData/>` }] })));
    if (opened.kind !== "workbook") throw new Error("workbook expected");
    expect(await opened.read(0)).toEqual({ kind: "empty" });
  });
});

const importOf = async (rows: string) => {
  const book = await openXlsx(await xlsxOf({ sheets: [{ name: "F", xml: `<sheetData>${rows}</sheetData>` }], styles: STYLES }));
  return importParsedGrid(await book.readSheet(0)) as ImportedSheet;
};
const n = (ref: string, v: number) => `<c r="${ref}"><v>${v}</v></c>`;
const f = (ref: string, text: string, v?: number | string) => `<c r="${ref}"><f>${text}</f>${v === undefined ? "" : `<v>${v}</v>`}</c>`;

describe("formulas", () => {
  it("keeps a formula the editor computes the same, absolute markers removed", async () => {
    const r = await importOf(`<row r="1">${n("A1", 2)}${n("B1", 3)}${f("C1", "SUM($A$1:B1)", 5)}${f("D1", "IF(C1&gt;4,A1,B1)", 2)}</row>`);
    expect(r.cells.C1).toEqual({ value: null, formula: "=SUM(A1:B1)" });
    expect(r.cells.D1).toEqual({ value: null, formula: "=IF(C1>4,A1,B1)" });
    expect(r.notes).toMatchObject({ formulasKept: 2, formulasAsValues: 0, formulasLost: 0 });
  });

  it("moves a shared formula to each cell that uses it", async () => {
    const r = await importOf(`<row r="1">${n("A1", 1)}<c r="B1"><f t="shared" ref="B1:B3" si="0">A1*$A$1+1</f><v>2</v></c></row>
<row r="2">${n("A2", 2)}<c r="B2"><f t="shared" si="0"/><v>3</v></c></row>
<row r="3">${n("A3", 3)}<c r="B3"><f t="shared" si="0"/><v>4</v></c></row>`);
    expect([r.cells.B2, r.cells.B3]).toEqual([{ value: null, formula: "=A2*A1+1" }, { value: null, formula: "=A3*A1+1" }]);
  });

  it("makes the sheet large enough for a range that reaches past the filled cells", async () => {
    const r = await importOf(`<row r="1">${n("A1", 4)}${f("B1", "SUM(A1:A9)", 4)}</row>`);
    expect([r.rows, r.columns]).toEqual([9, 2]);
    expect(r.cells.B1).toEqual({ value: null, formula: "=SUM(A1:A9)" });
  });

  it.each([
    ["an unknown function", "VLOOKUP(A1,A1:B1,2)"],
    ["another sheet", "Drugi!A1"],
    ["a range outside the grid", "SUM(A1:AA1)"],
    ["a row outside the grid", "A201+1"],
    ["a cycle", "C1+1"],
    ["a broken text", "SUM(A1,,"],
    ["command injection text", "cmd|' /c calc'!A0"],
    ["very deep brackets", `${"(".repeat(100)}1${")".repeat(100)}`],
    ["an over-long text", "1+".repeat(400) + "1"],
    ["a hostile range", "SUM(A1:ZZ9999999)"],
  ])("falls back to the saved value for %s", async (_what, text) => {
    const r = await importOf(`<row r="1">${n("A1", 1)}${n("B1", 1)}${f("C1", text.replace(/&/g, "&amp;"), 7)}</row>`);
    expect(r.cells.C1).toEqual({ value: 7 });
    expect(r.notes).toMatchObject({ formulasKept: 0, formulasAsValues: 1 });
  });

  it("keeps the saved value where the editor would compute another one (a date became text)", async () => {
    const r = await importOf(`<row r="1"><c r="A1" s="1"><v>45000</v></c>${f("B1", "MAX(A1:A1)", 45000)}</row>`);
    expect(r.cells.B1).toEqual({ value: 45000 });
  });

  it("does not take array formulas, and reports a formula with no saved value that cannot be held", async () => {
    const r = await importOf(`<row r="1">${n("A1", 1)}<c r="B1"><f t="array" ref="B1">SUM(A1:A1)</f><v>1</v></c>${f("C1", "NOW()")}${f("D1", "A1+1")}</row>`);
    expect(r.cells.B1).toEqual({ value: 1 });
    expect(r.cells.C1).toBeUndefined();
    expect(r.cells.D1).toEqual({ value: null, formula: "=A1+1" });
    expect(r.notes).toMatchObject({ formulasKept: 1, formulasAsValues: 1, formulasLost: 1 });
  });

  it("gives up every formula of a long hostile chain instead of checking it for ever", async () => {
    const rows = Array.from({ length: 30 }, (_, i) => `<row r="${i + 1}">${f(`A${i + 1}`, i === 0 ? "1" : `A${i}+1`, 1000 + i)}</row>`).join("");
    const r = await importOf(rows);
    expect(r.cells.A30).toEqual({ value: 1029 });
  });

  it("moves references only outside quoted text, and refuses one that leaves the grid", () => {
    expect(moveFormula('IF(A1="B2",LOG10(C$3),$D4)', 1, 1)).toBe('IF(B2="B2",LOG10(D3),D5)');
    expect(moveFormula("A1+1", -1, 0)).toBeNull();
  });
});
