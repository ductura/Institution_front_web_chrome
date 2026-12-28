import { expect, it } from "vitest";

import { deadlineNow, timeLeft } from "./time-left";

const NOW = Date.parse("2026-11-05T09:12:00.000Z");
const after = (ms: number) => new Date(NOW + ms).toISOString();
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

it.each([
  [3 * DAY + 14 * HOUR + 59 * MIN, { value: 3, unit: "dana", rest: "14 sati" }],
  [DAY, { value: 1, unit: "dan", rest: null }],
  [21 * DAY + HOUR, { value: 21, unit: "dan", rest: "1 sat" }],
  [DAY - MIN, { value: 23, unit: "sata", rest: "59 minuta" }],
  [HOUR + 2 * MIN, { value: 1, unit: "sat", rest: "2 minute" }],
  [41 * MIN + 59_000, { value: 41, unit: "minuta", rest: null }],
  [30_000, { value: 0, unit: "minuta", rest: null }],
])("counts %i ms in whole units and never rounds up", (ms, expected) => {
  expect(timeLeft(after(ms), NOW)).toEqual(expected);
});

it("counts nothing once the deadline has passed or cannot be read", () => {
  expect(timeLeft(after(-1), NOW)).toBeNull();
  expect(timeLeft("nije vrijeme", NOW)).toBeNull();
});

it("counts to the deadline that holds for this student, and not at all when it has passed for them", () => {
  const due = after(DAY), until = after(2 * DAY);
  expect(deadlineNow({ kind: "open" }, due)).toBe(due);
  expect(deadlineNow({ kind: "extended", until }, due)).toBe(until);
  expect(deadlineNow({ kind: "exception", dueAt: after(-DAY), until }, after(-DAY))).toBe(until);
  for (const kind of ["late", "forbidden"] as const) expect(deadlineNow({ kind, dueAt: after(-DAY) }, after(-DAY))).toBeNull();
  expect(deadlineNow({ kind: "unavailable" }, due)).toBeNull();
});
