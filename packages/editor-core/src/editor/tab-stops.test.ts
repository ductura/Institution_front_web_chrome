import { describe, expect, it } from "vitest";

import { tabWidths } from "./tab-stops";

const segment = (full: number, toDecimal = full) => ({ full, toDecimal });

describe("tabWidths", () => {
  it("puts the decimal comma, the end or the middle of the text on the stop", () => {
    // 3000 twips are 200 px.
    const at = (align: "left" | "center" | "right" | "decimal") =>
      tabWidths([{ position: 3000, align, leader: "dots" }], 50, [segment(60, 40)], 600)[0];
    expect(at("left")).toEqual({ width: 150, leader: "dots" });
    expect(at("center")!.width).toBe(120);
    expect(at("right")!.width).toBe(90);
    expect(at("decimal")!.width).toBe(110);
  });

  it("takes the next stop for the next tab, a default one past the last and never passes the margin", () => {
    const [first, second] = tabWidths([{ position: 1500, align: "left" }], 0, [segment(20), segment(0)], 600);
    expect(first!.width).toBe(100);
    expect(second!.width).toBeCloseTo((3 * 709) / 15 - 120);
    expect(tabWidths([{ position: 20_000, align: "right" }], 0, [segment(100)], 600)[0]!.width).toBe(500);
  });
});
