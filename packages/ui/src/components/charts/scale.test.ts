import { describe, expect, it } from "vitest";

import { areaPath, binned, gaugeArc, levelOfShare, linePath, niceMax, summaryOf, ticksOf } from "./scale";

describe("levelOfShare", () => {
  it("puts a share in one of four states at 60, 80 and 92 percent", () => {
    expect([0, 59.9, 60, 79.9, 80, 91.9, 92, 100].map((value) => levelOfShare(value)))
      .toEqual(["ok", "ok", "medium", "medium", "high", "high", "critical", "critical"]);
  });

  it("gives no state when the share is not known", () => {
    expect(levelOfShare(null)).toBeUndefined();
    expect(levelOfShare(undefined)).toBeUndefined();
    expect(levelOfShare(Number.NaN)).toBeUndefined();
    expect(levelOfShare(Number.POSITIVE_INFINITY)).toBeUndefined();
  });
});

describe("summaryOf", () => {
  it("gives min, max, average and the last known value, skipping gaps", () => {
    expect(summaryOf([2, null, 6, 4, null])).toEqual({ min: 2, max: 6, average: 4, last: 4 });
  });
  it("is null when there is no value", () => {
    expect(summaryOf([])).toBeNull();
    expect(summaryOf([null, null])).toBeNull();
  });
});

describe("niceMax and ticksOf", () => {
  it("rounds the top up to 1, 2, 2.5 or 5 times a power of ten", () => {
    expect([0.7, 1.2, 2.3, 4.1, 7, 37, 100].map(niceMax)).toEqual([1, 2, 2.5, 5, 10, 50, 100]);
  });
  it("falls back to 1 for nothing to show", () => {
    expect([0, -3, Number.NaN].map(niceMax)).toEqual([1, 1, 1]);
  });
  it("spaces the ticks evenly with both ends", () => {
    expect(ticksOf(100)).toEqual([0, 25, 50, 75, 100]);
  });
});

describe("binned", () => {
  it("averages consecutive groups and keeps an empty group empty", () => {
    expect(binned([1, 3, null, null, 5, 7], 3)).toEqual([2, null, 6]);
  });
  it("never makes more bars than asked", () => {
    expect(binned(Array.from({ length: 240 }, () => 1), 40)).toHaveLength(40);
    expect(binned([1, 2], 40)).toEqual([1, 2]);
    expect(binned([], 40)).toEqual([]);
  });
});

describe("paths", () => {
  it("breaks the line at a gap instead of joining across it", () => {
    expect(linePath([0, 10, 20, 30], [5, null, 7, 8])).toBe("M0 5M20 7L30 8");
  });
  it("closes one area per unbroken run down to the baseline", () => {
    expect(areaPath([0, 10, 20, 30], [5, 6, null, 8], 40)).toBe("M0 5L10 6L10 40L0 40ZM30 8L30 40L30 40Z");
  });
  it("draws the gauge from the left end and clamps the share", () => {
    expect(gaugeArc(1, 100, 100, 80)).toBe("M20 100A80 80 0 0 1 180 100");
    expect(gaugeArc(0.5, 100, 100, 80)).toBe("M20 100A80 80 0 0 1 100 20");
    expect(gaugeArc(7, 100, 100, 80)).toBe(gaugeArc(1, 100, 100, 80));
  });
});
