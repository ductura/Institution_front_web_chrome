import { describe, expect, it } from "vitest";

import { HANDLES, isNear, plateColumn, plateMenuPlace, plateMoveTarget, plateTop, saysRoom } from "./plate-place";

const stage = { left: 260, top: 120, right: 1080, bottom: 860 };
const table = { left: 380, top: 400, right: 960, bottom: 560 };

describe("where the plate of an object stands", () => {
  it("stands in the left margin, beside the sheet when the margin is narrow, or nowhere there", () => {
    expect(plateColumn(380, 290, stage, 42)).toBe(380 - HANDLES - 42);
    expect(plateColumn(380, 340, stage, 42)).toBe(340 - 6 - 42);
    expect(plateColumn(290, 270, stage, 42)).toBeNull();
  });

  it("is level with the first row, stays in sight along a tall object and leaves with its end", () => {
    expect(plateTop(430, table, 240, stage)).toBe(430);
    expect(plateTop(-500, { ...table, top: -540, bottom: 900 }, 240, stage)).toBe(126);
    expect(plateTop(-500, { ...table, top: -540, bottom: 200 }, 240, stage)).toBe(-40);
    expect(plateTop(800, { ...table, top: 780, bottom: 900 }, 240, stage)).toBe(860 - 240 - 6);
    expect(plateTop(0, { ...table, top: -40, bottom: 100 }, 240, stage)).toBeNull();
    // A window lower than the plate: never over the bar above the stage.
    expect(plateTop(300, { ...table, top: 280, bottom: 320 }, 240, { ...stage, bottom: 330 })).toBe(126);
  });

  it("counts the way from the object to its open plate as near, but not the text around", () => {
    const plate = { left: 316, top: 430, right: 358, bottom: 670 };
    expect(isNear({ x: 330, y: 500 }, table, null)).toBe(false);
    expect(isNear({ x: 366, y: 500 }, table, plate)).toBe(true);
    expect(isNear({ x: 330, y: 660 }, table, plate)).toBe(true);
    expect(isNear({ x: 600, y: 380 }, table, plate)).toBe(false);
  });

  it("keeps the straight way under an object lower than its plate, but not the text beyond it", () => {
    const low = { left: 380, top: 411, right: 961, bottom: 525 }, plate = { left: 317, top: 432, right: 359, bottom: 676 };
    const from = { x: 901, y: 492 }, tool = { x: 338, y: 554 };
    for (let n = 0; n <= 60; n += 1) {
      const at = { x: from.x + (tool.x - from.x) * n / 60, y: from.y + (tool.y - from.y) * n / 60 };
      expect(isNear(at, low, plate), `step ${n}`).toBe(true);
    }
    expect(isNear({ x: 500, y: 560 }, low, null)).toBe(false);
    expect(isNear({ x: 900, y: 560 }, low, plate)).toBe(false);
    expect(isNear({ x: 500, y: 660 }, low, plate)).toBe(false);
  });

  it("opens its menus away from the object, and goes along the tools with the arrows of its direction", () => {
    const plate = { left: 316, top: 430, right: 358, bottom: 670 }, tool = { left: 320, top: 460, right: 354, bottom: 492 };
    const size = { width: 220, height: 160 }, viewport = { width: 1440, height: 900 };
    expect(plateMenuPlace(tool, plate, true, size, viewport)).toEqual({ x: 90, y: 460, scroll: 0 });
    expect(plateMenuPlace(tool, { ...plate, left: 34, right: 76 }, true, size, viewport)).toEqual({ x: 82, y: 460, scroll: 0 });
    expect(plateMenuPlace(tool, plate, false, size, viewport)).toEqual({ x: 320, y: 264, scroll: 0 });
    expect(plateMoveTarget(6, 7, "ArrowDown", true)).toBe(0);
    expect(plateMoveTarget(0, 7, "ArrowRight", true)).toBeNull();
    expect(plateMoveTarget(0, 7, "ArrowLeft", false)).toBe(6);
  });

  describe("a menu too wide for the left side leaves in sight what it acts on", () => {
    const plate = { left: 317, top: 400, right: 359, bottom: 640 }, tool = { left: 320, top: 500, right: 354, bottom: 532 };
    const size = { width: 340, height: 214 }, viewport = { width: 1440, height: 900 };
    const at = (objectTop: number, objectBottom: number, chosenTop: number) => plateMenuPlace(tool, plate, true, size, viewport, {
      object: { left: 381, right: 960, top: objectTop, bottom: objectBottom }, chosen: { left: 381, right: 574, top: chosenTop, bottom: chosenTop + 24 }, ceiling: 126, floor: 857,
    });
    it("under the object, or over it when there is no room under", () => {
      expect(at(400, 560, 450)).toEqual({ x: 365, y: 566, scroll: 0 });
      expect(at(640, 780, 660)).toEqual({ x: 365, y: 420, scroll: 0 });
    });
    it("on a tall object under or over the chosen cells", () => {
      expect(at(130, 880, 300)).toEqual({ x: 365, y: 330, scroll: 0 });
      expect(at(130, 880, 800)).toEqual({ x: 365, y: 580, scroll: 0 });
    });
    it.each([[1300, 1500], [845, 1500], [-400, 1500], [90, 1500]])("brings chosen cells that are out of sight (%i) back into it, and never opens over them or out of the window", (chosenTop, bottom) => {
      const { y, scroll } = at(-600, bottom, chosenTop);
      const now = { top: chosenTop - scroll, bottom: chosenTop + 24 - scroll };
      expect(now.top).toBeGreaterThanOrEqual(126);
      expect(now.bottom).toBeLessThanOrEqual(857);
      expect(now.bottom <= y || now.top >= y + size.height).toBe(true);
      expect(y).toBeGreaterThanOrEqual(6);
      expect(y + size.height).toBeLessThanOrEqual(894);
    });
    it("leaves cells that fill the whole stage where they are", () => {
      expect(plateMenuPlace(tool, plate, true, size, viewport, { object: { left: 381, right: 960, top: 0, bottom: 1500 }, chosen: { left: 381, right: 574, top: 0, bottom: 1500 }, ceiling: 126, floor: 857 }).scroll).toBe(0);
    });
    it("lifts the sheet only when neither has the room", () => {
      const low = { width: 1440, height: 420 };
      const { y, scroll } = plateMenuPlace(tool, plate, true, size, low, { object: { left: 381, right: 960, top: 130, bottom: 410 }, chosen: { left: 381, right: 574, top: 200, bottom: 224 }, ceiling: 126, floor: 380 });
      expect(y).toBe(200);
      expect(200 - scroll).toBeGreaterThanOrEqual(126);
      expect(224 - scroll).toBeLessThanOrEqual(y);
    });
  });

  it("over a lying plate the sheet goes up until the object is above the menu, but no farther than the chosen cells", () => {
    const plate = { left: 26, top: 730, right: 364, bottom: 780 }, tool = { left: 255, top: 733, right: 314, bottom: 777 };
    const place = (bottom: number, chosenTop: number) => plateMenuPlace(tool, plate, false, { width: 340, height: 252 }, { width: 390, height: 844 }, {
      object: { left: 26, right: 348, top: 470, bottom }, chosen: { left: 26, right: 130, top: chosenTop, bottom: chosenTop + 27 }, ceiling: 102, floor: 726,
    });
    expect(place(640, 560)).toEqual({ x: 44, y: 472, scroll: 174 });
    expect(place(460, 420)).toEqual({ x: 44, y: 472, scroll: 0 });
    expect(place(2000, 560).scroll).toBe(452);
  });
});

describe("the room for what the upright plate says", () => {
  it("stands as it is, narrows, or goes after the plate", () => {
    expect(saysRoom(300, 190)).toBeNull();
    expect(saysRoom(160, 190)).toBe(150);
    expect(saysRoom(60, 190)).toBe("after");
    expect(saysRoom(320, 190, 2)).toBe(150);
  });
});
