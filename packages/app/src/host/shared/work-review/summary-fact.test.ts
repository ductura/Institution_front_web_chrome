import { describe, expect, it } from "vitest";
import { factKey, factLabel, studentReference, type SummaryFact } from "./summary-fact";
import { summaryFacts, summaryReference as t } from "./summary-facts.hr";

describe("summary references", () => {
  it("uses only the revision and the fixed field, with the same wording for both readers", () => {
    const keys = new Set<string>();
    for (const name of Object.keys(summaryFacts) as SummaryFact[]) {
      const key = factKey(name, 37)!;
      expect(key).toMatch(/^summary\/v1\/37\/[a-z]+$/);
      expect(key.length).toBeLessThanOrEqual(128);
      expect(keys.has(key)).toBe(false);
      keys.add(key);
      expect(studentReference(key, 37)).toBe(t.student(factLabel(name, 37)));
      expect(studentReference(key)).toBe(t.other);
      expect(studentReference(key, 38)).toBe(t.other);
    }
  });

  it("calls unversioned readings topics, without asserting a value at the revision", () => {
    for (const name of ["assistant", "shares"] as const) {
      expect(factLabel(name, 37)).toContain("bez potvrde tadašnje vrijednosti");
      expect(studentReference(factKey(name, 37)!, 37)).toContain("bez potvrde tadašnje vrijednosti");
    }
    expect(factLabel("marks", 37)).not.toContain("bez potvrde");
  });

  it("does not display values, technical names, or fields selected by untrusted input", () => {
    for (const revision of [0, -1, 0.1, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) expect(factKey("record", revision)).toBeNull();
    for (const key of ["summary/v1/1/sessions/2", "summary/v1/1/constructor", "summary/v1/1/__proto__", "summary/v2/1/first",
      "summary/v1/01/first", "summary/v1/1/approved", "summary/v1/1/last:untrusted"]) expect(studentReference(key, 1)).toBeNull();
  });
});
