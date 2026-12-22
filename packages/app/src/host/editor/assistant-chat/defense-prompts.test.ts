import { describe, expect, it } from "vitest";

import { promptFor } from "./defense-prompts";

describe("promptFor (the sample's question by chapter name)", () => {
  it("matches words of the name regardless of case and diacritics", () => {
    expect(promptFor("Uvod")).toContain("Koji problem istražuješ");
    expect(promptFor("ZAKLJUČAK")).toContain("Vrati se na početno pitanje");
    expect(promptFor("Metodologija")).toContain("Koje su granice odabrane metode");
    expect(promptFor("Sažetak")).toContain("Sažmi istraživačko pitanje");
    expect(promptFor("Ograničenja istraživanja")).toContain("ostaje nepoznato");
  });

  it("gives the general question for an unknown or empty name", () => {
    expect(promptFor("Prilog A")).toContain("Što želiš dokazati");
    expect(promptFor(null)).toContain("Što želiš dokazati");
  });
});
