import { describe, expect, it } from "vitest";

import { HEIGHT, WIDTH, circleOf, frameOf, readNumber, show, stepsOf, drawMohr } from "./mohr";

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

describe("Mohr's circle labels", () => {
  it.each([[80, 20, 40], [20, 80, -40], [100, 40, 0], [-50, -50, 0], [0, 0, 30], [-80, -10, 25], [0, 0, 0]])(
    "do not overlap (%s, %s, %s)", (sx, sy, txy) => {
      const boxes: { text: string; l: number; r: number; y: number }[] = [];
      const ctx = new Proxy({ textAlign: "left" } as Record<string, unknown>, {
        get: (target, key: string) => key in target ? target[key]
          : key === "measureText" ? (text: string) => ({ width: text.length * 16 })
          : key === "fillText" ? (text: string, x: number, y: number) => {
            const width = text.length * 16, l = target["textAlign"] === "right" ? x - width : x;
            boxes.push({ text, l, r: l + width, y });
          }
          : () => undefined,
      });
      drawMohr(ctx as unknown as CanvasRenderingContext2D, { sx, sy, txy }, "MPa");
      const clashes = boxes.flatMap((a, i) => boxes.slice(i + 1)
        .filter((b) => a.l < b.r && b.l < a.r && Math.abs(a.y - b.y) < 32).map((b) => `${a.text} / ${b.text}`));
      expect(clashes).toEqual([]);
      expect(boxes.every((b) => b.l >= 0 && b.r <= WIDTH)).toBe(true);
    });
});
