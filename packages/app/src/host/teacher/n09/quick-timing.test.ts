import { expect, it } from "vitest";
import { readingBeat, schedule } from "./quick-timing";

it("keeps required checkpoints and explicit stops even in a dense review", () => {
  const stops = new Set([11, 12, 13, 14, 15, 21, 22, 23]);
  const frames = schedule(10000, 30, [], [], stops);
  expect(frames.map(f => f.index)).toEqual(expect.arrayContaining([...stops, 1, 10000]));
  expect(frames.reduce((sum, f) => sum + f.ms, 0)).toBeCloseTo(30000);
});

it.each([120, 600])("uses the full %i-second budget for a long record", (seconds) => {
  const frames = schedule(10000, seconds, [], [], new Set());
  expect(frames[0]?.index).toBe(1);
  expect(frames.at(-1)?.index).toBe(10000);
  expect(frames.reduce((sum, f) => sum + f.ms, 0)).toBeCloseTo(seconds * 1000);
});

it("does not stretch short records to ten minutes", () => {
  expect(schedule(1, 600, [], [], new Set())).toEqual([{ index: 1, ms: 1200 }]);
  expect(schedule(0, 120, [], [], new Set())).toEqual([]);
});

it.each([30, 120, 600])("never plays longer than %i seconds and ends sooner for a short record", (seconds) => {
  for (const total of [1, 5, 100, 1000, 10000]) {
    const frames = schedule(total, seconds, [{ index: 2, weight: 5 }], [total], new Set([Math.ceil(total / 2)]));
    expect(frames.reduce((sum, f) => sum + f.ms, 0)).toBeCloseTo(Math.min(seconds, total * 1.2) * 1000);
  }
});

it("leaves typing alone but adds reading time for larger edits and revisions", () => {
  expect(readingBeat(1, false, 2)).toBe(0);
  expect(readingBeat(1, true, 2)).toBe(1100);
  expect(readingBeat(100, false, 2)).toBeGreaterThan(readingBeat(20, false, 2));
  expect(readingBeat(100, false, 4)).toBeLessThan(readingBeat(100, false, 2));
  expect(readingBeat(50000, false, 0.5)).toBeLessThanOrEqual(2800);
});
