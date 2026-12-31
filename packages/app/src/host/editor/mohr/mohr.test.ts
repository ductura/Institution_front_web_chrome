import { describe, expect, it } from "vitest";

import { HEIGHT, WIDTH, circleOf, frameOf, readNumber, show, stepsOf } from "./mohr";

describe("Mohr circle", () => {
  it("matches the values worked by hand", () => {
    // σx=80, σy=20, τxy=40: C=50, R=√(30²+40²)=50, σ1=100, σ2=0, 2θp=atan(80/60).
    const c = circleOf({ sx: 80, sy: 20, txy: 40 });
    expect([c.centre, c.radius, c.s1, c.s2]).toEqual([50, 50, 100, 0]);
    expect(c.angle).toBeCloseTo(26.565, 3);
  });

  it("has no principal direction when the circle is a point", () => {
    expect(circleOf({ sx: 5, sy: 5, txy: 0 }).angle).toBeNull();
    expect(stepsOf({ sx: 5, sy: 5, txy: 0 }, "MPa").at(-1)).toContain("nije određen");
  });

  it("writes every step with the unit and gives no verdict", () => {
    const steps = stepsOf({ sx: -30, sy: 10, txy: -15 }, "kPa");
    expect(steps).toHaveLength(7);
    expect(steps[2]).toContain(`${show(-10)} kPa`);
    expect(steps[3]).toContain("25 kPa");
    expect(steps.join(" ")).not.toMatch(/zadovoljava|dopušten|sigurn/i);
  });

  it("reads a decimal comma and refuses what is not a number", () => {
    expect(readNumber(" −12,5 ")).toBe(-12.5);
    for (const bad of ["", "1,2,3", "abc", "0x10", "Infinity", "1e99"]) expect(readNumber(bad)).toBeNull();
  });

  it.each([
    { sx: 80, sy: 20, txy: 40 },
    { sx: 1000, sy: 900, txy: 1 },
    { sx: -5, sy: -5, txy: 0 },
    { sx: 0, sy: 0, txy: 0 },
  ])("keeps the circle inside the picture: %o", (stress) => {
    const c = circleOf(stress);
    const f = frameOf(stress);
    for (const x of [f.x(c.s1), f.x(c.s2), f.x(0)]) expect(x >= 0 && x <= WIDTH).toBe(true);
    for (const y of [f.y(c.radius), f.y(-c.radius)]) expect(y >= 0 && y <= HEIGHT).toBe(true);
  });
});
