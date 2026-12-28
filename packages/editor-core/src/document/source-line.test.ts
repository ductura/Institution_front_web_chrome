import { expect, test } from "vitest";

import { sourceLine } from "./source-line";

test("the word stands once, however the student typed it", () => {
  expect(sourceLine("izrada autora")).toBe("Izvor: izrada autora");
  for (const typed of ["Izvor: DZS (2024)", "izvor: DZS (2024)", "IZVOR : DZS (2024)"]) expect(sourceLine(typed)).toBe(typed);
  expect(sourceLine(" Izvor: DZS")).toBe("Izvor: DZS");
  expect(sourceLine("Izvori energije, 2024.")).toBe("Izvor: Izvori energije, 2024.");
});
