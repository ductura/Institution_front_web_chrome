import { describe, expect, it } from "vitest";

import { chapterTitleOf, chaptersOf, outlineOf } from "./outline-model";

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

  it("numbers the chapters and counts the comments under each heading (NAST-1)", () => {
    const doc = {
      nodes: [
        { id: "p0", type: "paragraph", children: [text("Prije naslova.")] },
        { id: "h1", type: "heading", level: 1, children: [text("Uvod")] },
        { id: "p1", type: "paragraph", children: [text("Tekst.")] },
        { id: "h2", type: "heading", level: 2, children: [text("Cilj")] },
        { id: "p2", type: "paragraph", children: [text("Tekst.")] },
        { id: "h3", type: "heading", level: 1, children: [text("Zaključak")] },
      ],
    };
    const { chapters, unplaced } = chaptersOf(doc, outlineOf(doc), ["p1", "p2", "p2", "p0", "nepoznat"]);
    expect(chapters.map((c) => [c.number, c.count])).toEqual([["1", 1], ["1.1", 2], ["2", null]]);
    expect(unplaced).toBe(2);
  });

  it("counts a comment without an anchor in the unplaced total, under no chapter", () => {
    const doc = { nodes: [{ id: "h1", type: "heading", level: 1, children: [text("Uvod")] }, { id: "p1", type: "paragraph", children: [text("Tekst.")] }] };
    const { chapters, unplaced } = chaptersOf(doc, outlineOf(doc), ["p1", null, null]);
    expect(chapters.map((c) => c.count)).toEqual([1]);
    expect(unplaced).toBe(2);
  });

  it("gives nothing for a document it cannot read", () => {
    expect(outlineOf(null)).toEqual([]);
    expect(outlineOf({ nodes: "x" })).toEqual([]);
  });
});

describe("chapter name for the card header (NAST-1)", () => {
  const doc = {
    nodes: [
      { id: "p0", type: "paragraph", children: [text("Prije naslova.")] },
      { id: "h1", type: "heading", level: 1, children: [text("Uvod")] },
      { id: "p1", type: "paragraph", children: [text("Tekst.")] },
      { id: "h2", type: "heading", level: 1, children: [text("Rasprava")] },
      { id: "p2", type: "paragraph", children: [text("Tekst.")] },
    ],
  };
  it("names the heading a block lies under", () => {
    expect(chapterTitleOf(doc, outlineOf(doc), "p1")).toBe("Uvod");
    expect(chapterTitleOf(doc, outlineOf(doc), "p2")).toBe("Rasprava");
  });
  it("is null before the first heading, for an unknown block and without an anchor", () => {
    expect(chapterTitleOf(doc, outlineOf(doc), "p0")).toBeNull();
    expect(chapterTitleOf(doc, outlineOf(doc), "nepoznat")).toBeNull();
    expect(chapterTitleOf(doc, outlineOf(doc), null)).toBeNull();
  });
});