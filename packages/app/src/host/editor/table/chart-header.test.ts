import { describe, expect, it } from "vitest";

import { firstRowIsHeader } from "./chart-header";

describe("firstRowIsHeader", () => {
  it("takes a row of text above numbers as the header", () => {
    expect(firstRowIsHeader([["Mjesec", "Masa kg"], ["Siječanj", "12,50"], ["Veljača", "14,25"]])).toBe(true);
  });

  it("keeps a first row of numbers as data", () => {
    expect(firstRowIsHeader([["Siječanj", "12,50"], ["Veljača", "14,25"]])).toBe(false);
    expect(firstRowIsHeader([["Mjesec", "2024"], ["Siječanj", "12,50"]])).toBe(false);
  });

  it("does not guess without numbers below or above an empty cell", () => {
    expect(firstRowIsHeader([["Grad", "Opis"], ["Split", "more"]])).toBe(false);
    expect(firstRowIsHeader([["Mjesec", ""], ["Siječanj", "12,50"]])).toBe(false);
    expect(firstRowIsHeader([["Mjesec", "Masa kg"]])).toBe(false);
  });
});
