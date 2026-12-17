import { expect, it } from "vitest";
import { positionScope, validPosition } from "./useReplayPosition";

it("separates login, role, work and confirmed revision", () => {
  expect(positionScope(undefined, "teacher", "a")).toBeNull();
  const scope = positionScope("one", "teacher", "a");
  expect(new Set([scope, positionScope("two", "teacher", "a"), positionScope("one", "student", "a"),
    positionScope("one", "teacher", "b"), positionScope("one", "teacher", "a", 0),
    positionScope("one", "teacher", "a", 2)]).size).toBe(6);
});

it("resumes only a partially watched replay", () => {
  for (const raw of [null, "", "-1", "0", "1.5", "44", "45", "NaN"]) expect(validPosition(raw, 44)).toBeNull();
  expect(validPosition("43", 44)).toBe(43);
});
