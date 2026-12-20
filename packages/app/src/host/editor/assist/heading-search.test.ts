import { describe, expect, it } from "vitest";

import { menuFocusTarget } from "../left/chapter-menu-keys";
import { filterHeadings, type HeadingLike } from "./jump";

const headings = [
  { id: "a", number: "1", title: "Uvod", parentId: null },
  { id: "b", number: "2", title: "Metode", parentId: null },
  { id: "c", number: "2.1", title: "Mjerenje čestica", parentId: "b" },
  { id: "d", number: "2.10", title: "Mjerenje  gustoće", parentId: "b" },
  { id: "e", number: "3.", title: "Zaključak", parentId: null },
] satisfies HeadingLike[];

describe("outline search", () => {
  it("preserves context without selecting the context row when jumping to a match", () => {
    expect(filterHeadings(headings, "cestica").map((h) => h.id)).toEqual(["b", "c"]);
    expect(filterHeadings(headings, "cestica", "matches").map((h) => h.id)).toEqual(["c"]);
    expect(filterHeadings(headings, "mjerenje gustoce", "matches")).toEqual([headings[3]]);
  });

  it("matches complete printed numbers and an optional title fragment", () => {
    expect(filterHeadings(headings, "2.1", "matches")).toEqual([headings[2]]);
    expect(filterHeadings(headings, " 2.10.   GUSTOCE ", "matches")).toEqual([headings[3]]);
    expect(filterHeadings(headings, "3", "matches")).toEqual([headings[4]]);
    expect(filterHeadings(headings, "2.1 gustoce")).toEqual([]);
  });

  it("prefers an exact chapter number to digits in a title but still finds a year", () => {
    const year = { id: "y", number: "4", title: "Uzorkovanje 2021.", parentId: null };
    const chapters = [year, ...headings];
    expect(filterHeadings(chapters, "2", "matches")).toEqual([headings[1]]);
    expect(filterHeadings(chapters, "2021", "matches")).toEqual([year]);
  });

  it("wraps keyboard choices only through direct hits", () => {
    const hits = filterHeadings(headings, "mjerenje", "matches");
    expect(hits[menuFocusTarget("ArrowUp", 0, hits.length)!]?.id).toBe("d");
    expect(hits[menuFocusTarget("ArrowDown", 1, hits.length)!]?.id).toBe("c");
    expect(menuFocusTarget("ArrowDown", 0, 0)).toBeNull();
    expect(filterHeadings(headings, "  ")).toEqual(headings);
  });

  it("keeps duplicate titles distinct in a long outline", () => {
    const rows = Array.from({ length: 1_000 }, (_, i) => ({
      id: String(i), number: String(i + 1), title: i % 2 ? "Prilozi" : "Nalazi", parentId: null,
    }));
    expect(filterHeadings(rows, "prilozi", "matches")).toHaveLength(500);
    expect(filterHeadings(rows, "1000 prilozi")).toEqual([rows[999]]);
  });
});
