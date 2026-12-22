// IDE-LIT-IZVOZ-LOGIKA: BibTeX and RIS export of the work's literature. Invented authors, titles and identifiers only.
import { afterEach, expect, it, vi } from "vitest";

const downloadBlob = vi.hoisted(() => vi.fn());
vi.mock("@/components/editor/EarlierDraft", () => ({ downloadBlob }));

import { bareDoi, citationKeys, downloadLiterature, escapeBibtex, fromSourceRow, literatureFile, toBibtex, toCslJson, toRis, type ExportSource } from "./export-refs";
import { parseCslJson } from "../import/literature-io-model";
import { parseBibtex, parseRis } from "./import-refs";

afterEach(() => downloadBlob.mockReset());

const BOOK: ExportSource = {
  type: "book", year: 2021, title: "Ogledna knjiga o čitanju", place: "Zagreb", publisher: "Ogledna naklada",
  authors: [{ kind: "person", family: "Horvatić", given: "Ana" }, { kind: "person", family: "Đurić", given: "Željko" }],
  isbn: "978-0-00-000000-0",
};
const ARTICLE: ExportSource = {
  type: "article", year: 2020, title: "Članak o šumama i žabama", journal: "Ogledni časopis", volume: "12", issue: "3",
  pages: "45–67", authors: [{ kind: "person", family: "Perić", given: "Iva" }], doi: "https://doi.org/10.0000/izmisljeno.1",
};
const CHAPTER: ExportSource = {
  type: "chapter", year: 2019, title: "Poglavlje o izvorima", bookTitle: "Zbornik oglednih radova", place: "Split",
  publisher: "Ogledni izdavač", pages: "10-20", authors: [{ kind: "person", family: "Kovač", given: "Marko" }],
  editors: [{ kind: "person", family: "Babić", given: "Lana" }],
};
const WEB: ExportSource = {
  type: "web", year: 2022, title: "Ogledna stranica", url: "https://primjer.example/stranica?a=1&b=2", accessed: "2026-12-01",
  authors: [{ kind: "organization", name: "Ogledni zavod za statistiku", acronym: "IZS" }],
};

it("writes each source type as its BibTeX entry, with authors, year, DOI, URL and the type's fields", () => {
  const bib = toBibtex([BOOK, ARTICLE, CHAPTER, WEB]);
  expect(bib).toContain("@book{horvatic2021,\n  author = {Horvatić, Ana and Đurić, Željko},");
  expect(bib).toContain("  publisher = {Ogledna naklada},\n  address = {Zagreb},\n  year = {2021},\n  isbn = {978-0-00-000000-0}\n}");
  expect(bib).toContain("@article{peric2020,");
  expect(bib).toContain("  journal = {Ogledni časopis},\n  volume = {12},\n  number = {3},\n  pages = {45--67},");
  expect(bib).toContain("  doi = {10.0000/izmisljeno.1}");
  expect(bib).toContain("@incollection{kovac2019,");
  expect(bib).toContain("  editor = {Babić, Lana},\n  booktitle = {Zbornik oglednih radova},");
  expect(bib).toContain("  pages = {10--20},");
  expect(bib).toContain("@online{izs2022,\n  author = {{Ogledni zavod za statistiku}},");
  // The URL is kept as written; BibTeX reads it verbatim in the url field.
  expect(bib).toContain("  url = {https://primjer.example/stranica?a=1&b=2},\n  urldate = {2026-12-01}");
});

it("escapes what BibTeX reads as a command and keeps the Croatian letters as UTF-8", () => {
  expect(escapeBibtex("Čćđšž ČĆĐŠŽ")).toBe("Čćđšž ČĆĐŠŽ");
  expect(escapeBibtex("Rast 50% & više_od {svega} #1 $x ~ ^ \\")).toBe(
    "Rast 50\\% \\& više\\_od \\{svega\\} \\#1 \\$x \\textasciitilde{} \\textasciicircum{} \\textbackslash{}",
  );
  expect(escapeBibtex("Naslov\n  u dva\treda")).toBe("Naslov u dva reda");
  const bib = toBibtex([{ ...BOOK, title: "Troškovi & koristi: 100% {ogledno}" }]);
  expect(bib).toContain("title = {Troškovi \\& koristi: 100\\% \\{ogledno\\}}");
  expect(new TextDecoder("utf-8", { fatal: true }).decode(new TextEncoder().encode(bib))).toBe(bib);
});

it("gives every entry its own key, folding the name to ASCII", () => {
  const twin = { ...BOOK, title: "Druga ogledna knjiga" };
  expect(citationKeys([BOOK, twin, { ...BOOK, title: "Treća" }, ARTICLE])).toEqual(["horvatic2021", "horvatic2021b", "horvatic2021c", "peric2020"]);
  expect(citationKeys([{ ...BOOK, authors: [{ kind: "person", family: "Đuričić", given: "" }] }])).toEqual(["djuricic2021"]);
  expect(citationKeys([{ ...BOOK, authors: [] }])).toEqual(["anon2021"]);
  expect(bareDoi("doi: 10.0000/x")).toBe("10.0000/x");
  expect(bareDoi("http://dx.doi.org/10.0000/y")).toBe("10.0000/y");
});

it("BibTeX: what is exported, the import reads back", () => {
  const back = parseBibtex(toBibtex([BOOK, ARTICLE, CHAPTER, WEB]));
  expect(back.map((r) => r.type)).toEqual(["book", "article", "chapter", "web"]);
  expect(back[0]).toMatchObject({ title: BOOK.title, year: 2021, place: "Zagreb", publisher: "Ogledna naklada", authors: BOOK.authors });
  expect(back[1]).toMatchObject({ journal: "Ogledni časopis", volume: "12", issue: "3", pages: "45–67" });
  expect(back[2]).toMatchObject({ bookTitle: "Zbornik oglednih radova", editors: CHAPTER.editors, pages: "10–20" });
  // The import reads an organization of several words as a person (import-refs.ts `person`); the rest comes back.
  expect(back[3]).toMatchObject({ url: WEB.url, year: 2022, title: WEB.title });
});

it("writes each source type as its RIS record, with CRLF line ends and an ER at the end of each", () => {
  const ris = toRis([BOOK, ARTICLE, CHAPTER, WEB]);
  expect(ris.split("\r\n").every((line) => line === "" || /^[A-Z][A-Z0-9]  - /.test(line))).toBe(true);
  expect(ris.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  expect(ris.match(/^TY  - /gm)).toHaveLength(4);
  expect(ris.match(/^ER  - $/gm)).toHaveLength(4);
  expect(ris).toContain("TY  - BOOK\r\nAU  - Horvatić, Ana\r\nAU  - Đurić, Željko\r\nTI  - Ogledna knjiga o čitanju\r\nPY  - 2021\r\nPB  - Ogledna naklada\r\nCY  - Zagreb\r\nSN  - 978-0-00-000000-0\r\nER  - ");
  expect(ris).toContain("TY  - JOUR\r\nAU  - Perić, Iva\r\nTI  - Članak o šumama i žabama\r\nPY  - 2020\r\nJO  - Ogledni časopis\r\nVL  - 12\r\nIS  - 3\r\nSP  - 45\r\nEP  - 67\r\nDO  - 10.0000/izmisljeno.1\r\n");
  expect(ris).toContain("TY  - CHAP\r\nAU  - Kovač, Marko\r\nA2  - Babić, Lana\r\nTI  - Poglavlje o izvorima\r\nPY  - 2019\r\nT2  - Zbornik oglednih radova\r\n");
  expect(ris).toContain("TY  - ELEC\r\nAU  - Ogledni zavod za statistiku\r\n");
  expect(ris).toContain("UR  - https://primjer.example/stranica?a=1&b=2\r\nY2  - 2026-12-01\r\nER  - ");
  expect(toRis([])).toBe("");
});

it("RIS: what is exported, the import reads back", () => {
  const back = parseRis(toRis([BOOK, ARTICLE, CHAPTER, WEB]));
  expect(back.map((r) => r.type)).toEqual(["book", "article", "chapter", "web"]);
  expect(back[0]).toMatchObject({ title: BOOK.title, year: 2021, place: "Zagreb", publisher: "Ogledna naklada", authors: BOOK.authors });
  expect(back[1]).toMatchObject({ journal: "Ogledni časopis", volume: "12", issue: "3", pages: "45–67" });
  expect(back[2]).toMatchObject({ bookTitle: "Zbornik oglednih radova", editors: CHAPTER.editors, pages: "10–20" });
  expect(back[3]).toMatchObject({ url: WEB.url, year: 2022 });
});

it("names the file by its format and hands it to the browser's download; an empty list downloads nothing", () => {
  expect(literatureFile("bibtex", [BOOK])).toMatchObject({ fileName: "literatura.bib", type: "application/x-bibtex;charset=utf-8" });
  expect(literatureFile("ris", [BOOK], "moj-rad")).toMatchObject({ fileName: "moj-rad.ris", type: "application/x-research-info-systems;charset=utf-8" });
  expect(downloadLiterature("ris", [])).toBe(false);
  expect(downloadBlob).not.toHaveBeenCalled();
  expect(downloadLiterature("bibtex", [BOOK, ARTICLE])).toBe(true);
  const [blob, name] = downloadBlob.mock.calls[0]!;
  expect(name).toBe("literatura.bib");
  expect((blob as Blob).type).toBe("application/x-bibtex;charset=utf-8");
  downloadBlob.mockImplementationOnce(() => { throw new Error("blocked"); });
  expect(downloadLiterature("ris", [BOOK])).toBe(false);
});

it("takes the DOI and the ISBN from the server's source row beside its record", () => {
  const { doi: _doi, ...record } = ARTICLE;
  expect(toRis([fromSourceRow({ record, doi: "10.0000/red", isbn: null })])).toContain("DO  - 10.0000/red\r\n");
  expect(fromSourceRow({ record })).toMatchObject({ doi: null, isbn: null });
});

it("writes CSL JSON that the import reads back, organization as author included", () => {
  const items = JSON.parse(toCslJson([BOOK, ARTICLE, CHAPTER, WEB])) as Record<string, unknown>[];
  expect(items.map((i) => i.type)).toEqual(["book", "article-journal", "chapter", "webpage"]);
  expect(items[1]).toMatchObject({ id: "peric2020", "container-title": "Ogledni časopis", page: "45–67", DOI: "10.0000/izmisljeno.1" });
  expect(items[3]).toMatchObject({ author: [{ literal: "Ogledni zavod za statistiku" }], accessed: { "date-parts": [[2026, 12, 1]] } });
  const back = parseCslJson(toCslJson([BOOK, CHAPTER]))!;
  expect(back[0]).toMatchObject({ type: "book", title: BOOK.title, year: 2021, place: "Zagreb", authors: BOOK.authors });
  expect(back[1]).toMatchObject({ type: "chapter", bookTitle: CHAPTER.bookTitle, editors: CHAPTER.editors, pages: "10-20" });
  expect(literatureFile("csl-json", [BOOK]).fileName).toBe("literatura.json");
  expect(toCslJson([])).toBe("[]\n");
});

it("comes back from BibTeX with its special characters, and an organization with its own \"and\" stays one", () => {
  const title = "Skup {A} \\ ~ ^ 50% & _ # $";
  const authors = [{ kind: "organization", name: "Zavod for Testing and Measurement" }];
  const [back] = parseBibtex(toBibtex([{ ...BOOK, title, authors } as ExportSource]));
  expect(back).toMatchObject({ title, authors });
});
