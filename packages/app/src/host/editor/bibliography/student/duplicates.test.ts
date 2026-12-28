import { expect, it } from "vitest";
import { compareSources, doiOf, findTwin, known, titleKey } from "./duplicates";
import { planImport } from "./import-refs";
import { addHeld, readHeld, writeHeld, type HeldRecord } from "./source-held";

const article = (extra: object = {}) => ({
  id: "a", type: "article", authors: [{ kind: "person", family: "Primjer", given: "Ana" }], year: 2020,
  title: "Ogledni članak: uvod", journal: "Ogledni časopis", ...extra,
});
let n = 0;
const plan = (text: string, existing: Record<string, unknown>[] = []) =>
  planImport(text, existing, () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, "2026-12-26");
const bib = (fields: string) => `@article{x, author={Primjer, Ana}, journal={Ogledni časopis}, year={2020}, ${fields}}`;

it("reads a DOI in every usual form and nothing else", () => {
  for (const v of ["10.5555/AbC", "doi:10.5555/abc", "https://doi.org/10.5555/abc", "http://dx.doi.org/10.5555/ABC"]) expect(doiOf(v)).toBe("10.5555/abc");
  for (const v of [undefined, "", "abc", "https://primjer.example/10.5555/abc"]) expect(doiOf(v)).toBeNull();
  expect(titleKey("  Đački ČLANAK – uvod!")).toBe("dacki clanak uvod");
});

it("lets two known DOIs decide alone and otherwise compares the year and the normalised title", () => {
  const pool = [known(article(), { doi: "10.5555/a" })];
  expect(findTwin({ title: "Nešto drugo", year: 1999, doi: "10.5555/A" }, pool)).toBe(pool[0]!.raw);
  expect(findTwin({ title: "Ogledni članak: uvod", year: 2020, doi: "10.5555/b" }, pool)).toBeNull();
  expect(findTwin({ title: "OGLEDNI CLANAK, uvod", year: 2020 }, pool)).toBe(pool[0]!.raw);
  expect(findTwin({ title: "OGLEDNI CLANAK, uvod" }, pool)).toBe(pool[0]!.raw);
  expect(findTwin({ title: "OGLEDNI CLANAK, uvod", year: 2021 }, pool)).toBeNull();
  expect(findTwin({ title: "" }, [known({ title: "" })])).toBeNull();
});

it("prefers an exact DOI over a possible title match in either order", () => {
  const title = known(article());
  const exact = known(article({ id: "b", title: "Drugi naslov" }), { doi: "10.5555/a" });
  const different = known(article({ id: "c" }), { doi: "10.5555/b" });
  const incoming = article({ url: "https://doi.org/10.5555/A" });
  expect(findTwin(incoming, [title, exact])).toBe(exact.raw);
  expect(findTwin(incoming, [exact, title])).toBe(exact.raw);
  expect(findTwin(incoming, [different, title])).toBe(title.raw);
  expect(findTwin(incoming, [different])).toBeNull();
  expect(findTwin(article(), [different, title])).toBe(different.raw);
});

it("fills only empty fields and names the ones that differ", () => {
  expect(compareSources(article({ volume: "4" }), article({ volume: "5", pages: "1–9", journal: "ogledni  ČASOPIS" })))
    .toEqual({ gains: { pages: "1–9" }, gained: ["stranice"], differs: ["svezak"] });
  expect(compareSources(article(), { ...article(), type: "book", publisher: "N" })).toMatchObject({ gains: {}, differs: ["vrsta izvora"] });
});

it("holds what it does not import instead of dropping it, except an exact double", () => {
  const first = plan(bib("title={Ogledni članak: uvod}"));
  expect(first).toMatchObject({ held: [], skippedDuplicates: 0 });
  expect(plan(bib("title={Ogledni članak: uvod}"), first.added)).toMatchObject({ held: [], skippedDuplicates: 1 });
  const more = plan(`${bib("title={Ogledni članak: uvod}, volume={4}")}\n@book{b, title={Bez autora}, year={2001}}\n@book{c, title={Prekinut`, first.added);
  expect(more).toMatchObject({ added: [], skippedDuplicates: 1, incomplete: 2 });
  expect(more.held.map((h) => [h.n, h.record.title, h.of])).toEqual([[1, "Ogledni članak: uvod", first.added[0]!.id], [2, "Bez autora", undefined], [3, undefined, undefined]]);
  // Two works with one title and two DOIs are two sources.
  expect(plan(`${bib("title={Uvodnik}, doi={10.5555/a}")}\n${bib("title={Uvodnik}, doi={10.5555/b}")}`).added).toHaveLength(2);
  // A title that starts the same is only a question.
  const long = "Ogledni članak o vrlo dugom naslovu, ";
  expect(plan(`${bib(`title={${long}prvi dio}`)}\n${bib(`title={${long}drugi dio}`)}`).held).toHaveLength(1);
});

it("keeps held records on the device, takes nothing twice and says when it could not store them", () => {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  const held: HeldRecord[] = [{ n: 2, record: { type: "book", title: "Bez autora", authors: [] } }, { n: 3, record: { type: "book", authors: [] } }];
  expect(addHeld(held, [{ ...held[0]!, n: 9 }, { n: 4, record: { type: "book", authors: [] } }])).toHaveLength(3);
  expect(writeHeld("d", held, store)).toBe(true);
  expect(readHeld("d", store)).toEqual(held);
  expect(readHeld("other", store)).toEqual([]);
  data.set("ductura.editor.source-held:d", '[1, null, {"n":1}, {"n":1,"record":{"type":"book","authors":[null]}}]');
  expect(readHeld("d", store)).toEqual([]);
  expect(writeHeld("d", held, { ...store, setItem: () => { throw new Error("full"); } })).toBe(false);
});
