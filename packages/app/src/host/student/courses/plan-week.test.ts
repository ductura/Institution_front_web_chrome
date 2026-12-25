import { expect, it } from "vitest";

import { currentWeek } from "./plan-week";
import type { Week } from "./weekly-plan/model";

const week = (weekNumber: number, startsOn: string | null): Week => ({ weekNumber, title: null, startsOn, note: null, materials: [], assignments: [] });
const PLAN = [week(2, "2026-10-12"), week(1, "2026-10-05"), week(4, "2026-10-26"), week(5, null)];
const at = (iso: string) => { const one = currentWeek(PLAN, Date.parse(iso)); return one === null ? null : [one.week.weekNumber, one.ahead]; };

it("finds the running week by the day in Zagreb, else the next one with a day, and none after the last", () => {
  expect(at("2026-10-12T08:00:00Z")).toEqual([2, false]);
  // 23:30 on Sunday in UTC is already Monday in Zagreb.
  expect(at("2026-10-11T21:59:00Z")).toEqual([1, false]);
  expect(at("2026-10-11T22:30:00Z")).toEqual([2, false]);
  expect(at("2026-10-20T08:00:00Z")).toEqual([4, true]);
  expect(at("2026-11-02T08:00:00Z")).toBeNull();
  expect(currentWeek([week(1, null)], 0)).toBeNull();
});
