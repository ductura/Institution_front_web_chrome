import { describe, expect, it } from "vitest";

import { ALL, categoryOptions, filterReports, NO_FILTER, parseChoice, stateOptions } from "./filter";
import type { Report } from "./read";

const r = (reference: string, category: Report["category"], status: Report["status"]): Report => ({
  reference, category, routedTo: "network_engineer", courseId: null, description: "Izmišljen opis", route: null, appVersion: "1.2.3",
  browser: { family: "chromium", major: 130 }, syncState: null, createdAt: "2026-12-01T09:00:00.000Z", status, statusChangedAt: null, statusChangedByRole: null, statusChangedByMe: false,
});
const all = [r("PR-1", "technical", "received"), r("PR-2", "technical", "resolved"), r("PR-3", "account", "received"), r("PR-4", "course", "resolved")];

describe("filtri prijava", () => {
  it("bez filtra vraća sve, a vrsta i stanje sužavaju zajedno", () => {
    expect(filterReports(all, NO_FILTER)).toHaveLength(4);
    expect(filterReports(all, { category: "technical", status: ALL }).map((x) => x.reference)).toEqual(["PR-1", "PR-2"]);
    expect(filterReports(all, { category: ALL, status: "received" }).map((x) => x.reference)).toEqual(["PR-1", "PR-3"]);
    expect(filterReports(all, { category: "technical", status: "resolved" }).map((x) => x.reference)).toEqual(["PR-2"]);
    expect(filterReports(all, { category: "course", status: "received" })).toEqual([]);
  });
  it("nepoznata vrijednost iz polja ne sužava ništa", () => {
    expect(parseChoice("hack", categoryOptions)).toBe(ALL);
    expect(parseChoice("resolved", stateOptions)).toBe("resolved");
    expect(parseChoice("", stateOptions)).toBe(ALL);
  });
});
