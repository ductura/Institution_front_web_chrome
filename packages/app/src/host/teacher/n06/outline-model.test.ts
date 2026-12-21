import { describe, expect, it } from "vitest";

import { outlineOf, readerHeadings } from "./outline-model";

const text = (t: string) => ({ type: "text", text: t });

describe("structure of the work (PRIKAZ-RADA-GRAF)", () => {
  it("lists the headings in reading order with their level, nested ones too", () => {
    const doc = {
      nodes: [
        { id: "h1", type: "heading", level: 1, children: [text("Uvod")] },
        { id: "p1", type: "paragraph", children: [text("Kompost u gradu.")] },
        { id: "s", type: "section", children: [{ id: "h2", type: "heading", level: 2, children: [text("Metoda "), text("rada")] }] },
        { id: "h3", type: "heading", level: 3, children: [text("   ")] },
      ],
    };
    expect(outlineOf(doc)).toEqual([{ id: "h1", level: 1, text: "Uvod" }, { id: "h2", level: 2, text: "Metoda rada" }]);
  });

  it("gives nothing for a document it cannot read", () => {
    expect(outlineOf(null)).toEqual([]);
    expect(outlineOf({ nodes: "x" })).toEqual([]);
  });
});

it("numbers the reader's chapters with stable IDs even when two headings have the same title", () => {
  expect(readerHeadings([
    { id: "a", level: 2, text: "Uvod" }, { id: "b", level: 3, text: "Metoda" }, { id: "c", level: 2, text: "Metoda" },
  ]).map(h => [h.id, h.number, h.title])).toEqual([["a", "1", "Uvod"], ["b", "1.1", "Metoda"], ["c", "2", "Metoda"]]);
});
