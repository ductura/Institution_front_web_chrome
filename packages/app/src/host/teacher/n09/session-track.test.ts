import { expect, it } from "vitest";
import { clipBars, sessionRow, trackWindow } from "./session-track";

const span = { first: 1, last: 18001, number: 1, startedAt: "", endedAt: "" };

it("bounds the visible clips, keeps sparse changes in place and reaches the very last edit", () => {
  const row = sessionRow(span, [{
    kind: "text", first: 1, last: 18001, apart: false, text: "AB", ends: [[1, 1], [18001, 2]],
  }], new Set());
  expect(clipBars(row, 1, span.last, 8)).toHaveLength(8);
  expect(trackWindow(span, span.last, 3)).toEqual({ first: 18001, last: 18001 });
  expect(clipBars(row, 18000, 18001, 8).map(c => c.label)).toEqual(["", "B"]);
  expect(trackWindow(span, 0, 2)).toEqual({ first: 1, last: 120 });
});

it("keeps a large paste atomic and distinguishes removal from insertion", () => {
  const row = sessionRow(span, [
    { kind: "paste", first: 1, last: 1, apart: false, text: "Test", ends: [[1, 4]] },
    { kind: "delete", first: 2, last: 2, apart: false, text: "T", ends: [[2, 1]] },
  ], new Set([1]));
  expect(clipBars(row, 1, 2, 8)).toMatchObject([
    { kind: "paste", label: "Zalijepljeni tekst" }, { kind: "delete", label: "T" },
  ]);
});
