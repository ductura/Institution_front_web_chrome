import { describe, expect, it } from "vitest";

import { menuAboveDock } from "./menu-above-dock";

const viewport = { width: 390, height: 844 };

describe("the right-click menu on a phone", () => {
  it("ends above the bottom dock", () => {
    const point = menuAboveDock({ x: 100, y: 700 }, { width: 220, height: 390 }, viewport, 785, 100);
    expect(point.y + 390).toBeLessThanOrEqual(785 - 8);
    expect(point.maxHeight).toBeUndefined();
  });

  it("starts under the header and scrolls when the room is short", () => {
    expect(menuAboveDock({ x: 300, y: 400 }, { width: 220, height: 500 }, viewport, 500, 100))
      .toEqual({ x: 80, y: 100, maxHeight: 392 });
  });
});
