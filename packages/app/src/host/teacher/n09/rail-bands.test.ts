import { describe, expect, it } from "vitest";

import { railBands } from "./rail-bands";

const span = (number: number, first: number, last: number) => ({ number, first, last, startedAt: "", endedAt: "" });

describe("replay rail bands", () => {
  it("draws an unlabelled track when there are steps but no sessions", () => {
    expect(railBands([], [])).toEqual([]);
    expect(railBands([3], [])).toEqual([{ from: 0, left: 0, right: 1, span: null }]);
    expect(railBands([1, 2, 3], [])).toEqual([{ from: 0, left: 0, right: 1, span: null }]);
  });

  it("keeps a final single-step session visible and selectable", () => {
    const spans = [span(1, 1, 2), span(2, 3, 3)];
    expect(railBands([1, 2, 3], spans)).toEqual([
      { span: spans[0], from: 0, left: 0, right: 0.75 },
      { span: spans[1], from: 2, left: 0.75, right: 1 },
    ]);
  });

  it("uses positions in the chosen paragraph and preserves gaps in session data", () => {
    const spans = [span(1, 1, 2), span(4, 17, 22), span(5, 23, 24)];
    expect(railBands([2, 10, 23], spans).map((b) => [b.span?.number, b.from])).toEqual([[1, 0], [undefined, 1], [5, 2]]);
  });
});
