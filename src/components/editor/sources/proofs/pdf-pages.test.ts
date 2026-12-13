import { describe, expect, it } from "vitest";
import { runsOf } from "./pdf-pages";

// pdf.js 6 viewports only offer convertToViewportPoint (the rectangle helper was removed).
const flipY = { convertToViewportPoint: (x: number, y: number) => [x * 2, 100 - y * 2] };

describe("runsOf", () => {
  it("builds the pixel box of a text run from two viewport points", () => {
    const runs = runsOf([{ str: "abc", transform: [1, 0, 0, 1, 10, 20], width: 5, height: 4 }], flipY);
    expect(runs).toEqual([{ str: "abc", x: 20, y: 52, width: 10, height: 8 }]);
  });

  it("skips blank runs and runs without a transform", () => {
    expect(runsOf([{ str: "  ", transform: [1, 0, 0, 1, 0, 0] }, { str: "x" }], flipY)).toEqual([]);
  });

  it("falls back to a height of 10 when the run reports none", () => {
    const [run] = runsOf([{ str: "a", transform: [1, 0, 0, 1, 0, 0], width: 1 }], flipY);
    expect(run?.height).toBe(20);
  });
});
