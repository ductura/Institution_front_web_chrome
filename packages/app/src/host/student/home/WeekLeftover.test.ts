// Steps of past days: whose they are, and the days they move to.
import { expect, it } from "vitest";

import type { TaskRow } from "./model";
import type { Step } from "./plan";
import { leftSteps, moveAhead } from "./WeekLeftover";

const TODAY = "2026-11-05";
const step = (id: string, day?: string, done = false): Step => ({ id, text: `Probni korak ${id}`, done, ...(day === undefined ? {} : { day }) });
const row = (id: string, more: Partial<TaskRow> = {}) => ({ id, title: id, course: "Probni kolegij", kind: "zadatak", dueAt: "2026-11-09T10:00:00Z", ...more }) as unknown as TaskRow;

it("finds the unfinished steps of past days, oldest first, only while the work can still be written", () => {
  const passed = [step("a", "2026-11-03")];
  const plans = new Map([
    ["rad", [step("b", "2026-11-04"), step("c", "2026-11-01"), step("d", "2026-11-02", true), step("e", TODAY), step("f")]],
    ["predan", passed], ["prosao", passed], ["nepoznat", passed]]);
  const rows = [row("rad"), row("predan", { kind: "predano" }), row("prosao", { dueAt: "2026-11-04T10:00:00Z" }), row("nepoznat", { unknown: true })];
  expect(leftSteps(rows, plans, TODAY).map((one) => one.step.id)).toEqual(["c", "b"]);
});

it("moves them in their order to free days from today, and leaves every other step where it is", () => {
  const plan = [step("b", "2026-11-04"), step("a", "2026-11-01"), step("x", "2026-11-06"), step("done", "2026-11-02", true), step("free")];
  expect(moveAhead(plan, TODAY, "2026-11-09").map((one) => [one.id, one.day])).toEqual([["b", "2026-11-07"], ["a", TODAY], ["x", "2026-11-06"], ["done", "2026-11-02"], ["free", undefined]]);
});

it("never goes past the day before the deadline", () => {
  const plan = ["a", "b", "c"].map((id) => step(id, "2026-11-01"));
  expect(moveAhead(plan, TODAY, "2026-11-07").map((one) => one.day)).toEqual([TODAY, "2026-11-06", "2026-11-06"]);
  expect(moveAhead(plan, TODAY, TODAY).map((one) => one.day)).toEqual([TODAY, TODAY, TODAY]);
});
