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
});
