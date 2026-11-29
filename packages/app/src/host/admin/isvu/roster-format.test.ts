// WEB-NF7-UVOZ: the assumed Merlin/ISVU export format. Invented people and identifiers only.
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { csvImportMessages } from "./messages.hr";
import { COLUMNS, decodeExport, fileLine, headerKey, MAX_FILE_BYTES, readRosterExport, SERVER_HEADER } from "./roster-format";

const ok = (input: string, source: "merlin" | "isvu" = "merlin") => {
  const r = readRosterExport(input, source);
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r;
};

describe("readRosterExport", () => {
  it("keeps only the three columns of a Merlin export and leaves the rest in the browser", () => {
    const r = ok("Ime;Prezime;Korisničko ime;Adresa e-pošte;Grupa\nNina;Izmišljenić;nina@aai-test.hr;nina@primjer.invalid;G1\n");
    expect(r.csv).toBe(`${SERVER_HEADER}\nnina@aai-test.hr;Nina;Izmišljenić\n`);
    expect(r.csv).not.toContain("primjer.invalid");
    expect(r.csv).not.toContain("G1");
    expect(r.rows).toBe(1);
  });

  it("reads an ISVU export with a title line, a comma separator and a JMBAG that is never sent", () => {
    const r = ok("Izmišljeni kolegij 2026/2027\nJMBAG,Prezime,Ime,AAI@EduHr identifikator\n0000000001,Perić,Ana,ana@aai-test.hr\n", "isvu");
    expect(r.csv).toBe(`${SERVER_HEADER}\nana@aai-test.hr;Ana;Perić\n`);
    expect(r.csv).not.toContain("0000000001");
    expect(fileLine(r, 2)).toBe(3);
  });

  it("reads a tab-separated export, a byte order mark and CRLF", () => {
    const r = ok("﻿first name\tsurname\tusername\r\nIvo\tIzmišljenić\tivo@aai-test.hr\r\n");
    expect(r.csv).toBe(`${SERVER_HEADER}\nivo@aai-test.hr;Ivo;Izmišljenić\n`);
  });

  it("keeps quoted cells with separators and quotes, and maps the lines back to the file", () => {
    const r = ok('ime;prezime;identifikator\n\n"Ana; Marija";"Ko""ić";a@aai-test.hr\n"Ivo\nDrugi";Perić;b@aai-test.hr\nLu;Ban;c@aai-test.hr\n');
    expect(r.csv).toBe(`${SERVER_HEADER}\na@aai-test.hr;"Ana; Marija";"Ko""ić"\nb@aai-test.hr;"Ivo\nDrugi";Perić\nc@aai-test.hr;Lu;Ban\n`);
    expect([fileLine(r, 2), fileLine(r, 3), fileLine(r, 5)]).toEqual([3, 4, 6]);
    expect(fileLine(r, 99)).toBe(99);
  });

  it("sends a data line with an empty cell: the server decides it is unsuitable", () => {
    expect(ok("ime;prezime;identifikator\nAna;;\n").csv).toBe(`${SERVER_HEADER}\n;Ana;\n`);
  });

  it("names the missing columns, per source", () => {
    expect(readRosterExport("Ime;Prezime;Adresa e-pošte\nAna;Perić;a@primjer.invalid\n", "merlin")).toEqual({ ok: false, reason: "columns", missing: ["identifier"] });
    // ISVU is not assumed to use Merlin's English names
    expect(readRosterExport("first name;surname;username\n", "isvu")).toEqual({ ok: false, reason: "columns", missing: ["identifier", "givenName", "familyName"] });
  });

  it("does not take a header past the first lines", () => {
    const filler = Array.from({ length: 10 }, (_, i) => `naslov ${i}`).join("\n");
    expect(readRosterExport(`${filler}\nime;prezime;identifikator\n`, "merlin")).toMatchObject({ ok: false, reason: "columns" });
  });

  it("refuses an empty text and an open quote", () => {
    expect(readRosterExport(" \n\n", "merlin")).toEqual({ ok: false, reason: "empty" });
    expect(readRosterExport('ime;prezime;identifikator\n"Ana;Perić;a@aai-test.hr\n', "merlin")).toEqual({ ok: false, reason: "malformed" });
  });

  it("refuses a quote inside an unquoted cell or text after a closing quote instead of changing the data", () => {
    const head = "identifikator;ime;prezime\n";
    expect(readRosterExport(`${head}a"@aai-test.hr";Ana;Perić\n`, "merlin")).toEqual({ ok: false, reason: "malformed" });
    expect(readRosterExport(`${head}a@aai-test.hr;Ana "Nina";Perić\n`, "merlin")).toEqual({ ok: false, reason: "malformed" });
    expect(readRosterExport(`${head}a@aai-test.hr;"Ana"x;Perić\n`, "merlin")).toEqual({ ok: false, reason: "malformed" });
    expect(ok(`${head}a@aai-test.hr;"Ana ""Nina""";""\n`).csv).toBe(`${SERVER_HEADER}\na@aai-test.hr;"Ana ""Nina""";\n`);
  });

  it("compares header names without case, diacritics and extra spaces", () => {
    expect(headerKey("  KORISNIČKO   ime ")).toBe("korisnicko ime");
    expect(headerKey("Elektronički identitet")).toBe("elektronicki identitet");
    expect(headerKey("Đ")).toBe("d");
    for (const source of Object.values(COLUMNS)) for (const names of Object.values(source)) for (const n of names) expect(headerKey(n)).toBe(n);
  });
});

describe("decodeExport", () => {
  it("reads UTF-8, falls back to Windows-1250 and refuses a too large file", () => {
    expect(decodeExport(new TextEncoder().encode("Prezime;Ime\nKošić;Đuro").buffer as ArrayBuffer)).toBe("Prezime;Ime\nKošić;Đuro");
    // "Košić" in Windows-1250: š = 0x9A, ć = 0xE6
    expect(decodeExport(new Uint8Array([0x4b, 0x6f, 0x9a, 0x69, 0xe6]).buffer)).toBe("Košić");
    expect(decodeExport(new ArrayBuffer(MAX_FILE_BYTES + 1))).toBeNull();
  });
});

describe("the texts of the file import", () => {
  it("hold no forbidden term (Ductus PRODUCT §5)", () => {
    const texts = [csvImportMessages.lead, csvImportMessages.fileLabel, csvImportMessages.fileTooLarge, csvImportMessages.fileReadError,
      csvImportMessages.csvHint.merlin, csvImportMessages.csvHint.isvu, csvImportMessages.missingColumns("Ime"),
      ...Object.values(csvImportMessages.column).flatMap((c) => Object.values(c))];
    for (const value of texts) expect(findForbiddenTerms(value, "hr")).toEqual([]);
  });
});
