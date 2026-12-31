import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { formatCitation, formatFromSpec, type CitationInput, type CitationSpec } from "../../../../../lekta/ductura/stilovi.mjs";
import { FACULTY_STYLES, facultyStylesFor, formatFacultyCitation } from "./faculty-styles";

const root = new URL("../../../../../../", import.meta.url);
const original = (id: string): CitationSpec =>
  JSON.parse(readFileSync(new URL(`packages/lekta/data/tools/citation-specs/verified/${id}.json`, root), "utf8"));

// Invented works; every field is filled, so a template that lost a placeholder prints something else.
const full: Omit<CitationInput, "type"> = {
  authors: "Primjerić, Ana Marija; Uzorak, Ivo; Proba, Luka; Ogled, Iva",
  title: "Izmišljeni naslov rada",
  container: "Ogledni zbornik",
  editor: "I. Urednik",
  year: "2021",
  publisher: "Ogledna naklada",
  place: "Zagreb",
  volume: "12",
  issue: "3",
  pages: "45-67",
  url: "https://primjer.invalid/rad",
  doi: "10.1234/primjer",
  accessed: "2. 7. 2026.",
  published: "3. 5. 2019.",
  institution: "Ogledno sveučilište",
  workKind: "diplomski rad",
};
const TYPES = ["knjiga", "poglavlje", "clanak", "mrezni", "zavrsni", "propis"] as const;
const inputs: CitationInput[] = TYPES.flatMap((type) => [
  { ...full, type },
  { ...full, type, authors: "Primjerić, Ana" },
  { ...full, type, authors: "" },
  { type, title: full.title },
]);

describe("faculty citation styles (ED-FAK-02)", () => {
  it("the data file is what the pinned Lekta gives", () => {
    execFileSync("node", [fileURLToPath(new URL("scripts/stilovi-lekta/convert.mjs", root)), "--provjeri"], { stdio: "pipe" });
  });

  it.each(FACULTY_STYLES.filter((style) => style.outcome === "custom-spec"))(
    "$id prints what its full record prints in Lekta",
    (style) => {
      const spec = original(style.id);
      for (const input of inputs) expect(formatFacultyCitation(style, input)).toEqual(formatFromSpec(spec, input));
    },
  );

  it.each(FACULTY_STYLES.filter((style) => style.outcome === "style-pin"))(
    "$id is printed by its general style",
    (style) => {
      if (style.outcome !== "style-pin") return;
      const printed = formatFacultyCitation(style, inputs[0]!);
      expect(printed).toEqual(formatCitation(inputs[0]!, style.family));
      expect(printed.citation).toContain(full.title);
    },
  );

  it("a style of one department does not hold for the whole university", () => {
    const scoped = FACULTY_STYLES.filter((style) => style.scopeProgramContains !== undefined);
    expect(scoped.length).toBeGreaterThan(0);
    for (const style of scoped) {
      const holds = (program?: string) => facultyStylesFor(style.facultyId, program).includes(style);
      expect(holds()).toBe(false);
      expect(holds("Izmišljeni studij")).toBe(false);
      expect(holds(`Studij: ${style.scopeProgramContains!.toLocaleUpperCase("hr")}`)).toBe(true);
    }
  });

  it("an institution without a checked record has no style", () => {
    expect(facultyStylesFor("izmisljeni-fakultet")).toEqual([]);
  });
});
