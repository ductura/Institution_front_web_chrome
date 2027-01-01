import { expect, it } from "vitest";

import { placesOnLine } from "./timeline";

const apart = (at: readonly number[], gap: number) => at.slice(1).every((x, i) => x - at[i]! >= gap - 1e-9);

it("keeps the real spacing where the moments are far enough apart", () => {
  expect(placesOnLine([0, 50, 100], 10, 10, 90)).toEqual([10, 50, 90]);
});

it("pushes close moments apart and stays on the line, in order", () => {
  for (const times of [[0, 1, 2, 3, 1000], [0, 997, 998, 999, 1000], [5, 5, 5, 5, 5]]) {
    const at = placesOnLine(times, 13, 12, 88);
    expect(apart(at, 13)).toBe(true);
    expect(at[0]).toBeGreaterThanOrEqual(12);
    expect(at.at(-1)!).toBeLessThanOrEqual(88);
  }
});

it("sets a single moment in the middle", () => {
  expect(placesOnLine([7], 13, 12, 88)).toEqual([50]);
});
