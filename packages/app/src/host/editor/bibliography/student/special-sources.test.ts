import { describe, expect, it } from "vitest";

import fpzg from "../../../../../../lekta/data/tools/citation-specs/verified/fpzg.json";
import pravo from "../../../../../../lekta/data/tools/citation-specs/verified/pravo.json";
import { formatSpecialSource, type SpecialSource } from "./special-sources";

// Invented records.
describe("formatSpecialSource", () => {
  it("renders legislation by the faculty's rule", () => {
    const law = { type: "legislation", title: "Zakon o oglednim primjerima", gazette: "Narodne novine", gazetteIssue: "1/2001" } as const;
    expect(formatSpecialSource(pravo, law)?.citation).toBe("Zakon o oglednim primjerima, Narodne novine, br. 1/2001.");
  });

  it("renders a thesis and names what the faculty still asks for", () => {
    const thesis: SpecialSource = { type: "thesis", title: "Ogledni rad", authors: ["Primjerić, Iva"], year: 2012 };
    const out = formatSpecialSource(fpzg, thesis);
    expect(out?.citation).toContain("Primjerić, Iva");
    expect(out?.citation).toContain("Ogledni rad");
    expect(out?.missing.length).toBeGreaterThan(0);
  });

  it("gives nothing for a faculty with no rule for the type", () => {
    expect(formatSpecialSource({ facultyId: "none", sourceTypes: [] }, { type: "legislation", title: "Zakon" })).toBeNull();
  });
});
