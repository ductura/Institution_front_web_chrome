import { describe, expect, it } from "vitest";

import { allWorking, countGroups, countParts } from "./summary";

describe("countParts", () => {
  it("every part works: may say all working", () => {
    const c = countParts(["ok", "ok", "ok"]);
    expect(c).toEqual({ working: 3, unchecked: 0, failing: 0, total: 3 });
    expect(allWorking(c)).toBe(true);
  });

  it("any part not checked: never all working", () => {
    const c = countParts(["ok", "ok", "unknown", "unknown"]);
    expect(c).toEqual({ working: 2, unchecked: 2, failing: 0, total: 4 });
    expect(allWorking(c)).toBe(false);
  });

  it("a failing part is counted apart from the unchecked ones", () => {
    const c = countParts(["ok", "down", "unknown", "ok", "down"]);
    expect(c).toEqual({ working: 2, unchecked: 1, failing: 2, total: 5 });
    expect(allWorking(c)).toBe(false);
  });

  it("no parts at all is not 'all working'", () => {
    expect(allWorking(countParts([]))).toBe(false);
  });
});

describe("countGroups", () => {
  it("skips empty groups and keeps the order working, unchecked, failing", () => {
    expect(countGroups(countParts(["down", "ok", "unknown", "ok"]))).toEqual([
      { key: "working", count: 2 },
      { key: "unchecked", count: 1 },
      { key: "failing", count: 1 },
    ]);
    expect(countGroups(countParts(["ok", "ok"]))).toEqual([{ key: "working", count: 2 }]);
  });
});
