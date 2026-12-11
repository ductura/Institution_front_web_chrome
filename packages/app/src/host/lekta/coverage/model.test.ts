import { describe, expect, it } from "vitest";

import { COVERAGE_ROWS } from "./data";
import { asCoverageFilter, buildCoverage, filterRows, summarize } from "./model";

const catalog = [
  { id: "u1", name: "Izmišljeno sveučilište", units: [
    { id: "a", name: "Fakultet A", programs: ["Studij Jedan", "Studij Dva"] },
    { id: "b", name: "Fakultet B", programs: ["Studij Tri"] },
    { id: "c", name: "Fakultet C", programs: [] },
  ] },
];
const profiles = [
  { id: "a-1", unitId: "a", programs: ["studij jedan "], status: "partial" },
  { id: "a-2", unitId: "a", programs: ["Studij Jedan"], status: "verified" },
  { id: "b-1", unitId: "b", programs: ["Nepoznat studij"], status: "research" },
  { id: "x-1", unitId: "a", programs: ["Studij Dva"], status: "pogrešan" },
];

describe("buildCoverage", () => {
  const rows = buildCoverage(catalog, profiles);
  it("the best status wins and a study takes its best profile, matched without case and edge blanks", () => {
    const a = rows.find((r) => r.unitId === "a")!;
    expect(a.status).toBe("verified");
    expect(a.studies).toEqual([{ name: "Studij Jedan", status: "verified" }, { name: "Studij Dva", status: "none" }]);
    expect(a.coveredStudies).toBe(1);
    expect(a.verifiedProfiles).toBe(1);
  });
  it("an unknown status is not coverage; an institution without a profile is 'none'", () => {
    expect(rows.find((r) => r.unitId === "c")!.status).toBe("none");
    expect(rows.find((r) => r.unitId === "b")!.studies[0]!.status).toBe("none");
    expect(rows.find((r) => r.unitId === "b")!.status).toBe("research");
  });
  it("summarizes and filters", () => {
    expect(summarize(rows)).toEqual({ total: 3, covered: 2, verifiedProfiles: 1 });
    expect(filterRows(rows, "none").map((r) => r.unitId)).toEqual(["c"]);
    expect(filterRows(rows, "")).toHaveLength(3);
    expect(asCoverageFilter("nešto")).toBe("");
  });
});

describe("Lekta's real catalogue", () => {
  it("lists every unit once and finds the institutions without a profile", () => {
    const ids = COVERAGE_ROWS.map((r) => r.unitId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(100);
    expect(COVERAGE_ROWS.some((r) => r.status === "none")).toBe(true);
    expect(COVERAGE_ROWS.some((r) => r.status === "verified")).toBe(true);
  });
});
