// @vitest-environment jsdom
import { expect, it } from "vitest";
import { citationStyleOf } from "../../../editor/citation-styles/catalog";
import { referencesOf } from "./references";

const first = "22222222-2222-4222-8222-000000000001";
const second = "22222222-2222-4222-8222-000000000002";
const grouped = { type: "citation", sourceId: first, locator: "5", locatorKind: "article",
  prefix: "vidi", suffix: "i dalje", suppressAuthor: true,
  also: [{ sourceId: second, locatorKind: "chapter", locator: "3", via: "Ogledni rad" },
    { sourceId: first, locator: "12–14" }] };
const sources = [
  { id: first, type: "book", title: "Ogledna knjiga", authors: [{ kind: "person", family: "Test", given: "Ana" }],
    year: 2020, place: "Zagreb", publisher: "Naklada", doi: "10.1234/ogled" },
  { id: second, type: "web", title: "Ogledna mrežna stranica" },
];
const work = (children: object[]) => ({ schemaVersion: 5, sources,
  nodes: [{ id: "11111111-1111-4111-8111-000000000001", type: "paragraph", children }] });
for (const styleId of ["apa", "ieee"]) {
  const style = citationStyleOf(styleId)!;
  it("keeps all locators in order when " + styleId + " cannot express this source", () => {
    const refs = referencesOf(work([grouped]) as never, { style, footnotes: false });
    expect(refs.basic).toBe(true);
    const line = refs.citations.get(grouped as never)!;
    expect(line).toMatch(/^vidi \[1\] Ogledna knjiga 2020 čl\. 5 i dalje; Ogledni rad, cit\. prema \[2\] .*pogl\. 3; \[1\] Test, Ana .*str\. 12–14$/);
    expect(refs.literature).toHaveLength(2);
    expect(refs.literature[0]).toContain("10.1234/ogled");
    expect(refs.literature[1]).toContain("nepotpun izvor");
  });
  it("keeps a title-only source inside a note and reports a missing reference for " + styleId, () => {
    const note = { type: "footnote", text: "", content: [{ type: "citation", sourceId: second }] };
    const missing = { type: "citation", sourceId: "22222222-2222-4222-8222-000000000003" };
    const refs = referencesOf(work([note, missing]) as never, { style, footnotes: true });
    expect(refs.footnotes).toEqual(["[1] Ogledna mrežna stranica", "(izvor nije u popisu)"]);
    expect(refs.footnoteNumbers.get(missing as never)).toBe(2);
    expect(refs.literature).toHaveLength(1);
  });
}
