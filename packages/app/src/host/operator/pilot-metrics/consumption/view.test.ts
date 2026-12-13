import { describe, expect, it } from "vitest";

import { usage } from "./fixtures";
import type { UsageRead } from "./read";
import { cellOf, costMicroEur, lastMonths, parseSlugs, requestsOf, rowsOf, seatsText, warningLines, warningsOf } from "./view";

describe("potrošnja po ustanovi: model", () => {
  it("razdvaja oznake i izdvaja neispravne", () => {
    expect(parseSlugs("fakultet-a, fakultet-b  fakultet-a")).toEqual({ slugs: ["fakultet-a", "fakultet-b"], bad: [] });
    expect(parseSlugs("OK x ../x a-ok")).toEqual({ slugs: ["a-ok"], bad: ["OK", "x", "../x"] });
    expect(parseSlugs("  ")).toEqual({ slugs: [], bad: [] });
  });

  it("daje zadnje mjesece, najnoviji prvi, preko promjene godine", () => {
    expect(lastMonths(new Date("2026-12-13T08:00:00Z"), 3)).toEqual(["2026-12", "2026-11", "2026-10"]);
    expect(lastMonths(new Date("2027-01-15T08:00:00Z"), 3)).toEqual(["2027-01", "2026-12", "2026-11"]);
    expect(lastMonths(new Date("2026-12-31T23:30:00Z"), 1)).toEqual(["2027-01"]); // već je 1. 1. u Zagrebu
  });

  it("upozorava od 80 % mjesta, na ograničenju i kod odbijenih zahtjeva, ali ne bez ograničenja", () => {
    expect(warningsOf(usage("2026-12"))).toEqual([]);
    expect(warningsOf(usage("2026-12", { seats: [79, 100, 0, 20, 0, 5, 0, 5] }))).toEqual([]);
    expect(warningsOf(usage("2026-12", { seats: [80, 100, 0, 20, 0, 5, 0, 5] })).map((w) => w.kind)).toEqual(["seats"]);
    expect(warningsOf(usage("2026-12", { seats: [100, 100, 0, 20, 0, 5, 0, 5] })).map((w) => w.kind)).toEqual(["full"]);
    expect(warningsOf(usage("2026-12", { seats: [500, null, 0, 0, 0, null, 0, null] }))).toEqual([]);
    expect(warningsOf(usage("2026-12", { seats: null, refused: 3 })).map((w) => w.kind)).toEqual(["refused"]);
  });

  it("zbraja zahtjeve i trošak te piše mjesta bez izmišljene granice", () => {
    const data = usage("2026-12");
    expect(requestsOf(data)).toBe(12);
    expect(costMicroEur(data)).toBe(2_500_000);
    expect(seatsText(data)).toBe("14 od 130");
    expect(seatsText(usage("2026-12", { seats: [3, null, 1, 20, 0, 5, 0, 5] }))).toBe("4 (bez ograničenja)");
    expect(seatsText(usage("2026-12", { seats: null }))).toBe("Nije dostupno");
  });

  it("redak čitanja koje stiže je u učitavanju, a odbijanje nije prazno stanje", () => {
    const reads = new Map<string, UsageRead>([["a-ok|2026-12", { kind: "ready", data: usage("2026-12", { refused: 2 }) }], ["a-ok|2026-11", { kind: "denied" }]]);
    const rows = rowsOf(["a-ok"], ["2026-12", "2026-11", "2026-10"], reads);
    expect(rows.map((r) => r.cell.state)).toEqual(["ready", "denied", "loading"]);
    expect(cellOf(undefined)).toEqual({ state: "loading" });
    expect(warningLines(rows)).toEqual(["a-ok, 2026-12: Ograničenje pomoćnika dosegnuto: odbijeno 2"]);
  });
});
