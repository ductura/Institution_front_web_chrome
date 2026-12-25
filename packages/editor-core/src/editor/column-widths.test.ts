import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { areColumnWidths } from "../document/document/validate-table-v4";
import { equalWidths, fitted, moveEdge, storedWidths, widthsWithColumn, widthsWithoutColumn, withWidth } from "./column-widths";

const ratios = fc.array(fc.integer({ min: 1, max: 5000 }), { minLength: 1, maxLength: 30 });

describe("column widths (ED-POB-65)", () => {
  it("moves one edge, borrows only from the next column and stops at the limit", () => {
    expect(moveEdge([100, 100, 100], 0, 30)).toEqual([130, 70, 100]);
    expect(moveEdge([100, 100, 100], 1, -500, 25)).toEqual([100, 25, 175]);
    expect(moveEdge([100, 100, 100], 1, 500, 25)).toEqual([100, 175, 25]);
    expect(moveEdge([100, 100], 1, 10)).toEqual([100, 100]);
    expect(moveEdge([100, 100], 0, Number.NaN)).toEqual([100, 100]);
  });

  it("does not widen a column that is already under the limit, nor narrow it", () => {
    expect(moveEdge([12, 188], 0, 0, 25)).toEqual([12, 188]);
    expect(moveEdge([12, 188], 0, -5, 25)).toEqual([12, 188]);
  });

  it("jumps to an equal width, and to the middle of the two", () => {
    expect(moveEdge([150, 50, 100], 0, -47, 10, true)).toEqual([100, 100, 100]);
    expect(moveEdge([150, 90, 60], 0, -28, 10, true)).toEqual([120, 120, 60]);
    expect(moveEdge([150, 90, 60], 0, -28, 10)).toEqual([122, 118, 60]);
  });

  it("stores nothing for equal columns", () => {
    expect(storedWidths(equalWidths(4))).toBeNull();
    expect(storedWidths([99, 101])).toEqual([99, 101]);
  });

  it("gives the column the asked width and keeps the ratio of the others", () => {
    expect(withWidth([100, 100, 100], 0, 200)).toEqual([200, 50, 50]);
    expect(withWidth([100, 150, 50], 0, 200)).toEqual([200, 75, 25]);
    expect(withWidth([100, 100, 100], 0, 9999)).toEqual([280, 10, 10]);
    expect(withWidth([100], 0, 50)).toEqual([100]);
  });

  it("always writes widths the document accepts", () => {
    fc.assert(fc.property(ratios, fc.nat(), fc.integer({ min: -9000, max: 9000 }), (ratio, place, by) => {
      const widths = fitted(ratio), columns = widths.length, at = place % columns;
      expect(areColumnWidths(widths, columns)).toBe(true);
      expect(areColumnWidths(moveEdge(widths, at, by), columns)).toBe(true);
      expect(areColumnWidths(moveEdge(widths, at, by, 25, true), columns)).toBe(true);
      expect(areColumnWidths(withWidth(widths, at, by), columns)).toBe(true);
      expect(areColumnWidths(widthsWithColumn(widths, place % (columns + 1)), columns + 1)).toBe(true);
      if (columns > 1) expect(areColumnWidths(widthsWithoutColumn(widths, at), columns - 1)).toBe(true);
    }));
  });
});
