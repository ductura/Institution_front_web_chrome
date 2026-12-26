import { expect, it } from "vitest";

import { LITERATURE } from "../../../submitted/engine-sheet";
import { chaptersOf, readerDataOf } from "./data";

const block = (id: string, kind: "heading" | "paragraph", text: string, level = 2) => ({ id, kind, level, runs: [{ text }] }) as never;

it("makes a chapter of every highest heading and of the derived list of literature", () => {
  const blocks = [block("p0", "paragraph", "Prije"), block("h1", "heading", "Uvod"), block("p1", "paragraph", "Tekst"), block("h2", "heading", "Podnaslov", 3)];
  expect(chaptersOf(blocks, ["p0", "h1", "p1", "h2", LITERATURE])).toEqual([
    { title: "", blocks: ["p0"] }, { title: "Uvod", blocks: ["p1", "h2"] }, { title: "Literatura", blocks: [LITERATURE] },
  ]);
  // A work that ends with its own chapter "Literatura" keeps one.
  expect(chaptersOf([block("h1", "heading", "Literatura")], ["h1", LITERATURE])).toEqual([{ title: "Literatura", blocks: [LITERATURE] }]);
});

it("places a comment at every passage the server sends and leaves out one that is no longer there", () => {
  const anchor = (nodeId: string, quote: string) => ({ nodeId, quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length });
  const submitted = { submissionId: "s", documentId: "d", revision: 3, at: "2026-12-11T13:32:00Z" };
  const thread = { id: "t", number: 1, state: "open", anchor: anchor("p1", "Prvi"), revision: 3, also: [anchor("p2", "Drugi"), anchor("p2", "Obrisano")], comments: [] };
  const work = { submitted, versions: [submitted], standing: "waiting", conclusion: null, due: null, threads: [thread], tasks: [], unread: [] } as never;
  const data = readerDataOf(work, new Map([[3, [block("p1", "paragraph", "Prvi"), block("p2", "paragraph", "Drugi")]]]), [], { title: "Rad", byline: {} });
  expect(data.comments[0]!.also).toEqual([{ block: "p2", start: 0, end: 5, quote: "Drugi" }]);
});