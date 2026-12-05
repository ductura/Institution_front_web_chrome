import { describe, expect, it } from "vitest";

import { widthFromDrag } from "./resize-width";

describe("widthFromDrag (image drag handle)", () => {
  it("turns the pointer move into a percent of the figure", () => {
    expect(widthFromDrag(300, 100, "left", 1000)).toBe(40);
    expect(widthFromDrag(300, -100, "left", 1000)).toBe(20);
  });
  it("moves twice as fast when centred and the other way round when on the right", () => {
    expect(widthFromDrag(300, 50, "center", 1000)).toBe(40);
    expect(widthFromDrag(300, -100, "right", 1000)).toBe(40);
  });
  it("stays between 20 and 100 percent, as Uže and Šire do", () => {
    expect(widthFromDrag(300, -1000, "left", 1000)).toBe(20);
    expect(widthFromDrag(900, 1000, "left", 1000)).toBe(100);
  });
  it("gives the full width when the figure has no width", () => {
    expect(widthFromDrag(300, 10, "left", 0)).toBe(100);
  });
});
