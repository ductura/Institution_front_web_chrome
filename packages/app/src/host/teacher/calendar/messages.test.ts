import { describe, expect, it } from "vitest";

import { calendarText } from "./messages.hr";

describe("calendar messages", () => {
  it("names all seven kinds and three states", () => {
    expect(Object.keys(calendarText.kinds)).toHaveLength(7);
    expect(Object.keys(calendarText.states)).toEqual(["requested", "countered", "confirmed"]);
  });
  it("has the Croatian plural of the result count", () => {
    expect(calendarText.resultCount(1)).toBe("1 stavka");
    expect(calendarText.resultCount(3)).toBe("3 stavke");
    expect(calendarText.resultCount(5)).toBe("5 stavki");
    expect(calendarText.resultCount(12)).toBe("12 stavki");
    expect(calendarText.resultCount(21)).toBe("21 stavki");
  });
});

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";

describe("calendar texts", () => {
  it("hold no forbidden term (Ductus PRODUCT §5)", () => {
    const flat = (v: unknown): string[] => (typeof v === "string" ? [v] : typeof v === "function" ? [String((v as (...a: string[]) => string)("1. 1. 2026.", "7. 1. 2026."))] : v && typeof v === "object" ? Object.values(v).flatMap(flat) : []);
    for (const text of flat(calendarText)) expect(findForbiddenTerms(text, "hr")).toEqual([]);
  });
});
