import { describe, expect, it } from "vitest";

import { EMPTY_PLAN, MAX_DIARY, parseDiary, parsePlan, planFromForm, recordDiary, splitTodos, validDailyGoal, type PlanForm } from "./work-local";

const form = (patch: Partial<PlanForm> = {}): PlanForm => ({ thesis: "Pitanje", hypotheses: "A\nB", goal: "300", due: "2027-01-10", chapters: {}, done: [], newTodo: "", ...patch });

describe("daily goal", () => {
  it("accepts whole numbers from 1 to 100 000 only", () => {
    expect(validDailyGoal("1")).toBe(1);
    expect(validDailyGoal("100000")).toBe(100000);
    for (const bad of ["", "0", "100001", "2.5", "abc", "-3"]) expect(validDailyGoal(bad)).toBeNull();
  });
});

describe("planFromForm", () => {
  it("refuses a plan with a bad daily goal", () => {
    expect(planFromForm(form({ goal: "0" }), EMPTY_PLAN)).toBeNull();
  });
  it("keeps chapter goals above zero (rounded) and real dates, drops the rest", () => {
    const plan = planFromForm(form({ chapters: { a: { goal: "120.6", date: "2027-02-01" }, b: { goal: "0", date: "" }, c: { goal: "", date: "nope" } } }), EMPTY_PLAN)!;
    expect(plan.targets).toEqual({ a: 121 });
    expect(plan.milestones).toEqual({ a: "2027-02-01" });
  });
  it("updates the ticked tasks and appends new ones, one per line", () => {
    const before = { ...EMPTY_PLAN, todos: [{ name: "Prvi", done: false }, { name: "Drugi", done: true }] };
    const plan = planFromForm(form({ done: [true, false], newTodo: " Treći \n\n Četvrti" }), before)!;
    expect(plan.todos).toEqual([{ name: "Prvi", done: true }, { name: "Drugi", done: false }, { name: "Treći", done: false }, { name: "Četvrti", done: false }]);
  });
});

describe("stored values", () => {
  it("reads a plan back and falls back on junk", () => {
    const plan = planFromForm(form(), EMPTY_PLAN)!;
    expect(parsePlan(JSON.parse(JSON.stringify(plan)))).toEqual(plan);
    expect(parsePlan("x")).toEqual(EMPTY_PLAN);
    expect(parsePlan({ goal: -4, due: "x", todos: [1, { name: " " }] })).toEqual(EMPTY_PLAN);
  });
  it("splits tasks on new lines", () => {
    expect(splitTodos("a\n \n b ").map((x) => x.name)).toEqual(["a", "b"]);
  });
  it("keeps the diary newest first and at most MAX_DIARY lines", () => {
    let diary = parseDiary(null);
    for (let i = 0; i < MAX_DIARY + 5; i += 1) diary = recordDiary(diary, `r${i}`);
    expect(diary).toHaveLength(MAX_DIARY);
    expect(diary[0]?.text).toBe(`r${MAX_DIARY + 4}`);
  });
});
