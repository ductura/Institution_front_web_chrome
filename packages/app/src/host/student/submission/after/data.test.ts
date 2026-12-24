import { expect, it } from "vitest";

import { LITERATURE } from "../../../submitted/engine-sheet";
import { chaptersOf } from "./data";

const block = (id: string, kind: "heading" | "paragraph", text: string, level = 2) => ({ id, kind, level, runs: [{ text }] }) as never;

it("makes a chapter of every highest heading and of the derived list of literature", () => {
  const blocks = [block("p0", "paragraph", "Prije"), block("h1", "heading", "Uvod"), block("p1", "paragraph", "Tekst"), block("h2", "heading", "Podnaslov", 3)];
  expect(chaptersOf(blocks, ["p0", "h1", "p1", "h2", LITERATURE])).toEqual([
    { title: "", blocks: ["p0"] }, { title: "Uvod", blocks: ["p1", "h2"] }, { title: "Literatura", blocks: [LITERATURE] },
  ]);
  // A work that ends with its own chapter "Literatura" keeps one.
  expect(chaptersOf([block("h1", "heading", "Literatura")], ["h1", LITERATURE])).toEqual([{ title: "Literatura", blocks: [LITERATURE] }]);
});
