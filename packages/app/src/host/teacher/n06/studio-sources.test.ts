import { expect, it } from "vitest";
import { studioSources } from "./studio-sources";

const record = { id: "s1", title: "Probni rad", authors: [{ kind: "person", family: "Ogledna" }],
  year: 2026, url: "https://example.test", note: "Privatno" };
const citation = { type: "citation", sourceId: "s1", locator: "2", rq: "Provjeri navod." };
const doc = { sources: [record, record, null], nodes: [
  { id: "p1", children: [citation, citation] },
  { type: "box", children: [{ id: "p2", children: [citation] }] },
] };
const expected = { id: "s1", name: record.title, who: "Ogledna", year: "2026", blocks: ["p1", "p2"] };
it("passes each cited passage once and omits notes, web links, proof questions and the document", () => {
  expect(studioSources(doc)).toEqual([expected]);
  expect(studioSources({ nodes: [] })).toEqual([]);
});

it("does not reuse bibliography from a different snapshot", () => {
  expect(studioSources(doc)).toEqual([expected]);
  expect(studioSources({ ...doc, sources: [] })).toEqual([]);
  expect(studioSources({ ...doc, nodes: [] })).toEqual([{ ...expected, blocks: [] }]);
  expect(studioSources(null)).toEqual([]);
});

it("links a passage whose source is cited only inside a formatted footnote (ED-POB-38)", () => {
  const note = { type: "footnote", text: "Vidi", content: [{ type: "text", text: "Vidi ", marks: [] }, citation] };
  expect(studioSources({ ...doc, nodes: [{ id: "p1", children: [null, note] }] })).toEqual([{ ...expected, blocks: ["p1"] }]);
});
