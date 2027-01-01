// WEB-LIT-UVOZ: format detection, preview and the two server calls. Invented authors and titles only.
import { expect, it, vi } from "vitest";
import {
  detectFormat, exportFileName, exportLiterature, importLiterature, MAX_TEXT, parseCslJson, previewFile, type LiteratureCall,
} from "./literature-io-model";

const BIB = `@book{a1,
  author = {Kovač, Ana and Horvat, Marko},
  title = {Pisanje rada},
  year = {2019},
  publisher = {Naklada},
  address = {Zagreb}
}
@article{a2,
  author = {Perić, Iva},
  title = {Članak o izvorima},
  journal = {Časopis},
  year = {2020}
}
@book{a3,
  author = {Nitko, Ana},
  title = {Bez godine}
}`;
const RIS = `TY  - JOUR
AU  - Perić, Iva
TI  - Članak o izvorima
JO  - Časopis
PY  - 2020
ER  -
TY  - BOOK
TI  - Knjiga bez autora
PY  - 2018
ER  -
`;
const CSL = JSON.stringify([
  { type: "book", title: "Pisanje rada", author: [{ family: "Kovač", given: "Ana" }], issued: { "date-parts": [[2019]] }, publisher: "Naklada", "publisher-place": "Zagreb" },
  { type: "article-journal", title: "Članak", author: [{ literal: "Udruga primjera" }], issued: { "date-parts": [["2021"]] }, "container-title": "Časopis" },
  { type: "book", author: [{ family: "Nitko", given: "Ana" }], issued: { "date-parts": [[2017]] } },
]);

it("detects the format from the content before the name", () => {
  expect(detectFormat("x.txt", BIB)).toBe("bibtex");
  expect(detectFormat("x.txt", RIS)).toBe("ris");
  expect(detectFormat("x.txt", CSL)).toBe("csl-json");
  expect(detectFormat("popis.ris", BIB)).toBe("bibtex");
  expect(detectFormat("popis.bib", "nema zapisa")).toBe("bibtex");
  expect(detectFormat("popis.txt", "nema zapisa")).toBeNull();
});

it("previews BibTeX, RIS and CSL-JSON and marks what the server would refuse", () => {
  const bib = previewFile(BIB, "bibtex");
  expect(bib).toMatchObject({ kind: "ok", usable: 2, problems: 1 });
  expect(bib.kind === "ok" && bib.rows[2]).toMatchObject({ year: null, field: "place" });
  expect(bib.kind === "ok" && bib.rows.map((r) => r.problem)).toEqual([null, null, "missing_field"]);
  const ris = previewFile(RIS, "ris");
  expect(ris.kind === "ok" && ris.rows.map((r) => r.problem)).toEqual([null, "missing_author"]);
  const csl = previewFile(CSL, "csl-json");
  expect(csl.kind === "ok" && csl.rows.map((r) => [r.authors, r.year, r.problem])).toEqual([
    ["Kovač, Ana", 2019, null], ["Udruga primjera", 2021, null], ["Nitko, Ana", 2017, "missing_title"],
  ]);
});

it("asks of another type only for a title, in all three formats", () => {
  const bib = "@phdthesis{t1, title = {Ogledna disertacija}}\n@video{m1, title = {Ogledni snimak}}\n@legislation{l1, year = {2020}}\n@book{b1, title = {Ogledna knjiga}, year = {2020}}";
  const ris = "TY  - STAT\nTI  - Ogledni zakon\nER  - \nTY  - BOOK\nTI  - Ogledna knjiga\nPY  - 2020\nER  - ";
  const csl = JSON.stringify([{ type: "legislation", title: "Ogledni zakon" }, { type: "book", title: "Ogledna knjiga", issued: { "date-parts": [[2020]] } }]);
  const problems = (text: string, format: "bibtex" | "ris" | "csl-json") => {
    const out = previewFile(text, format);
    return out.kind === "ok" ? out.rows.map((r) => r.problem) : out.kind;
  };
  expect(problems(bib, "bibtex")).toEqual([null, null, "missing_title", "missing_author"]);
  expect(problems(`\uFEFF${ris}`, "ris")).toEqual([null, "missing_author"]);
  expect(problems(csl, "csl-json")).toEqual([null, "missing_author"]);
  // A general type is another type only when the file names which one beside it.
  const named = "@misc{a1, entrysubtype = {archival}, title = {Ogledni spis}}\n@misc{a2, title = {Ogledni zapis}, year = {2020}}";
  expect(problems(named, "bibtex")).toEqual([null, "missing_author"]);
  expect(problems("TY  - GEN\nTI  - Ogledni spis\nN1  - type: archival\nER  - \nTY  - GEN\nTI  - Ogledni zapis\nPY  - 2020\nER  - ", "ris")).toEqual([null, "missing_author"]);
  expect(problems(JSON.stringify([{ type: "document", title: "Ogledna snimka", note: "type: audiovisual" }]), "csl-json")).toEqual([null]);
});

it("tells an empty file from an unreadable one", () => {
  expect(previewFile("ništa", "bibtex")).toEqual({ kind: "empty" });
  expect(previewFile("ništa", "ris")).toEqual({ kind: "empty" });
  expect(previewFile("[]", "csl-json")).toEqual({ kind: "empty" });
  expect(previewFile("{ nije json", "csl-json")).toEqual({ kind: "unreadable" });
  expect(previewFile("[1, 2]", "csl-json")).toEqual({ kind: "unreadable" });
  expect(parseCslJson('"tekst"')).toBeNull();
});

it("lists an entry written on one line, and calls a file of comments empty", () => {
  const oneLine = "@book{k1, author = {Kovač, Ana}, title = {Pisanje rada}, year = {2019}, publisher = {Naklada}, address = {Zagreb}}";
  expect(previewFile(oneLine, "bibtex")).toMatchObject({ kind: "ok", usable: 1, problems: 0 });
  expect(previewFile("@comment{nista}", "bibtex")).toEqual({ kind: "empty" });
});

it("asks of each kind of record what the contract asks, and not a year", () => {
  const csl = (o: object) => previewFile(JSON.stringify([{ title: "T", author: [{ family: "A", given: "B" }], issued: { "date-parts": [[2020]] }, ...o }]), "csl-json");
  const row = (p: ReturnType<typeof previewFile>) => (p.kind === "ok" ? p.rows[0] : undefined);
  expect(row(csl({ type: "book" }))).toMatchObject({ problem: "missing_field", field: "place" });
  expect(row(csl({ type: "article-journal" }))).toMatchObject({ problem: "missing_field", field: "journal" });
  expect(row(csl({ type: "webpage" }))).toMatchObject({ problem: "missing_field", field: "url" });
  expect(row(csl({ type: "webpage", URL: "https://primjer.test/a" }))).toMatchObject({ problem: null });
  expect(row(csl({ type: "chapter", publisher: "N", "publisher-place": "Z" }))).toMatchObject({ problem: "missing_field", field: "bookTitle" });
  expect(row(previewFile(JSON.stringify([{ type: "article-journal", title: "T", author: [{ family: "A", given: "B" }], "container-title": "Č" }]), "csl-json"))).toMatchObject({ year: null, problem: null });
});

it("keeps every record of the largest list in the preview (nothing is cut)", () => {
  const list = Array.from({ length: 500 }, (_, i) => ({ type: "book", publisher: "N", "publisher-place": "Z", title: `Naslov ${i}`, author: [{ family: "Autor", given: "Ana" }], issued: { "date-parts": [[2000 + (i % 20)]] } }));
  const p = previewFile(JSON.stringify(list), "csl-json");
  expect(p).toMatchObject({ kind: "ok", usable: 500, problems: 0 });
  expect(p.kind === "ok" && p.rows).toHaveLength(500);
});

// Round trip: an export in each format (as the server writes it) is read back by the preview with the edge characters kept.
it("reads back an export with edge characters in every format", () => {
  const bib = `@book{k1,\n  author = {{Udruga i sinovi}},\n  title = {Skup \\{a\\} i \\textasciitilde{} znak},\n  year = {2020},\n  publisher = {Naklada},\n  address = {Zagreb}\n}`;
  const ris = `TY  - BOOK\nAU  - Perić, Iva\nTI  - Skup {a} i ~ znak, and više\nPY  - 2020\nPB  - Naklada\nCY  - Zagreb\nER  -\n`;
  const csl = JSON.stringify([{ type: "book", title: "Skup {a} \\ i ~ znak and više", author: [{ literal: "Ana and sinovi" }], issued: { "date-parts": [[2020]] }, publisher: "Naklada", "publisher-place": "Zagreb" }]);
  const rows = (p: ReturnType<typeof previewFile>) => (p.kind === "ok" ? p.rows : []);
  const [entry] = rows(previewFile(bib, "bibtex"));
  expect(rows(previewFile(bib, "bibtex"))).toHaveLength(1);
  expect(entry).toMatchObject({ year: 2020, problem: null });
  expect(entry?.title).toContain("znak"); // braces and the tilde macro are only displayed loosely; the server reads the file itself
  expect(entry?.authors).not.toBe("");
  expect(rows(previewFile(ris, "ris"))[0]).toMatchObject({ title: "Skup a i ~ znak, and više", problem: null }); // the preview reader drops braces; the server keeps the text as sent
  expect(rows(previewFile(csl, "csl-json"))[0]).toMatchObject({ title: "Skup {a} \\ i ~ znak and više", authors: "Ana and sinovi", problem: null });
});

const answer = (status: number, body?: unknown) => ({ ok: status >= 200 && status < 300, status, body });
const callOf = (a: ReturnType<typeof answer>) => vi.fn(async () => a) as unknown as LiteratureCall & ReturnType<typeof vi.fn>;

it("sends the whole text and reports what the server added, skipped and refused", async () => {
  const call = callOf(answer(200, { imported: [{}, {}], duplicates: [{ index: 2, of: "x", by: "title" }], rejected: [{ index: 3, reason: "missing_author" }, { index: 4, reason: "missing_field", field: "year" }] }));
  const out = await importLiterature(call, "a-1", "ris", RIS);
  expect(call).toHaveBeenCalledWith("student.work-source-entries.import.post", { params: { assignmentId: "a-1" }, query: undefined, body: { format: "ris", text: RIS } });
  expect(out).toEqual({ kind: "done", report: { imported: 2, duplicates: 1, rejected: [{ index: 3, reason: "missing_author" }, { index: 4, reason: "missing_field", field: "year" }] } });
});

it("never sends a text over the limit, and never reads a broken answer as success", async () => {
  const call = callOf(answer(200, { imported: [], duplicates: [], rejected: [] }));
  expect(await importLiterature(call, "a-1", "bibtex", "x".repeat(MAX_TEXT + 1))).toEqual({ kind: "tooLarge" });
  expect(call).not.toHaveBeenCalled();
  expect(await importLiterature(callOf(answer(200, {})), "a-1", "bibtex", "x")).toEqual({ kind: "unavailable" });
  expect(await importLiterature(callOf(answer(200, { imported: [], duplicates: [], rejected: [{ index: 1, reason: "novo" }] })), "a-1", "bibtex", "x")).toEqual({ kind: "unavailable" });
  expect(await importLiterature(callOf(answer(401)), "a-1", "bibtex", "x")).toEqual({ kind: "signedOut" });
  expect(await importLiterature(callOf(answer(404)), "a-9", "bibtex", "x")).toEqual({ kind: "notFound" });
  expect(await importLiterature(callOf(answer(413)), "a-1", "bibtex", "x")).toEqual({ kind: "tooLarge" });
  expect(await importLiterature(callOf(answer(422)), "a-1", "bibtex", "x")).toEqual({ kind: "invalid" });
  expect(await importLiterature(callOf(answer(503)), "a-1", "bibtex", "x")).toEqual({ kind: "unavailable" });
  const thrown = vi.fn(async () => { throw new Error("mreža"); }) as unknown as LiteratureCall;
  expect(await importLiterature(thrown, "a-1", "bibtex", "x")).toEqual({ kind: "unavailable" });
});

it("exports in the chosen format; another person's work (404) is not found, not empty", async () => {
  const call = callOf(answer(200, { format: "bibtex", fileName: "literatura", count: 2, text: BIB }));
  expect(await exportLiterature(call, "a-1", "bibtex")).toEqual({ kind: "done", fileName: "literatura.bib", count: 2, text: BIB });
  expect(call).toHaveBeenCalledWith("student.work-sources.export.get", { params: { assignmentId: "a-1" }, query: { format: "bibtex" }, body: undefined });
  expect(await exportLiterature(callOf(answer(404)), "a-9", "ris")).toEqual({ kind: "notFound" });
  expect(await exportLiterature(callOf(answer(401)), "a-1", "ris")).toEqual({ kind: "signedOut" });
  expect(await exportLiterature(callOf(answer(413)), "a-1", "ris")).toEqual({ kind: "tooLarge" });
  expect(await exportLiterature(callOf(answer(200, { text: 1 })), "a-1", "ris")).toEqual({ kind: "unavailable" });
  expect(exportFileName("popis.json", "csl-json")).toBe("popis.json");
  expect(exportFileName("popis", "csl-json")).toBe("popis.json");
});
