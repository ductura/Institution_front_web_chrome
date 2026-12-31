import { describe, expect, it } from "vitest";

import { openImportFile } from "../sheet-import/read-file.ts";
import { xlsxOf } from "../sheet-import/xlsx-fixture.ts";
import { tableFromFile } from "./table-import.ts";

const fileOf = (name: string, bytes: Uint8Array) => ({ name, size: bytes.byteLength, arrayBuffer: async () => bytes.slice().buffer });
const csv = async (text: string) => {
  const opened = await openImportFile(fileOf("tablica.csv", new TextEncoder().encode(text)));
  if (opened.kind !== "csv") throw new Error(opened.kind);
  return tableFromFile(opened.result, opened.text);
};

describe("table from a file", () => {
  it("keeps CSV fields as written and reads the header row", async () => {
    expect(await csv('Mjesec;Iznos;Šifra\nsiječanj;12,50;007\n"ve\nljača";1.234,56;008\n')).toEqual({
      table: { header: true, rows: [["Mjesec", "Iznos", "Šifra"], ["siječanj", "12,50", "007"], ["ve ljača", "1.234,56", "008"]] },
    });
  });

  it("shows an .xlsx cell as the sheet does: a formula as its result, a decimal comma", async () => {
    const xml = '<sheetData><row r="1"><c r="A1"><v>1.5</v></c><c r="B1"><f>A1*2</f><v>3</v></c><c r="C1"><v>0.25</v></c></row></sheetData>';
    const opened = await openImportFile(fileOf("t.xlsx", await xlsxOf({ sheets: [{ name: "List1", xml }] })));
    if (opened.kind !== "workbook") throw new Error(opened.kind);
    expect(tableFromFile(await opened.read(0), null)).toEqual({ table: { header: false, rows: [["1,5", "3", "0,25"]] } });
  });

  it("refuses an empty file, a file over the sheet limits and one over the table limit", async () => {
    expect(await csv("\n\n")).toEqual({ refused: expect.stringContaining("nijedne popunjene") });
    expect(await csv("a\n".repeat(201))).toEqual({ refused: expect.stringContaining("Ništa nije uvezeno") });
    // 200 rows and 26 columns pass the sheet, not the table of a document.
    expect(await csv(`${"a;".repeat(25)}a\n${"\n".repeat(198)}${"b;".repeat(25)}b\n`)).toEqual({ refused: expect.stringContaining("najviše 3000 ćelija") });
  });

  it("refuses a file over 2 MiB and one with too many columns", async () => {
    expect(await openImportFile(fileOf("v.csv", new Uint8Array(2 * 1024 * 1024 + 1)))).toEqual({ kind: "failed", reason: "file_too_big" });
    expect(await csv(`${"a;".repeat(26)}a\n`)).toEqual({ refused: expect.stringContaining("27 stupaca") });
  });

  it("says why an .xlsx that unpacks past the bound or is broken is refused", async () => {
    const bomb = await openImportFile(fileOf("b.xlsx", await xlsxOf({ sheets: [{ name: "B", xml: `<sheetData>${'<row r="1"></row>'.repeat(600_000)}</sheetData>` }] })));
    if (bomb.kind !== "workbook") throw new Error(bomb.kind);
    expect(tableFromFile(await bomb.read(0), null)).toEqual({ refused: expect.stringContaining("prevelika") });
    const whole = await xlsxOf({ sheets: [{ name: "K", xml: "<sheetData/>" }] });
    expect(await openImportFile(fileOf("k.xlsx", whole.slice(0, whole.length - 30)))).toEqual({ kind: "failed", reason: "unsupported_zip" });
  });

  it("runs no formula and reads no macro", async () => {
    expect(await csv('=1+1;=HYPERLINK("x")\n')).toEqual({ table: { header: false, rows: [["=1+1", '=HYPERLINK("x")']] } });
    // The macro part is marked encrypted: reading it at all would refuse the file.
    const xml = '<sheetData><row r="1"><c r="A1"><f>WEBSERVICE("x")</f><v>7</v></c></row></sheetData>';
    const macro = { name: "xl/vbaProject.bin", data: new Uint8Array([1]), flags: 1 };
    const opened = await openImportFile(fileOf("m.xlsm", await xlsxOf({ sheets: [{ name: "M", xml }], extra: [macro] })));
    if (opened.kind !== "workbook") throw new Error(opened.kind);
    expect(tableFromFile(await opened.read(0), null)).toEqual({ table: { header: false, rows: [["7"]] } });
  });
});
