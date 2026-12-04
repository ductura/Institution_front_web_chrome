import { describe, expect, it } from "vitest";

import {
  RAIL_DEFAULT, RAIL_MAX, RAIL_MEMORY_KEY, RAIL_MIN, RAIL_THRESHOLD, clampRail, dragWidth, drawerShouldOpen, isWide,
  keyWidth, modeForWidth, nextLastWide, parseMemory, railValueText, readMemory, serializeMemory, settleWidth,
  startWidth, toggledWidth, writeMemory, HINT_DELAY, RAIL_MAGNET, RAIL_MARKS, badgeText, flipOffset, groupStartsOpen,
  isSnapped, markHidden, rowFor, widthChange,
} from "./rail";

function store(initial: string | null = null) {
  const data = new Map<string, string>();
  if (initial !== null) data.set(RAIL_MEMORY_KEY, initial);
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe("rail widths: 64 / 232 / 300, threshold 120", () => {
  it("has the approved widths", () => {
    expect([RAIL_MIN, RAIL_DEFAULT, RAIL_MAX, RAIL_THRESHOLD]).toEqual([64, 232, 300, 120]);
  });
  it("chooses the mode from the window: desktop from 1100, tablet from 768, else mobile", () => {
    expect([1440, 1100, 1099, 768, 767, 390].map(modeForWidth)).toEqual(["desktop", "desktop", "tablet", "tablet", "mobile", "mobile"]);
  });
  it("clamps and tells wide from narrow at the threshold", () => {
    expect([10, 64, 200, 999].map(clampRail)).toEqual([64, 64, 200, 300]);
    expect([isWide(119), isWide(120)]).toEqual([false, true]);
  });
});

describe("the drag of the handle", () => {
  it("follows the pointer between the ends", () => {
    expect(dragWidth(RAIL_MIN, 100)).toBe(164);
  });
  it("is pulled to 232 within 14 px, and not at 15", () => {
    expect(dragWidth(RAIL_DEFAULT, 14)).toBe(RAIL_DEFAULT);
    expect(dragWidth(RAIL_DEFAULT, -14)).toBe(RAIL_DEFAULT);
    expect(dragWidth(RAIL_DEFAULT, 15)).toBe(247);
    expect(dragWidth(RAIL_DEFAULT, -15)).toBe(217);
  });
  it("gives a quarter of the pull beyond the ends (a rubber band)", () => {
    expect(dragWidth(RAIL_MIN, -40)).toBe(54);
    expect(dragWidth(RAIL_MAX, 40)).toBe(310);
  });
  it("snaps to 64 on release below the threshold and rounds above it", () => {
    expect(settleWidth(119.9)).toBe(RAIL_MIN);
    expect(settleWidth(120)).toBe(120);
    expect(settleWidth(180.6)).toBe(181);
    expect(settleWidth(310)).toBe(RAIL_MAX);
  });
});

describe("the keys of the handle", () => {
  it("steps by 16, or 48 with Shift", () => {
    expect(keyWidth(200, "ArrowRight", false)).toBe(216);
    expect(keyWidth(200, "ArrowRight", true)).toBe(248);
    expect(keyWidth(200, "ArrowLeft", false)).toBe(184);
    expect(keyWidth(200, "ArrowLeft", true)).toBe(152);
  });
  it("opens a narrow rail to the threshold and folds to 64 when a step would go under it", () => {
    expect(keyWidth(RAIL_MIN, "ArrowRight", false)).toBe(RAIL_THRESHOLD);
    expect(keyWidth(130, "ArrowLeft", false)).toBe(RAIL_MIN);
    expect(keyWidth(RAIL_MIN, "ArrowLeft", true)).toBe(RAIL_MIN);
  });
  it("never goes past 300", () => {
    expect(keyWidth(290, "ArrowRight", true)).toBe(RAIL_MAX);
  });
  it("Home is 64, End is 300, other keys are not the handle's", () => {
    expect(keyWidth(200, "Home", false)).toBe(RAIL_MIN);
    expect(keyWidth(200, "End", false)).toBe(RAIL_MAX);
    expect(keyWidth(200, "a", false)).toBeNull();
    expect(keyWidth(200, "Enter", false)).toBeNull();
  });
  it("Enter folds a wide rail and opens a narrow one to the last wide width", () => {
    expect(toggledWidth(232, 232)).toBe(RAIL_MIN);
    expect(toggledWidth(RAIL_MIN, 280)).toBe(280);
    expect(toggledWidth(RAIL_MIN, 64)).toBe(RAIL_DEFAULT);
  });
  it("keeps the last wide width and says it to assistive technology", () => {
    expect(nextLastWide(RAIL_MIN, 280)).toBe(280);
    expect(nextLastWide(250, 280)).toBe(250);
    expect(railValueText(RAIL_MIN, "sažeta")).toBe("sažeta");
    expect(railValueText(232, "sažeta")).toBe("232 px");
  });
});

describe("the phone's edge swipe", () => {
  it("follows a fast flick, else the half", () => {
    expect(drawerShouldOpen(0.1, 0.8)).toBe(true);
    expect(drawerShouldOpen(0.9, -0.8)).toBe(false);
    expect(drawerShouldOpen(0.6, 0.1)).toBe(true);
    expect(drawerShouldOpen(0.4, -0.1)).toBe(false);
  });
});

describe("the memory of the width (desktop only)", () => {
  it("round-trips the last wide width and the state", () => {
    expect(parseMemory(serializeMemory({ width: 280.4, wide: false }))).toEqual({ width: 280, wide: false });
  });
  it("ignores what is not ours and never throws", () => {
    for (const raw of [null, "", "{", "7", '{"w":"x","siroka":true}', '{"w":240}', '{"w":240,"siroka":1}']) {
      expect(parseMemory(raw)).toBeNull();
    }
  });
  it("keeps a wide width in range and a narrow one as the default wide", () => {
    expect(parseMemory('{"w":900,"siroka":true}')).toEqual({ width: RAIL_MAX, wide: true });
    expect(parseMemory('{"w":70,"siroka":true}')).toEqual({ width: RAIL_DEFAULT, wide: true });
  });
  it("starts the desktop from the memory, a tablet and a phone always narrow", () => {
    expect(startWidth("desktop", null)).toBe(RAIL_DEFAULT);
    expect(startWidth("desktop", { width: 270, wide: true })).toBe(270);
    expect(startWidth("desktop", { width: 270, wide: false })).toBe(RAIL_MIN);
    expect(startWidth("tablet", { width: 270, wide: true })).toBe(RAIL_MIN);
    expect(startWidth("mobile", { width: 270, wide: true })).toBe(RAIL_MIN);
  });
  it("is written on the desktop only", () => {
    const desktop = store();
    writeMemory(desktop, "desktop", { width: 250, wide: true });
    expect(readMemory(desktop)).toEqual({ width: 250, wide: true });
    for (const mode of ["tablet", "mobile"] as const) {
      const other = store();
      writeMemory(other, mode, { width: 250, wide: true });
      expect(other.data.size).toBe(0);
    }
  });
  it("treats blocked storage as no memory", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(readMemory(blocked)).toBeNull();
    expect(() => writeMemory(blocked, "desktop", { width: 250, wide: true })).not.toThrow();
    expect(readMemory(null)).toBeNull();
  });
});

describe("the magnet and the rubber band of the drag (Val A, točka 5)", () => {
  it("holds the wide mark across the whole magnet and lets go just outside it", () => {
    for (let dx = -RAIL_MAGNET; dx <= RAIL_MAGNET; dx += 1) expect(isSnapped(dragWidth(RAIL_DEFAULT, dx))).toBe(true);
    expect(isSnapped(dragWidth(RAIL_DEFAULT, RAIL_MAGNET + 1))).toBe(false);
    expect(isSnapped(dragWidth(RAIL_DEFAULT, -RAIL_MAGNET - 1))).toBe(false);
  });
  it("pulls a drag that starts elsewhere to the wide mark when it passes near it", () => {
    expect(dragWidth(RAIL_MIN, RAIL_DEFAULT - RAIL_MIN + 10)).toBe(RAIL_DEFAULT);
    expect(dragWidth(RAIL_MAX, -(RAIL_MAX - RAIL_DEFAULT) - 12)).toBe(RAIL_DEFAULT);
  });
  it("resists past both ends and never reaches the pull itself", () => {
    expect(dragWidth(RAIL_MAX, 100)).toBe(RAIL_MAX + 25);
    expect(dragWidth(RAIL_MIN, -40)).toBe(RAIL_MIN - 10);
    expect(dragWidth(RAIL_MAX, 100)).toBeLessThan(RAIL_MAX + 100);
    expect(dragWidth(RAIL_MIN, -400)).toBeGreaterThan(RAIL_MIN - 400);
  });
  it("lets the rubber band back to the range on release", () => {
    expect(settleWidth(dragWidth(RAIL_MAX, 100))).toBe(RAIL_MAX);
    expect(settleWidth(dragWidth(RAIL_MIN, -80))).toBe(RAIL_MIN);
  });
});

describe("the marks Uska, Široka and Najšira", () => {
  it("stand at 64, 232 and 300", () => {
    expect(RAIL_MARKS).toEqual([64, 232, 300]);
  });
  it("hide when the rail passes them, except Uska while the rail is under 120", () => {
    expect([0, 1, 2].map((i) => markHidden(i, 64))).toEqual([false, false, false]);
    expect([0, 1, 2].map((i) => markHidden(i, 100))).toEqual([false, false, false]);
    expect([0, 1, 2].map((i) => markHidden(i, 150))).toEqual([true, false, false]);
    expect([0, 1, 2].map((i) => markHidden(i, 232))).toEqual([true, false, false]);
    expect([0, 1, 2].map((i) => markHidden(i, 300))).toEqual([true, true, false]);
    expect(markHidden(5, 100)).toBe(true);
  });
});

describe("the badge, the hint, the group and the slide of the page", () => {
  it("writes nothing for zero and 99+ above 99", () => {
    expect([0, -3, Number.NaN].map(badgeText)).toEqual(["", "", ""]);
    expect([1, 7, 99, 100, 250].map(badgeText)).toEqual(["1", "7", "99", "99+", "99+"]);
  });
  it("waits half a second for the hint", () => {
    expect(HINT_DELAY).toBe(500);
  });
  it("tells widening from narrowing", () => {
    expect(widthChange(64, 232)).toBe("widen");
    expect(widthChange(232, 64)).toBe("narrow");
    expect(widthChange(232, 232)).toBe("none");
  });
  it("measures the slide of the page against where it stood", () => {
    expect(flipOffset(64, 232)).toBe(-168);
    expect(flipOffset(232, 64)).toBe(168);
  });
  it("opens a group from the start only when the page is one of its places", () => {
    expect(groupStartsOpen(["/a", "/b"], "/b")).toBe(true);
    expect(groupStartsOpen(["/a", "/b"], "/c")).toBe(false);
    expect(groupStartsOpen(["/a"], undefined)).toBe(false);
  });
});

describe("rowFor", () => {
  it("moves down and up with wrapping, to the ends with Home and End, and ignores other keys", () => {
    expect(rowFor("ArrowDown", 0, 3)).toBe(1);
    expect(rowFor("ArrowDown", 2, 3)).toBe(0);
    expect(rowFor("ArrowUp", 0, 3)).toBe(2);
    expect(rowFor("ArrowDown", -1, 3)).toBe(0);
    expect(rowFor("ArrowUp", -1, 3)).toBe(2);
    expect(rowFor("Home", 2, 3)).toBe(0);
    expect(rowFor("End", 0, 3)).toBe(2);
    expect(rowFor("Enter", 0, 3)).toBeNull();
    expect(rowFor("ArrowDown", 0, 0)).toBeNull();
  });
});
