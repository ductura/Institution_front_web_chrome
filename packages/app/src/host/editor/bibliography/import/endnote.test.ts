// @vitest-environment jsdom
import { expect, it } from "vitest";
import { endNoteToCsl } from "./endnote";
import { MAX_SOURCES, previewFile } from "./literature-io-model";

it("keeps article details, editors and the order of mixed EndNote records through preview", () => {
  const convert = (kind: string, extra: string) => `<record><ref-type name="${kind}"/>
    <contributors><authors><author>Ana Čović</author></authors>
    <secondary-authors><author>Horvat, Ivan</author></secondary-authors></contributors>
    <titles><title>${kind}</title></titles>${extra}</record>`;
  const result = endNoteToCsl(`<?xml version="1.0"?><xml><records>
    ${convert("Magazine Article", "<periodical><full-title>List</full-title></periodical><volume>4</volume><number>2</number><pages>5-7</pages>")}
    ${convert("Web Page", "<urls><related-urls><url>https://example.org/</url></related-urls></urls><access-date>2025-01-03</access-date>")}
    ${convert("Book Section", "")}
  </records></xml>`, MAX_SOURCES);
  if (result.text === undefined) throw new Error(result.error);
  const [article, web] = JSON.parse(result.text);
  expect(article).toMatchObject({ type: "article-magazine", "container-title": "List", volume: "4", issue: "2", page: "5-7",
    author: [{ family: "Čović", given: "Ana" }], editor: [{ family: "Horvat", given: "Ivan" }] });
  expect(web).toMatchObject({ URL: "https://example.org/", accessed: { "date-parts": [[2025, 1, 3]] } });
  expect(previewFile(result.text, "csl-json")).toMatchObject({ kind: "ok", usable: 2, problems: 1,
    rows: [{ title: "Magazine Article" }, { title: "Web Page" }, { title: "Book Section", field: "bookTitle" }] });
});

function convertRecord(fields: string) {
  const result = endNoteToCsl(`<records><record>${fields}</record></records>`, MAX_SOURCES);
  if (result.text === undefined) throw new Error(result.error);
  return JSON.parse(result.text)[0];
}

it.each([
  [19, "article-magazine"], [23, "article-newspaper"], [27, "report"], [32, "thesis"],
  [43, "article-journal"], [44, "book"], [47, "paper-conference"], [60, "chapter"],
])("recognizes EndNote XML number %i without a label", (id, type) => {
  expect(convertRecord(`<ref-type>${id}</ref-type>`).type).toBe(type);
});

it("preserves corporate commas, suffixes and the electronic chapter's book title", () => {
  const row = convertRecord(`<ref-type name="Electronic Book Section">60</ref-type>
    <contributors><authors><author>University,, School of Medicine</author><author>King, Martin Luther, Jr.</author></authors></contributors>
    <titles><secondary-title>Medicina</secondary-title></titles>
    <dates><pub-dates><date>2024-06-11</date></pub-dates></dates><isbn>9780000000002</isbn>`);
  expect(row).toMatchObject({ type: "chapter", "container-title": "Medicina", ISBN: "9780000000002",
    issued: { "date-parts": [[2024]] }, author: [{ literal: "University, School of Medicine" },
      { family: "King", given: "Martin Luther", suffix: "Jr." }] });
});

it("chooses a usable related URL without sending paths or embedded credentials", () => {
  const row = convertRecord(`<ref-type>12</ref-type>
    <urls><related-urls><url>file:///local</url><url>https://user:pass@example.org/</url>
    <url>https://[bad</url><url>https://example.org/ref</url></related-urls></urls>
    <electronic-resource-num>file:///secret</electronic-resource-num><access-date>2024/2/29</access-date>`);
  expect(row).toEqual({ type: "webpage", author: [], editor: [], URL: "https://example.org/ref",
    accessed: { "date-parts": [[2024, 2, 29]] } });
  expect(convertRecord("<ref-type>12</ref-type><access-date>2023-02-29</access-date>")).not.toHaveProperty("accessed");
});

it("does not silently omit a misplaced record or turn a patent into a book", () => {
  const records = "<records><record><ref-type>6</ref-type></record></records>";
  expect(endNoteToCsl(`<xml>${records}<record/></xml>`, MAX_SOURCES)).toEqual({ error: "invalid" });
  expect(endNoteToCsl('<records><record><ref-type name="Patent">6</ref-type></record></records>', MAX_SOURCES))
    .toEqual({ error: "unsupported", index: 1 });
});

it("uses the book's editor without attributing the book to its series editor", () => {
  const row = convertRecord(`<ref-type name="Electronic Book"/><contributors>
    <secondary-authors><author>Series, Ivan</author></secondary-authors>
    <tertiary-authors><author>Book, Ana</author></tertiary-authors></contributors>`);
  expect(row.editor).toEqual([{ family: "Book", given: "Ana" }]);
});
