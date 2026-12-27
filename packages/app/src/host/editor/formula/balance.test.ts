// TEH-62: atoms and charge on the two sides of a chemical equation (textbook examples).
import { describe, expect, it } from "vitest";

import { balanceOf } from "./balance.ts";

describe("balanceOf", () => {
  it.each([
    "\\ce{2H2 + O2 -> 2H2O}",
    "\\ce{H2 + 1/2O2 -> H2O}",
    "\\ce{Na+ + Cl- -> NaCl(s) v}",
    "\\ce{Cu^2+ + 2e- -> Cu}",
    "\\ce{CaCO3 ->[\\Delta] CaO + CO2 ^}",
    "\\ce{CuSO4*5H2O <=> CuSO4 + 5H2O}",
    "\\ce{[Cu(NH3)4]^{2+} <-> Cu^{2+} + 4NH3}",
  ])("%s is equal on both sides", (tex) => {
    expect(balanceOf(tex)).toEqual([]);
  });

  it("names what differs, the charge last", () => {
    expect(balanceOf("\\ce{H2 + O2 -> H2O}")).toEqual([{ what: "O", left: 2, right: 1 }]);
    expect(balanceOf("\\ce{Fe^3+ -> Fe}")).toEqual([{ what: "", left: 3, right: 0 }]);
  });

  it.each(["\\ce{H2O}", "\\ce{A + B -> C}", "\\ce{^{14}C -> ^{14}N + e-}", "\\ce{A -> B -> C}", "\\ce{n H2O -> H2O}", "x = 2", "\\ce{H2O} + 1"])(
    "says nothing about %s", (tex) => { expect(balanceOf(tex)).toBeNull(); });
});
