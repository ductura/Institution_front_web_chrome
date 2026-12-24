import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { COLUMN_HEADERS } from "./model";
import { merlinMessages as m } from "./messages.hr";

describe("N-18 messages", () => {
  it("keeps the prototype wording", () => {
    expect(m.title).toBe("Izvoz za Merlin");
    expect(m.loading).toBe("Učitavanje predaja…");
    expect(m.unavailable).toBe("Predaje trenutačno nije moguće učitati. Pokušajte ponovno.");
    expect(m.preparing).toBe("Paket se priprema. Možete napustiti stranicu; paket ostaje u pripremi.");
    expect(m.ready).toContain("za odabrani zadatak");
    expect(m.prepare).toBe("Pripremi paket za Merlin");
    expect(m.csv).toBe("Preuzmi samo popis");
  });
  it("has the eight CSV columns of the prototype", () => {
    expect(COLUMN_HEADERS).toEqual([
      "Prezime", "Ime", "Predano", "Vrijeme predaje", "Nakon roka", "Naziv datoteke u zipu", "Otisak PDF", "Otisak .docx",
    ]);
  });
  it("holds no forbidden term (Ductus PRODUCT §5)", () => {
    const strings = (value: unknown): string[] => typeof value === "string" ? [value]
      : typeof value === "function" ? [(value as (time: string, late: boolean) => string)("5. 11. 2026. u 10:30", true)]
        : Object.values(value as object).flatMap(strings);
    const all = strings(m);
    expect(all.length).toBeGreaterThan(40);
    for (const value of all) expect(findForbiddenTerms(value, "hr"), value).toEqual([]);
  });
});
