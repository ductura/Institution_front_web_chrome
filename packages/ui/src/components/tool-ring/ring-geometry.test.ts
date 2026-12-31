import { describe, expect, it } from "vitest";

import { besidePointer, dotSpot, needleTurn, partAt, ringRadius, ringSpot, roomNeeded, type RingPlace } from "./ring-geometry";

const DESK = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const place = (over: Partial<RingPlace> = {}): RingPlace => ({ x: 622, y: 268, textStart: 235, textEnd: 284.9, left: 340, right: 1100, ceiling: 60, ...over });

describe("the dot (ED-KRUG-01)", () => {
  it("stands down and right of the mouse, and below a finger", () => {
    expect(besidePointer({ clientX: 100, clientY: 200, pointerType: "mouse" })).toEqual({ x: 116, y: 222 });
    expect(besidePointer({ clientX: 100, clientY: 200, pointerType: "touch" })).toEqual({ x: 100, y: 238 });
  });

  it("stays inside the window and hides when its place scrolls away", () => {
    expect(dotSpot(place({ x: 1435 }), DESK)).toMatchObject({ x: 1412, visible: true });
    expect(dotSpot(place({ y: 65 }), DESK).visible).toBe(false);
    expect(dotSpot(place({ y: 895 }), DESK).visible).toBe(false);
  });
});

describe("where the ring opens", () => {
  it("below the marked text, at the dot, as in the prototype", () => {
    expect(ringSpot(place(), DESK)).toEqual({ x: 622, y: 284.9 + 160 + 18 });
  });

  it("between the sides of the sheet", () => {
    expect(ringSpot(place({ x: 350 }), DESK).x).toBe(340 + 194);
    expect(ringSpot(place({ x: 1090 }), DESK).x).toBe(1100 - 194);
    expect(ringRadius(PHONE)).toBe(168);
    expect(ringSpot(place({ x: 215, left: 0, right: 390 }), PHONE).x).toBe(195);
  });

  it("in the middle of a sheet narrower than itself, and never outside the window", () => {
    expect(ringSpot(place({ x: 180, left: 56, right: 334 }), PHONE).x).toBe(195);
    expect(ringSpot(place({ x: 40, left: 10, right: 120 }), PHONE).x).toBe(176);
  });

  it("above the text when there is no room below", () => {
    expect(ringSpot(place({ y: 800, textStart: 760, textEnd: 790 }), DESK).y).toBe(760 - 160 - 18);
  });

  it("beside the dot in a long selection marked upwards", () => {
    expect(ringSpot(place({ y: 120, textStart: 100, textEnd: 500 }), DESK).y).toBe(120 + 160 + 6);
  });

  it("asks for a scroll only when it fits neither below nor above", () => {
    expect(roomNeeded(place(), DESK)).toBe(0);
    expect(roomNeeded(place({ textStart: 760, textEnd: 790 }), DESK)).toBe(0);
    expect(roomNeeded(place({ textStart: 300, textEnd: 600 }), DESK)).toBe(50);
    expect(roomNeeded(place({ textStart: 80, textEnd: 890 }), DESK)).toBe(4);
  });
});

describe("the part in a direction", () => {
  it("is the one the pointer is on, and none in the middle or outside", () => {
    expect(partAt(0, -100, 6, 160, false)).toBe(0);
    expect(partAt(100, -60, 6, 160, false)).toBe(1);
    expect(partAt(0, 100, 6, 160, false)).toBe(3);
    expect(partAt(-100, -60, 6, 160, false)).toBe(5);
    expect(partAt(0, -50, 6, 160, false)).toBe(-1);
    expect(partAt(0, -200, 6, 160, false)).toBe(-1);
  });

  it("counts from a short way when dragged from the dot, however far it goes", () => {
    expect(partAt(0, 20, 6, 160, true)).toBe(-1);
    expect(partAt(0, 30, 6, 160, true)).toBe(3);
    expect(partAt(0, 400, 6, 160, true)).toBe(3);
  });

  it("turns the needle the shorter way round", () => {
    expect(needleTurn(-90, 5, 6)).toBe(-150);
    expect(needleTurn(-150, 0, 6)).toBe(-90);
  });
});

describe("a ring that has to stay on screen", () => {
  const phone = { width: 390, height: 900 };

  it("ends above the floor of the writing area, not behind the bar under it", () => {
    for (const textStart of [130, 465, 700]) {
      const at = place({ x: 195, y: textStart + 10, textStart, textEnd: textStart + 20, left: 0, right: 390, ceiling: 100, floor: 840 });
      const r = ringRadius(phone, at);
      const spot = ringSpot(at, phone);
      expect(spot.y + r).toBeLessThanOrEqual(840 - 8);
      expect(spot.y - r).toBeGreaterThanOrEqual(100);
    }
  });

  it("gets smaller where the whole of it does not fit", () => {
    expect(ringRadius(phone, place({ ceiling: 60, floor: 340 }))).toBe(128);
  });

  it("stands beside short text where there is room, and below it where there is none", () => {
    expect(ringSpot(place({ textRight: 700 }), DESK)).toEqual({ x: 700 + 160 + 18, y: (235 + 284.9) / 2 });
    expect(ringSpot(place({ textRight: 1200 }), DESK).y).toBe(284.9 + 160 + 18);
    expect(ringSpot(place({ textRight: 200 }), PHONE).y).toBeGreaterThan(284.9);
  });
});
