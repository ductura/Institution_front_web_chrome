// ED-POB-87: which rows and columns move together, where they may land, and in what order they end up.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { linesTogether, movedOrder, openBorders } from "./table-lines";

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
  it("never loses, doubles or splits a line", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 9 }), fc.nat(8), fc.nat(9), fc.nat(8), fc.integer({ min: 1, max: 3 }), fc.boolean(), (count, at, border, start, height, header) => {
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
