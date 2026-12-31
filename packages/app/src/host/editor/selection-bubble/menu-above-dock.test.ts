// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { menuAboveDock, placeAboveDock } from "./menu-above-dock";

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

describe("the right-click menu over the sheet", () => {
  it("stays inside the sheet's scrolling area, under the toolbar and above the status bar", () => {
    const stage = document.body.appendChild(document.createElement("div"));
    stage.style.overflowY = "auto";
    stage.getBoundingClientRect = () => ({ top: 126, bottom: 857, height: 731 }) as DOMRect;
    const sheet = stage.appendChild(document.createElement("div"));

    const point = placeAboveDock(sheet, { x: 300, y: 500 })({ width: 220, height: 540 }, { width: 1440, height: 900 });

    expect(point.y).toBeGreaterThanOrEqual(126);
    expect(point.y + 540).toBeLessThanOrEqual(857);
    stage.remove();
  });
});
