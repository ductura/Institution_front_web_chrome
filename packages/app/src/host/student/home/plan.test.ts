// @vitest-environment jsdom
// FUN-MOJ-PLAN: the pure logic of a student's own steps and their browser store.
import { beforeEach, describe, expect, it } from "vitest";

import { isPlanDay, addStep, loadSteps, MAX_STEP_LENGTH, MAX_STEPS, nextStep, parseSteps, progress, removeStep, saveSteps, setDay, setDone, planKey, PLAN_KEY_PREFIX } from "./plan";
import { PERSONAL_NOTES } from "../../../../../../src/client/device-forget.ts";

beforeEach(() => window.localStorage.clear());

describe("the steps of Moj plan", () => {
  it("adds a trimmed step, caps its length and ignores an empty one", () => {
    let steps = addStep([], "  Pročitati upute  ");
    expect(steps).toEqual([{ id: "s1", text: "Pročitati upute", done: false }]);
    expect(addStep(steps, "   ")).toEqual(steps);
    steps = addStep(steps, "x".repeat(300));
    expect(steps[1]?.text).toHaveLength(MAX_STEP_LENGTH);
    expect(steps[1]?.id).toBe("s2");
  });
  it("never goes past the cap and never reuses an id after a removal", () => {
    let steps = addStep([], "a");
    steps = addStep(steps, "b");
    steps = removeStep(steps, "s1");
    expect(addStep(steps, "c").map((step) => step.id)).toEqual(["s2", "s3"]);
    let many = [] as ReturnType<typeof addStep>;
    for (let i = 0; i < MAX_STEPS + 5; i += 1) many = addStep(many, `korak ${i}`);
    expect(many).toHaveLength(MAX_STEPS);
  });
  it("finds the next unfinished step and counts the progress", () => {
    let steps = addStep(addStep(addStep([], "a"), "b"), "c");
    expect(nextStep(steps)?.text).toBe("a");
    steps = setDone(steps, "s1", true);
    expect(nextStep(steps)?.text).toBe("b");
    expect(progress(steps)).toEqual({ done: 1, total: 3 });
    steps = setDone(setDone(steps, "s2", true), "s3", true);
    expect(nextStep(steps)).toBeNull();
    expect(setDone(steps, "s2", false)[1]?.done).toBe(false);
  });
  it("saves per task and reads it back, apart from the other tasks", () => {
    saveSteps("t1", addStep([], "jedan"));
    saveSteps("t2", addStep([], "dva"));
    expect(loadSteps("t1").map((step) => step.text)).toEqual(["jedan"]);
    expect(loadSteps("t2").map((step) => step.text)).toEqual(["dva"]);
    expect(loadSteps("t3")).toEqual([]);
  });
  it("keeps each plan under its own personal key, never in the home's display settings", () => {
    saveSteps("t1", addStep([], "jedan"));
    expect(window.localStorage.getItem(planKey("t1"))).toContain("jedan");
    expect(planKey("t1").startsWith(PLAN_KEY_PREFIX)).toBe(true);
    expect(window.localStorage.getItem("ductura.home.v1")).toBeNull();
  });
  it("is one of the person's notes that sign-out puts aside", () => {
    expect(PERSONAL_NOTES).toContain(PLAN_KEY_PREFIX);
  });
  it("reads damaged or foreign values as no steps", () => {
    expect(parseSteps(undefined)).toEqual([]);
    expect(parseSteps("not json")).toEqual([]);
    expect(parseSteps('{"a":1}')).toEqual([]);
    expect(parseSteps('[1,null,{"id":"s1","text":"","done":false},{"id":"s2","text":"ok","done":true}]')).toEqual([{ id: "s2", text: "ok", done: true }]);
  });
  it("does not throw when the store is blocked", () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error("blocked"); };
    try {
      expect(() => saveSteps("t1", addStep([], "a"))).not.toThrow();
      // The steps stay for this visit.
      expect(loadSteps("t1").map((step) => step.text)).toEqual(["a"]);
    } finally {
      Storage.prototype.setItem = original;
    }
  });
});

describe("the planned day of a step", () => {
  it("keeps a real date and drops anything else, keeping the step", () => {
    const raw = JSON.stringify([
      { id: "s1", text: "a", done: false, day: "2026-12-15" },
      { id: "s2", text: "b", done: false, day: "2026-02-30" },
      { id: "s3", text: "c", done: true, day: 5 },
      { id: "s4", text: "d", done: false },
    ]);
    expect(parseSteps(raw)).toEqual([
      { id: "s1", text: "a", done: false, day: "2026-12-15" },
      { id: "s2", text: "b", done: false },
      { id: "s3", text: "c", done: true },
      { id: "s4", text: "d", done: false },
    ]);
  });
  it("sets and clears a day without touching the other steps", () => {
    const steps = [{ id: "s1", text: "a", done: false }, { id: "s2", text: "b", done: true }];
    const planned = setDay(steps, "s1", "2026-12-15");
    expect(planned).toEqual([{ id: "s1", text: "a", done: false, day: "2026-12-15" }, steps[1]]);
    expect(setDay(planned, "s1", null)).toEqual(steps);
    expect(setDay(planned, "s1", "2026-13-01")).toEqual(steps);
    expect(isPlanDay("2026-12-15")).toBe(true);
    expect(isPlanDay("15.12.2026")).toBe(false);
  });
  it("saves and loads the day, and a toggle keeps it", () => {
    saveSteps("t1", setDay([{ id: "s1", text: "a", done: false }], "s1", "2026-12-15"));
    expect(loadSteps("t1")[0]?.day).toBe("2026-12-15");
    saveSteps("t1", setDone(loadSteps("t1"), "s1", true));
    expect(loadSteps("t1")).toEqual([{ id: "s1", text: "a", done: true, day: "2026-12-15" }]);
  });
});
