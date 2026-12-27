import { describe, expect, it } from "vitest";

import { PAGE_FIT_MAX, PAGE_FIT_MIN, pageFit, SHEET_FIT_MIN, SHEET_TRUE_HEIGHT, SHEET_TRUE_WIDTH } from "./layout-settings";

describe("ED-POB-68: page zoom", () => {
  it("keeps the old fit when nothing is chosen: smaller to fit, never larger", () => {
    expect(pageFit("normal", 1200, 700)).toBe(1);
    expect(pageFit("normal", 652, 700)).toBe(0.82);
  });
  it("draws the page as wide as the stage, larger or smaller, without spilling over", () => {
    expect(pageFit("width", 1200, 700)).toBe(1.51);
    expect(pageFit("width", 1200, 700) * SHEET_TRUE_WIDTH).toBeLessThanOrEqual(1200);
    expect(pageFit("width", 5000, 700)).toBe(PAGE_FIT_MAX);
    expect(pageFit("width", 100, 700)).toBe(SHEET_FIT_MIN);
  });
  it("shows the whole page: the tighter of width and height decides", () => {
    expect(pageFit("page", 844, 720)).toBe(0.64);
    expect(pageFit("page", 844, 720) * SHEET_TRUE_HEIGHT).toBeLessThanOrEqual(720);
    expect(pageFit("page", 500, 2000)).toBe(0.62);
    expect(pageFit("page", 844, 50)).toBe(PAGE_FIT_MIN);
  });
  it("leaves an unmeasured stage at true size", () => {
    expect(pageFit("width", 0, 0)).toBe(1);
    expect(pageFit("page", 800, 0)).toBe(1);
  });
});
