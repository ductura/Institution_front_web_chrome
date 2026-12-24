import { describe, expect, it } from "vitest";

import { HANDLES, isNear, plateColumn, plateMenuPlace, plateMoveTarget, plateTop } from "./plate-place";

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

  it("opens its menus away from the object, and goes along the tools with the arrows of its direction", () => {
    const plate = { left: 316, top: 430, right: 358, bottom: 670 }, tool = { left: 320, top: 460, right: 354, bottom: 492 };
    const size = { width: 220, height: 160 }, viewport = { width: 1440, height: 900 };
    expect(plateMenuPlace(tool, plate, true, size, viewport)).toEqual({ x: 90, y: 460 });
    expect(plateMenuPlace(tool, { ...plate, left: 34, right: 76 }, true, size, viewport)).toEqual({ x: 82, y: 460 });
    expect(plateMenuPlace(tool, plate, false, size, viewport)).toEqual({ x: 320, y: 264 });
    expect(plateMoveTarget(6, 7, "ArrowDown", true)).toBe(0);
    expect(plateMoveTarget(0, 7, "ArrowRight", true)).toBeNull();
    expect(plateMoveTarget(0, 7, "ArrowLeft", false)).toBe(6);
  });
});
