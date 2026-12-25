import { expect, it } from "vitest";

import type { PassingElement, PassingRules } from "./courseRead";
import { sharesOf } from "./CourseRules";

const el = (points: number | null, sharePercent: number | null): PassingElement => ({ name: "Ogledni", points, sharePercent, threshold: null, week: null, date: null });
const rules = (elements: PassingElement[], passThreshold: PassingRules["passThreshold"] = null) => ({ elements, passThreshold } as PassingRules);

it("draws the bar only from numbers every element has, with the pass mark where its unit allows it", () => {
  expect(sharesOf(rules([el(30, null), el(20, null)], { value: 25, unit: "points" }))).toMatchObject({ total: 50, percent: false, pass: 0.5 });
  expect(sharesOf(rules([el(30, null), el(20, null)], { value: 60, unit: "percent" }))?.pass).toBe(0.6);
  expect(sharesOf(rules([el(null, 40), el(null, 60)], { value: 50, unit: "percent" }))).toMatchObject({ total: 100, percent: true, pass: 0.5 });
  // Points as a pass mark say nothing on a bar of shares.
  expect(sharesOf(rules([el(null, 40), el(null, 60)], { value: 50, unit: "points" }))?.pass).toBeNull();
  expect(sharesOf(rules([el(null, 40), el(null, 40)]))).toBeNull();
  expect(sharesOf(rules([el(30, null), el(null, null)]))).toBeNull();
  expect(sharesOf(rules([el(30, null)]))).toBeNull();
});
