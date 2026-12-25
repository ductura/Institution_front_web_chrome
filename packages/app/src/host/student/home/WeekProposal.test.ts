// The days proposed for writing: spread over what is left, before the deadline, off the days of other deadlines.
import { expect, it } from "vitest";

import type { TaskRow } from "./model";
import type { Step } from "./plan";
import { openToProposal, writingDays } from "./WeekProposal";

const base = { goal: 1500, written: 0, today: "2026-11-05", due: "2026-11-15", busy: new Set<string>() };

it("spreads what is left evenly and ends the day before the deadline", () => {
  expect(writingDays(base)).toEqual([
    { day: "2026-11-06", words: 300 }, { day: "2026-11-08", words: 600 }, { day: "2026-11-10", words: 900 },
    { day: "2026-11-12", words: 1200 }, { day: "2026-11-14", words: 1500 }]);
});

it("counts only what is not written, and says nothing of a work at its goal or after the deadline", () => {
  expect(writingDays({ ...base, written: 980 })).toEqual([{ day: "2026-11-09", words: 1250 }, { day: "2026-11-14", words: 1500 }]);
  expect(writingDays({ ...base, written: 1500 })).toEqual([]);
  expect(writingDays({ ...base, due: "2026-11-04" })).toEqual([]);
});

it("leaves the day of another deadline free while there is another day, and keeps today when it is the last one", () => {
  expect(writingDays({ ...base, written: 1300, busy: new Set(["2026-11-14"]) })).toEqual([{ day: "2026-11-13", words: 1500 }]);
  expect(writingDays({ ...base, due: "2026-11-06", busy: new Set(["2026-11-05"]) })).toEqual([{ day: "2026-11-05", words: 1500 }]);
  expect(writingDays({ ...base, due: "2026-11-05" })).toEqual([{ day: "2026-11-05", words: 1500 }]);
});

it("never repeats a day and never goes down in words", () => {
  for (const goal of [40, 700, 9000]) for (const due of ["2026-11-07", "2026-11-19", "2026-12-20"]) {
    const days = writingDays({ ...base, goal, due });
    expect(new Set(days.map((one) => one.day)).size).toBe(days.length);
    expect(days.map((one) => one.words)).toEqual(days.map((one) => one.words).sort((a, b) => a - b));
    expect(days.at(-1)!.words).toBe(goal);
  }
});

it("is only about work still written, with a plan that was read and has no open day", () => {
  const id = (n: number) => `8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d8${n}`;
  const row = (n: number, more: Partial<TaskRow> = {}) => ({ id: id(n), title: `Probni ${n}`, course: "Probni kolegij", kind: "zadatak", dueAt: "2026-11-15T10:00:00Z", ...more }) as unknown as TaskRow;
  const step = (day: string, done = false): Step => ({ id: "a", text: "Probni korak", done, day });
  const rows = [row(1), row(2, { kind: "predano" }), row(3), row(4), row(5, { dueAt: "2026-11-10T10:00:00Z", kind: "rad" }), row(6), row(8), row(7, { dueAt: "2027-11-10T10:00:00Z" })];
  const plans = new Map([[id(3), [step("2026-11-07")]], [id(4), [step("2026-11-07", true)]], [id(8), [step("2026-11-01")]]]);
  const settled = new Set([1, 2, 3, 4, 5, 7, 8].map(id));
  expect(openToProposal(rows, plans, settled, "2026-11-05").map((one) => one.title)).toEqual(["Probni 5", "Probni 1", "Probni 4"]);
});
