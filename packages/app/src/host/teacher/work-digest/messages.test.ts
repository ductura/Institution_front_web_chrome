import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { indicatorNotes } from "../../shared/work-review/indicator-notes.hr";
import { workDigestMessages as m } from "./messages.hr";

/** Every string of the catalogue, functions filled with sample values, nested groups included. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") {
    const f = value as (...a: unknown[]) => string;
    return [f(1, "1", "1"), f(3, "3", "3"), f(0, null, null), f(2, true, false)].filter((s): s is string => typeof s === "string");
  }
  if (value !== null && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

describe("NTE-RS-1 messages", () => {
  it("every indicator says it is not a grade, a block or a claim about the person where it could be read so", () => {
    expect(m.intro).toContain("Nijedan nije ocjena i nijedan ne blokira predaju.");
    expect(m.record.explain).toContain("ništa ne tvrdi o osobi koja ga je pisala");
    expect(m.time.explain).toContain("izvan zabilježenih praznina");
    expect(indicatorNotes.time).toContain("izvan zabilježenih praznina");
    expect(indicatorNotes.time).toContain("duljih od pet minuta");
    expect(m.time.explain).toContain("dulje od pet minuta");
    expect(indicatorNotes.timeline).not.toContain("izvan zabilježenih praznina");
    expect(indicatorNotes.timeline).toContain("najmanje jednu po sesiji");
    expect(m.time.explain).toContain("Nije mjera truda ni vremena razmišljanja");
    expect(m.lekta.explain).toContain("ne blokira predaju");
  });

  it("uses Croatian plural forms", () => {
    expect([m.sources.value(1), m.sources.value(3), m.sources.value(5)]).toEqual(["1 citiran izvor", "3 citirana izvora", "5 citiranih izvora"]);
    expect([m.lekta.value(0), m.lekta.value(1), m.lekta.value(2)]).toEqual(["bez odstupanja", "1 odstupanje", "2 odstupanja"]);
    expect([m.words.value(1, "1"), m.words.value(21, "21"), m.words.value(5, "5")]).toEqual(["1 riječ", "21 riječ", "5 riječi"]);
  });

  it("holds no forbidden term (Ductus PRODUCT §5)", () => {
    const all = strings([m, indicatorNotes]);
    expect(all.length).toBeGreaterThan(30);
    for (const value of all) expect({ value, hits: findForbiddenTerms(value, "hr") }).toEqual({ value, hits: [] });
  });
});
