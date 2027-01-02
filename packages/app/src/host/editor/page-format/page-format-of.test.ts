// F4-PM1-R12A: the student's page format comes from the work's rule profile, general values where it is silent.
import { describe, expect, it } from "vitest";

import type { FacultyRule, RulesRead } from "../format-check/format-rules-port";
import { DEFAULT_PROFILE_ID, profileById } from "../../../../test-fakes/example-profiles";
import { facultyPageFormat, pageFormatOf } from "./page-format-of";

describe("pageFormatOf", () => {
  it("reads typeface, spacing and page numbers from a profile that states them", () => {
    const format = pageFormatOf(profileById("df-diplomski"));
    expect(format.label).toBe("Fakultet društvenih znanosti Primjer – diplomski rad");
    expect(format.font).toBe("Times New Roman");
    expect(format.spacing).toBe(1.5);
    expect(format.known).toMatchObject({ font: true, spacing: true, numbering: true, margins: false });
    expect(format.numberStart).toBe("intro");
    expect(format.romanFront).toBe(true);
    expect(format.sources).toEqual(["Rimski i arapski brojevi stranica od Uvoda"]);
    expect(format.margins).toEqual({ top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 });
  });

  it("shows the general values, marked as general, for the general academic work", () => {
    const format = pageFormatOf(profileById(DEFAULT_PROFILE_ID));
    expect(format.label).toBe("Fakultet društvenih znanosti Primjer – opći akademski rad");
    expect(format.known).toEqual({ font: false, size: false, spacing: false, margins: false, numbering: false });
    expect(format.font).toBe("Times New Roman");
  });

  it("without a profile gives the general format with no label", () => {
    const format = pageFormatOf(null);
    expect(format.label).toBe("");
    expect(format.sources).toEqual([]);
  });
});

describe("facultyPageFormat", () => {
  const rule = (id: string, value: unknown, label = "Numeriranje stranica"): FacultyRule => ({
    ruleId: `primjer--${id}`, label, value, category: "format", status: "verified",
  });
  const read = (...rules: FacultyRule[]): RulesRead => ({
    kind: "ready",
    rules: { wordMin: null, wordMax: null, minSources: 0, requiredSections: [], citationStyle: "fpzg", font: "Arial", size: 11, spacing: 1.5 },
    faculty: { profileId: "primjer", packageVersion: "1.0.0", citationStyle: null, rules },
  });
  const sections = rule("section-surgery-rules", {
    frontMatter: { numbering: "roman", removePageNumberFromTitlePage: true },
    mainMatter: { numbering: "decimal", startAt: 1 },
  });

  it("uses the verified section layout, including Roman preliminaries and the main text restart", () => {
    const margins = { top: 2, right: 2, bottom: 2, left: 3 };
    expect(facultyPageFormat(read(sections, rule("margins", margins)))).toMatchObject({
      numberStart: "intro", romanFront: true, font: "Arial", size: 11, margins, known: { numbering: true, margins: true },
    });
  });

  it("takes the rulebook margins where there is no verified margins rule, if they agree", () => {
    const sides = { top: 2.5, right: 2, bottom: 2.5, left: 2.5 };
    const other = { ...sides, right: 3 };
    const of = (...rules: FacultyRule[]) => facultyPageFormat(read(...rules));
    const first = rule("margins-pravilnik-2025", sides);
    expect(of(first, rule("margins-pravilnik-prilog", sides))).toMatchObject({ margins: sides, known: { margins: true } });
    expect(of({ ...rule("margins", other), status: "unverified" }, first)).toMatchObject({ margins: sides });
    expect(of(first, { ...rule("margins-pravilnik-prilog", other), status: "unverified" })).toMatchObject({ margins: sides });
    // The margins rule wins, even when it cannot be read.
    expect(of(rule("margins", other), first)).toMatchObject({ margins: other });
    expect(of(rule("margins", null), first)).toMatchObject({ known: { margins: false } });
    for (const second of [other, { left: -1 }]) {
      expect(of(first, rule("margins-pravilnik-prilog", second))).toMatchObject({ known: { margins: false } });
      expect(of(rule("margins-pravilnik-prilog", second), first)).toMatchObject({ known: { margins: false } });
    }
  });

  it("distinguishes an explicit start rule, a descriptive label, and all pages", () => {
    expect(facultyPageFormat(read(rule("page-number-start-at-intro", true)))).toMatchObject({ numberStart: "intro", romanFront: false });
    expect(facultyPageFormat(read(rule("page-numbers", true, "Numeracija stranica (donji desni kut, od Uvoda)"))))
      .toMatchObject({ numberStart: "intro", numberPosition: "right" });
    expect(facultyPageFormat(read(rule("page-numbers", true, "Sve stranice se numeriraju"))))
      .toMatchObject({ numberStart: "all", known: { numbering: true } });
  });

  it("does not infer an introduction from generic, malformed or unverified rules", () => {
    expect(facultyPageFormat(read(rule("page-numbers", true), { ...sections, status: "unverified" },
      rule("section-surgery-rules", null), rule("page-number-start-at-intro", "false"), rule("margins", { left: -1 }))))
      .toMatchObject({ numberStart: "all", romanFront: false, known: { numbering: false, margins: false } });
    expect(facultyPageFormat({ kind: "unavailable" })).toBeNull();
  });
});
