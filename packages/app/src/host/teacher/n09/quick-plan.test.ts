import { expect, it } from "vitest";
import { quickPlan } from "./quick-plan";

it.each([30, 120, 600])("budgets every millisecond of %i seconds including the last frame", seconds => {
  for (const total of [1, 2, 3, 37, 150, 151, 300, 900, 901, 1_000_000_000]) {
    const plan = quickPlan(total, seconds, [{ index: 2, weight: 5 }], [1, 4, total]);
    expect(plan).toHaveLength(Math.min(total, seconds * 5));
    expect(plan[0]?.index).toBe(1);
    expect(plan.at(-1)?.index).toBe(total);
    expect(plan.every(({ ms, index }, i) => Number.isInteger(ms) && ms > 0 && index > (plan[i - 1]?.index ?? 0))).toBe(true);
    expect(plan.reduce((sum, f) => sum + f.ms, 0)).toBe(seconds * 1000);
  }
});

it("retains every uncrowded boundary and gives longer pauses to more important events", () => {
  const events = [{ index: 19, weight: 5 }, { index: 7, weight: 1 }];
  const plan = quickPlan(10_000, 30, events, [15, 52, 971]);
  expect(plan.map(f => f.index)).toEqual(expect.arrayContaining([7, 15, 19, 52, 971]));
  const times = new Map(plan.map(f => [f.index, f.ms]));
  expect(times.get(19)!).toBeGreaterThan(times.get(15)!);
  expect(times.get(15)!).toBeGreaterThan(times.get(7)!);
  expect(times.get(7)!).toBeGreaterThan(times.get(1)!);
  expect(quickPlan(10_000, 30, [...events, { index: 19, weight: 2 }, { index: 0, weight: 7 }], [971, 52, 15, 15, 0])).toEqual(plan);
});

it("spreads crowded ties over the record and still samples ordinary typing", () => {
  const ends = Array.from({ length: 250 }, (_, i) => 20 + i * 20);
  const events = ends.map(i => ({ index: i + 1, weight: 5 }));
  const plan = quickPlan(15_000, 30, events, ends);
  expect(quickPlan(15_000, 30, [...events].reverse(), [...ends].reverse())).toEqual(plan);
  const indices = plan.map(f => f.index);
  for (const low of [0, 4000]) {
    const inBand = indices.filter(i => i > low && i <= low + 1000);
    expect(inBand.some(i => ends.includes(i))).toBe(true);
    expect(inBand.some(i => ends.includes(i - 1))).toBe(true);
  }
  expect(indices.some(i => i > 10_000 && i < 15_000)).toBe(true);
});

it("never invents a frame for an empty record or invalid duration", () => {
  expect(quickPlan(0, 30, [], [])).toEqual([]);
  expect(quickPlan(10, 0, [], [])).toEqual([]);
});
