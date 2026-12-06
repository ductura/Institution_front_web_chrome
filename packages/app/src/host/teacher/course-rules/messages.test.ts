import { describe, expect, it } from "vitest";
import { courseRulesMessages as t } from "./messages.hr";
import { GRADES, type ErrorCode } from "./model";

describe("course rules messages", () => {
  it("has a text for every grade and every validation code, none empty", () => {
    for (const grade of GRADES) expect(t.scale.grades[grade].length).toBeGreaterThan(0);
    const codes: ErrorCode[] = [
      "number", "range", "percentRange", "decimals", "week", "date", "nameLong", "textLong", "unitMissing", "thresholdAbovePoints",
      "shareSum", "passAbovePoints", "gradeMissing", "gradeDuplicate", "gradeKinds", "scaleNotRising", "passNotAboveFail", "elementsMax", "scaleMax",
    ];
    expect(Object.keys(t.errors).sort()).toEqual([...codes].sort());
    for (const code of codes) expect(t.errors[code].length).toBeGreaterThan(5);
  });
});
