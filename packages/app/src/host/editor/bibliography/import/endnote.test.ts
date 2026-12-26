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
