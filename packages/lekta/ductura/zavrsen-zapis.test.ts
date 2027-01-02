// Izmisljeni zapisi (nikad stvarni studentski radovi).
import { describe, expect, it } from "vitest";
import { extractReferences } from "../src/citations/author-year.ts";

const zapisi = (...redci: string[]) =>
  extractReferences([{ index: 1, text: "Literatura", headingLevel: 1 }, ...redci.map((text, i) => ({ index: i + 2, text }))], "hr").entries
    .map((e: { text: string }) => e.text);

describe("kraj zapisa pred podnaslovom popisa (prilagodba author-year.ts)", () => {
  // Podnaslov vrste izvora vrijedi samo iza zavrsenog zapisa; inace je prelomljen redak istog zapisa.
  it.each([
    ["tocka", "Horvat, A. (2011). Izmisljeni naslov.", true],
    ["zagrada", "Horvat, A. Izmisljeni naslov (2011)", true],
    ["uglata zagrada i razmaci", "Horvat, A. (2011). Izmisljeni naslov [online]  ", true],
    ["adresa", "Horvat, A. (2011). Izmisljeni naslov, https://primjer.test/clanak", true],
    ["adresa u zagradi bez zatvaranja", "Horvat, A. (2011). Izmisljeni naslov <http://primjer.test/a", true],
    ["rijec iza adrese", "Horvat, A. (2011). Izmisljeni naslov https://primjer.test/clanak s portala", false],
    ["prazna adresa", "Horvat, A. (2011). Izmisljeni naslov http://", false],
    ["bez zavrsetka", "Horvat, A. (2011). Izmisljeni naslov s portala", false],
  ])("%s", (_opis, zapis, zavrsen) => {
    const ostaje = zapisi(zapis, "Pravni akti").some((t) => t.includes("Pravni akti"));
    expect(ostaje).toBe(!zavrsen);
  });

  it("dug niz nedovrsenih adresa ne usporava citanje literature", () => {
    const t = performance.now();
    zapisi(`Horvat, A. (2011). Izmisljeni naslov ${"http://".repeat(25_000)} x`, "Pravni akti");
    expect(performance.now() - t).toBeLessThan(2000);
  });
});
