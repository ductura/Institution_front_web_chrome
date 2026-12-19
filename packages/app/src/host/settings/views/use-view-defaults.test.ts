import { describe, expect, it } from "vitest";

import { effectivePageSize } from "./use-view-defaults";

describe("rows per list", () => {
  it("keeps a whole number inside the range", () => {
    expect(effectivePageSize(50)).toBe(50);
    expect(effectivePageSize(10)).toBe(10);
    expect(effectivePageSize(100)).toBe(100);
  });
  it("gives the default for a value outside the range or of another kind", () => {
    for (const bad of [9, 101, 0, -5, 25.5, "25", null, undefined, NaN]) expect(effectivePageSize(bad)).toBe(25);
  });
  it("respects the institution's bound", () => {
    expect(effectivePageSize(60, { max: 50 })).toBe(25);
    expect(effectivePageSize(15, { min: 20 })).toBe(25);
    expect(effectivePageSize(null, { max: 20 })).toBe(20);
    expect(effectivePageSize(30, { min: 20, max: 50 })).toBe(30);
  });
});
