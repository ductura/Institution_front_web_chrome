import { describe, expect, it } from "vitest";

import { imprintPage } from "./content.hr";
import { IMPRINT, IMPRINT_LABELS, IMPRINT_PENDING, imprintRows, type ImprintDetails } from "./imprint";

describe("PRAVO-IMPRESUM", () => {
  it("shows every company field, in order", () => {
    expect(IMPRINT_LABELS.map((l) => l.term)).toEqual([
      "Tvrtka",
      "Sjedište",
      "Sud i matični broj subjekta (MBS)",
      "OIB",
      "Temeljni kapital",
      "Uprava",
    ]);
  });

  it("shows the pending text for a field the owner has not entered, never an invented value", () => {
    const rows = imprintRows({ ...IMPRINT, company: null });
    expect(rows[0]).toEqual({ term: "Tvrtka", text: IMPRINT_PENDING });
  });

  it("shows an entered value as it is", () => {
    const details: ImprintDetails = { company: "Primjer d.o.o.", seat: null, register: null, oib: null, capital: null, management: null };
    expect(imprintRows(details)[0]).toEqual({ term: "Tvrtka", text: "Primjer d.o.o." });
    expect(imprintRows(details).slice(1).every((r) => r.text === IMPRINT_PENDING)).toBe(true);
  });

  it("the page lists the company details from the configuration", () => {
    const terms = imprintPage.sections[0]?.blocks[0];
    expect(terms?.kind).toBe("terms");
    expect(terms && terms.kind === "terms" ? terms.rows : []).toEqual(imprintRows());
  });
});
