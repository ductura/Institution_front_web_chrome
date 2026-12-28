// ED-POB-87: which rows and columns move together, where they may land, and in what order they end up.
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { areColumnWidths } from "../document/document/validate-table-v4";
import { columnShares, linesTogether, moveColumnBorder, movedOrder, openBorders } from "./table-lines";

const box = (row: number, column: number, rowSpan: number, columnSpan: number) => ({ row, column, rowSpan, columnSpan });

describe("lines of a table that change place", () => {
  it("moves one line before or after another", () => {
    expect(movedOrder([], "row", 4, false, 0, 3)).toEqual([1, 2, 0, 3]);
    expect(movedOrder([], "column", 4, false, 3, 0)).toEqual([3, 0, 1, 2]);
  });
  it("is nothing where the line already stands", () => {
    expect(movedOrder([], "row", 3, false, 1, 1)).toBeNull();
    expect(movedOrder([], "row", 3, false, 1, 2)).toBeNull();
  });
  it("keeps the header the first row, but not the first column", () => {
    expect(openBorders([], "row", 3, true)).toEqual([1, 2, 3]);
    expect(movedOrder([], "row", 3, true, 0, 2)).toBeNull();
    expect(movedOrder([], "row", 3, true, 2, 0)).toBeNull();
    expect(movedOrder([], "row", 3, true, 2, 1)).toEqual([0, 2, 1]);
    expect(movedOrder([], "column", 3, true, 2, 0)).toEqual([2, 0, 1]);
  });
  it("takes all lines of merged cells that touch, and lands in none", () => {
    const boxes = [box(1, 0, 2, 1), box(2, 1, 2, 1)];
    expect(linesTogether(boxes, "row", 1)).toEqual([1, 4]);
    expect(openBorders(boxes, "row", 6, false)).toEqual([0, 1, 4, 5, 6]);
    expect(movedOrder(boxes, "row", 6, false, 5, 2)).toBeNull();
    expect(movedOrder(boxes, "row", 6, false, 2, 6)).toEqual([0, 4, 5, 1, 2, 3]);
  });
  it("never loses, doubles or splits a line", async () => {
    await fc.assert(fc.property(fc.integer({ min: 1, max: 9 }), fc.nat(8), fc.nat(9), fc.nat(8), fc.integer({ min: 1, max: 3 }), fc.boolean(), (count, at, border, start, height, header) => {
      const merged = start + height <= count ? [box(start, 0, height, 1)] : [];
      const order = movedOrder(merged, "row", count, header, at % count, border);
      if (!order) return;
      expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, n) => n));
      for (const { row, rowSpan } of merged) {
        const first = order.indexOf(row);
        expect(order.slice(first, first + rowSpan)).toEqual(Array.from({ length: rowSpan }, (_, n) => row + n));
      }
      if (header) expect(order[0]).toBe(0);
    }));
  });
});

describe("the widths of the columns", () => {
  const widths = fc.array(fc.double({ min: 0, max: 5000, noNaN: true }), { minLength: 1, maxLength: 40 });
  it("any widths become shares the document takes", async () => {
    await fc.assert(fc.property(widths, (all) => areColumnWidths(columnShares(all), all.length)));
    expect(columnShares([200, 100, 100])).toEqual([150, 75, 75]);
    expect(columnShares([0, 0])).toEqual([100, 100]);
    expect(columnShares([1000, 1])).toEqual([190, 10]);
  });
  it("a border takes from one side what the other gets, and stops at the narrowest column", async () => {
    await fc.assert(fc.property(widths, fc.nat(), fc.integer({ min: -9000, max: 9000 }), (all, at, by) => {
      const shares = columnShares(all);
      const next = moveColumnBorder(shares, at % (all.length + 1), by);
      return areColumnWidths(next, all.length) && next.every((one, n) => one === shares[n] || n === (at % (all.length + 1)) - 1 || n === at % (all.length + 1));
    }));
    expect(moveColumnBorder([100, 100, 100], 1, 30)).toEqual([130, 70, 100]);
    expect(moveColumnBorder([100, 100, 100], 1, 500)).toEqual([190, 10, 100]);
    expect(moveColumnBorder([100, 100], 0, 30)).toEqual([100, 100]);
    expect(moveColumnBorder([100, 100], 2, 30)).toEqual([100, 100]);
  });
});
