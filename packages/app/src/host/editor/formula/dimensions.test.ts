import { describe, expect, it } from "vitest";
import { dimensionHint } from "./dimensions.ts";
import { MAX_FORMULA_TEX_CODE_POINTS } from "./limits.ts";

const tex = String.raw;
describe("dimensionHint", () => {
  it.each([
    tex`\SI{1}{m}+\SI{3}{s}`,
    tex`\unit{N} - \unit{kg.m/s}`,
    tex`\SI{4,5}{m} = \SI{-1.2e3}{m} + \SI{2}{m^2}`,
    tex`\unit{mol} + \unit{cd} = \unit{K}`,
  ])("points to a sum or difference in %s", (input) => {
    expect(dimensionHint(input)).toBe("sum");
  });

  it.each([
    tex`\SI{2}{kg} \cdot \SI{3}{m/s^2} = \SI{6}{J}`,
    tex`\frac{\SI{3}{km}}{\SI{2}{s}} = \SI{1}{m}`,
    tex`\unit{V} / \unit{A} = \unit{W}`,
    tex`\unit{Pa}=\unit{N} / \unit{m}`,
  ])("points to the two sides of %s", (input) => {
    expect(dimensionHint(input)).toBe("equality");
  });

  it.each([
    tex`\SI{3}{m} + \SI{40}{cm} = \SI{999}{km}`,
    tex`\unit{N} = \unit{kg.m/s^{2}}`,
    tex`\unit{J} = \unit{kg m^2 s^{-2}}`,
    tex`\unit{W} = \unit{V} \times \unit{mA}`,
    tex`\unit{kΩ} = \unit{V} / \unit{A}`,
    tex`\unit{Hz} * \unit{ms} = \unit{m^0}`,
    tex`\unit{C} = \unit{A} * \unit{µs}`,
    tex`\frac{\unit{N}}{\unit{m^{2}}} = \unit{MPa}`,
  ])("never judges the numerical value of %s", (input) => {
    expect(dimensionHint(input)).toBeNull();
  });

  it.each([" + x", "=", " \\cdot", " = 0", " = \\unit{foo}", " + \\SI{x}{s}", " + \\unit{m/s/s}",
    " + \\unit{m/s kg}", " + \\unit{m**s}", " + \\unit{kg^100}", " + \\unit{kg", " = \\unit{m} = \\unit{s}"])(
    "ignores an apparent mismatch if the rest is unsupported: %s", (tail) => {
      expect(dimensionHint(tex`\unit{s}+\unit{m}` + tail)).toBeNull();
    });

  it("bounds the input and nested fractions", () => {
    const prefix = tex`\unit{s}+\unit{m}`;
    expect(dimensionHint(prefix.padEnd(MAX_FORMULA_TEX_CODE_POINTS))).toBe("sum");
    expect(dimensionHint(prefix.padEnd(MAX_FORMULA_TEX_CODE_POINTS + 1))).toBeNull();
    let nested = tex`\unit{kg}`;
    for (let i = 0; i < 9; i++) nested = tex`\frac{${nested}}{\unit{s}}`;
    expect(dimensionHint(prefix + "+" + nested)).toBeNull();
  });
});
