import { describe, expect, it } from "vitest";
import { completionColor } from "./completion";

describe("G82 completion", () => {
  it("uses the same scale for counts and percentages", () => {
    for (const n of [0, 1, 2, 3, 4]) {
      expect(completionColor(n, 4)).toBe(`var(--completion-${n * 25})`);
    }
    expect(completionColor(1, 100)).toBe("color-mix(in srgb, var(--completion-0), var(--completion-25) 4%)");
    expect(completionColor(99, 100)).toBe("color-mix(in srgb, var(--completion-75), var(--completion-100) 96%)");
  });

  it("clamps counts and leaves unknown targets unset", () => {
    expect(completionColor(-1, 1)).toBe(completionColor(0, 1));
    expect(completionColor(5, 2)).toBe(completionColor(1, 1));
    expect(completionColor(0, 0)).toBeUndefined();
    expect(completionColor(NaN, 1)).toBeUndefined();
  });
});
