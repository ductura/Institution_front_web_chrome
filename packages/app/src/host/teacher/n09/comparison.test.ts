import { expect, it } from "vitest";
import { comparisonBeat, difference } from "./comparison";

it("keeps unchanged words between two distant edits neutral", () => {
  const before = "Prvo isto zadnje.";
  const after = "Novo isto drugo.";
  const { removed, added } = difference(before, after);
  expect(removed.map(r => before.slice(r.from, r.to))).toEqual(["Prvo", "zadnje"]);
  expect(added.map(r => after.slice(r.from, r.to))).toEqual(["Novo", "drugo"]);
});

it("uses DOM offsets after supplementary characters and repeated text", () => {
  expect(difference("🌱 vrt vrt", "🌱 vrt vrtovi").added).toEqual([{ from: 10, to: 13, kind: "added" }]);
  expect(difference("Isto", "Isto")).toEqual({ removed: [], added: [] });
  expect(difference("Vrt", "").removed).toEqual([{ from: 0, to: 3, kind: "removed" }]);
});

it("slows individual changes and gives a bounded extra pause to words and long edits", () => {
  expect(comparisonBeat(1)).toBeGreaterThan(120);
  expect(comparisonBeat(5)).toBeGreaterThan(comparisonBeat(1));
  expect(comparisonBeat(50000)).toBe(1600);
});
