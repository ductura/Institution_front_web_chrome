// @vitest-environment jsdom
import { expect, it } from "vitest";
import { localReferences, planImport, toDocumentSource } from "./import-refs";

const id = "00000000-0000-4000-8000-000000000001";
const plan = (text: string, existing: Record<string, unknown>[] = []) => planImport(text, existing, () => id, "2026-01-03");
const book = { type: "book", title: "Čitanje", author: [{ family: "Horvat", given: "Ana" }],
  issued: { "date-parts": [[2023]] }, publisher: "Naklada", "publisher-place": "Zagreb" };
const xml = (kind: string) => `<xml><records><record><ref-type name="${kind}"/>
  <titles><title>Čitanje</title></titles><dates><year>2023</year></dates>
  <contributors><authors><author>Horvat, Ana</author></authors></contributors>
  <publisher>Naklada</publisher><pub-location>Zagreb</pub-location>
  <notes>private</notes><urls><pdf-urls><url>internal-pdf://private</url></pdf-urls></urls>
</record></records></xml>`;

it("plans the same validated document source from a CSL object and an EndNote book, without private fields", () => {
  const fromXml = plan(xml("Book"));
  expect(fromXml).toEqual({ kind: "done", skippedDuplicates: 0, held: [], incomplete: 0, added: [{
    id, type: "book", title: "Čitanje", authors: [{ kind: "person", family: "Horvat", given: "Ana" }],
    year: 2023, publisher: "Naklada", place: "Zagreb",
  }] });
  expect(plan(" \uFEFF" + JSON.stringify(book))).toEqual(fromXml);
  expect(plan(JSON.stringify([book]), fromXml.added)).toMatchObject({ added: [], skippedDuplicates: 1 });
});

it("keeps the good item and counts incomplete and unsupported CSL records without substituting books", () => {
  expect(plan(JSON.stringify([book, { ...book, type: "report", title: "Izvještaj" },
    { ...book, title: "Bez autora", author: [] }, book]))).toMatchObject({
    added: [{ type: "book", title: "Čitanje" }], incomplete: 2, skippedDuplicates: 1,
  });
  const unsupported = localReferences(xml("Thesis"))[0]!;
  expect(unsupported.type).toBe("unsupported");
  expect(toDocumentSource(unsupported, id, "2026-01-03")).toBeNull();
  expect(plan(xml("Thesis"))).toMatchObject({ added: [], incomplete: 1 });
});

it("rejects malformed or oversized structured lists without falling back to BibTeX", () => {
  const bib = "@book{x,author={Horvat, Ana},title={Rad},year={2021},publisher={Naklada},address={Zagreb}}";
  for (const text of [`[${bib}`, `<xml>${bib}</xml>`, xml("Unknown"), JSON.stringify(Array(501).fill(book)),
    `<records>${"<record/>".repeat(501)}</records>`]) {
    expect(plan(text)).toMatchObject({ kind: "none", added: [] });
  }
});

it("respects the document limit after counting the existing sources", () => {
  const full = Array.from({ length: 500 }, (_, i) => ({ title: String(i), year: 2000 }));
  expect(plan(xml("Book"), full)).toMatchObject({ added: [], incomplete: 1 });
});
