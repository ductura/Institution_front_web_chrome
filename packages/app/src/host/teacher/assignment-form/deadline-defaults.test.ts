import { describe, expect, it } from "vitest";

import { clampedDays, clampedHour, defaultDueLocal, formPrefill, lateAllowedBy } from "./deadline-defaults";

const at = (iso: string) => Date.parse(iso);

describe("defaultDueLocal (Zagreb calendar days at the chosen hour)", () => {
  it("7 days at 23:00 from a winter evening", () => {
    expect(defaultDueLocal(at("2026-12-19T21:30:00Z"), 7, 23)).toBe("2026-12-26T23:00");
  });
  it("counts the day in Zagreb, not in UTC: 23:30 UTC is already tomorrow there", () => {
    expect(defaultDueLocal(at("2026-12-19T23:30:00Z"), 1, 9)).toBe("2026-12-21T09:00");
  });
  it("holds the hour across the change to summer time and across a year end", () => {
    expect(defaultDueLocal(at("2027-03-25T12:00:00Z"), 7, 12)).toBe("2027-04-01T12:00");
    expect(defaultDueLocal(at("2026-12-30T12:00:00Z"), 5, 0)).toBe("2027-01-04T00:00");
  });
  it("a value outside the contract limits gives the server default, never a wild deadline", () => {
    expect(defaultDueLocal(at("2026-12-19T12:00:00Z"), 0, 24)).toBe("2026-12-26T23:00");
    expect(defaultDueLocal(at("2026-12-19T12:00:00Z"), 121, -1)).toBe("2026-12-26T23:00");
    expect(clampedDays(1.5)).toBe(7);
    expect(clampedDays(120)).toBe(120);
    expect(clampedHour(0)).toBe(0);
  });
});

describe("formPrefill", () => {
  const base = { known: true, lateChosen: false, deadlineDays: { value: 14 }, deadlineHour: { value: 18 }, late: { value: "prima_s_oznakom" } } as never;
  it("nothing before the settings are known", () => {
    expect(formPrefill({ ...(base as object), known: false } as never, 0)).toBeNull();
  });
  it("a bare default of the late rule does not change the form; a chosen one does", () => {
    expect(formPrefill(base, at("2026-12-19T12:00:00Z"))).toEqual({ dueAt: "2027-01-02T18:00", lateAllowed: null });
    expect(formPrefill({ ...(base as object), lateChosen: true } as never, at("2026-12-19T12:00:00Z"))?.lateAllowed).toBe(true);
    expect(lateAllowedBy("ne_prima")).toBe(false);
  });
});
