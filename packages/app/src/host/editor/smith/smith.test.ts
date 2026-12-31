// TEH-192: the normalised point of a worked example is where it belongs and the reference impedance is written.
// Every value is invented.
import { describe, expect, it } from "vitest";

import { gammaOf, impedanceOf, place, pointsOf, readNumber, stepsOf } from "./smith";

describe("Smith chart", () => {
  it("puts Z = 25 + j50 Ω on Z0 = 50 Ω at z = 0,5 + j1", () => {
    const [g] = pointsOf(50, { re: 25, im: 50 }, []);
    expect(g).toEqual(gammaOf({ re: 0.5, im: 1 }));
    expect(g!.re).toBeCloseTo(0.0769, 4);
    expect(g!.im).toBeCloseTo(0.6154, 4);
    expect(place(g!).x).toBeCloseTo(533.85, 2);
    expect(place(g!).y).toBeCloseTo(229.23, 2);
  });
  it("writes the reference impedance and every move as a step", () => {
    const steps = stepsOf(50, { re: 25, im: 50 }, [{ kind: "series", value: -50 }]);
    expect(steps[0]).toBe("Referentna impedancija: Z0 = 50 Ω.");
    expect(steps).toHaveLength(4);
    expect(steps[1]).toContain("z = Z / Z0 = 0,5 + j1");
    expect(steps[3]).toContain("Z = 25 + j0 Ω");
  });
  it("turns a short by a quarter wave into an open", () => {
    const [, end] = pointsOf(50, { re: 0, im: 0 }, [{ kind: "line", value: 0.25 }]);
    expect(end!.re).toBeCloseTo(1, 9);
    expect(impedanceOf(end!)).toBeNull();
    expect(stepsOf(50, { re: 0, im: 0 }, [{ kind: "line", value: 0.25 }]).at(-1)).toContain("beskonačno");
  });
  it("turns the reflection towards the generator, clockwise", () => {
    const [, end] = pointsOf(50, { re: 100, im: 0 }, [{ kind: "line", value: 0.125 }]);
    expect(end!.re).toBeCloseTo(0, 9);
    expect(end!.im).toBeCloseTo(-1 / 3, 9);
  });
  it("leaves an open circuit where it is when a series reactance is added", () => {
    const [, open, after] = pointsOf(50, { re: 0, im: 0 }, [{ kind: "line", value: 0.25 }, { kind: "series", value: 10 }]);
    expect(after).toEqual(open);
  });
  it("reads a decimal comma and the printed minus", () => {
    expect(readNumber("−12,5")).toBe(-12.5);
    expect(readNumber("1e3")).toBeNull();
  });
});
