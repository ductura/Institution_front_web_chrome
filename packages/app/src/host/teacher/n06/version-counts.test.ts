import { describe, expect, it } from "vitest";
import { nextCountPair, versionCounts } from "./version-counts";

describe("submission picker word totals", () => {
  it("counts body blocks on their own side of an edit, without headings", () => {
    expect(versionCounts([
      { kind: "heading", change: "unchanged", text: "Naslov rada" },
      { kind: "paragraph", change: "unchanged", text: "Prvi odlomak." },
      { kind: "quote", change: "removed", text: "Stari navod." },
      { kind: "quote", change: "added", text: "Novi, dopunjeni navod." },
      { kind: "heading", change: "added", text: "Zaključak" },
      { kind: "bulletItem", change: "added", text: "Četiri" },
    ])).toEqual({ before: 4, after: 6 });
    expect(versionCounts([])).toEqual({ before: 0, after: 0 });
  });

  it("pairs visible older submissions and stops on known or unavailable totals", () => {
    expect(nextCountPair([7, 4, 1], 7, new Map(), true)).toEqual({ from: 1, to: 4 });
    expect(nextCountPair([7, 4, 1], 7, new Map(), false)).toEqual({ from: 4, to: 7 });
    expect(nextCountPair([7, 4, 1], 7, new Map([[4, 12]]), true)).toEqual({ from: 1, to: 7 });
    expect(nextCountPair([7, 4, 1], 7, new Map([[4, 0], [1, null]]), true)).toBeNull();
    expect(nextCountPair([7], 7, new Map(), false)).toBeNull();
  });
});
