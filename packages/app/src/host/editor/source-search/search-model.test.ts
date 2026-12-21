import { describe, expect, it } from "vitest";

import { pageText, pdfPage, searchSources, type PdfDoc } from "./search-model";

const source = { id: "s1", label: "Izmišljenić (2020)" };
const note = (id: string, quote: string | null, text: string | null = null, page: string | null = "7") =>
  ({ id, quote, note: text, page, source }) as never;
const run = (str: string, x: number, y: number, width = 50) => ({ str, x, y, width, height: 10 });
const doc = (name: string, ...pages: string[]): PdfDoc => ({
  key: name, file: new File([], name), count: pages.length, pages: pages.map((text, i) => pdfPage(i + 1, text)),
});

describe("pageText", () => {
  it("joins a word split at a line end, keeps a word split over two runs and composes accents", () => {
    expect(pageText([run("narod-", 0, 0), run("na vlast", 0, 20)])).toBe("narodna vlast");
    expect(pageText([run("narod", 0, 0), run("na", 50, 0)])).toBe("narodna");
    expect(pageText([run("vlast", 0, 0), run("jac\u030Ca", 60, 0)])).toBe("vlast jača");
  });
});

describe("searchSources", () => {
  const notes = [note("n1", "Đački odbor odlučuje.", "usporediti"), note("n2", null, "nešto drugo")];
  const docs = [doc("a.pdf", "Uvod", "Odbor đaka i odlučivanje")];

  it("finds notes and PDF pages at once, without case or accents, the words in any order", () => {
    const result = searchSources("ODLUC odbor", notes, docs);
    expect(result.total).toBe(2);
    expect(result.hits.map((h) => h.key)).toEqual(["note:s1:n1", "pdf:a.pdf:2"]);
    expect(result.hits[1]!.snippet).toMatchObject({ before: "", match: "Odbor", cutBefore: false });
  });

  it("finds a note by its source, and asks for every word", () => {
    expect(searchSources("izmisljenic", notes, []).total).toBe(2);
    expect(searchSources("odbor nepostojeće", notes, docs).total).toBe(0);
  });

  it("finds nothing for an empty or blank query", () => {
    expect(searchSources("", notes, docs).total).toBe(0);
    expect(searchSources("   ", notes, docs).total).toBe(0);
  });

  it("counts every hit also past the ones shown", () => {
    const result = searchSources("uvod", [], [doc("b.pdf", ...Array.from({ length: 60 }, () => "Uvod"))]);
    expect(result.total).toBe(60);
    expect(result.hits).toHaveLength(50);
  });
});
