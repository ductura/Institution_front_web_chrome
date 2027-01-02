import { describe, expect, it } from "vitest";
import type { FacultyRule } from "../format-check/format-rules-port";
import { lengthGoalOf, measureIn } from "./length-goal";
import { oglAlatiHr } from "./messages.hr";

const rule = (suffix: string, value: unknown, status: FacultyRule["status"] = "verified"): FacultyRule =>
  ({ ruleId: `ogledni-profil--${suffix}`, label: "Opseg", category: "scope", value, status });

describe("ED-NOV-03 length rule in cards or characters", () => {
  it("shows the measure and the goal in cards", () => {
    const goal = lengthGoalOf([rule("word-count", { min: 40, unit: "kartica" })])!;
    expect(goal).toMatchObject({ unit: "cards", min: 40, cardChars: 1800 });
    expect(measureIn(goal, 27_000)).toBe(15);
    const text = oglAlatiHr.length.goal(goal, measureIn(goal, 27_000));
    expect(text).toContain("karticama (1 kartica = 1.800 znakova s razmacima): 15.");
    expect(text).toContain("najmanje 40");
  });

  it("takes the card size the rule states", () => {
    const goal = lengthGoalOf([rule("page-count", { kartice: 50, znakovaPoKartici: 1500 })])!;
    expect(goal).toMatchObject({ unit: "cards", target: 50, cardChars: 1500 });
    expect(measureIn(goal, 3000)).toBe(2);
  });

  it("keeps a character goal in characters", () => {
    const goal = lengthGoalOf([rule("char-count", { min: 54_000, max: 126_000 })])!;
    expect(goal.unit).toBe("chars");
    expect(measureIn(goal, 60_000)).toBe(60_000);
  });

  it("never rounds a measure up to the goal", () => {
    const goal = lengthGoalOf([rule("word-count", { min: 1, unit: "kartica" })])!;
    expect(measureIn(goal, 1799)).toBe(0.99);
  });

  it("prefers a confirmed rule and marks a recommendation", () => {
    const rules = [rule("char-count", { min: 10 }, "unverified"), rule("char-count", { min: 20 })];
    expect(lengthGoalOf(rules)?.min).toBe(20);
    const only = lengthGoalOf([rules[0]!])!;
    expect(oglAlatiHr.length.goal(only, 0)).toContain("preporuka");
  });

  it("says nothing for words, pages, free text or a missing bound", () => {
    expect(lengthGoalOf([
      rule("word-count", { min: 6000 }), rule("page-count", { min: 40 }), rule("word-count", "20 do 25 kartica"),
      rule("char-count", {}), rule("page-count", { kartice: 50 }),
    ])).toBeNull();
  });
});
