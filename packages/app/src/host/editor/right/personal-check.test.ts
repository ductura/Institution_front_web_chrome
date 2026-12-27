import { describe, expect, it } from "vitest";

import { personalHits } from "./personal-check";

describe("ED-NOV-04: local hints in invented text", () => {
  it("returns only kinds and UTF-16 offsets of the values in reading order", () => {
    const text = "🎓 Ime i prezime: Ena Ogledna, OIB: 12345678901, 29. 2. 2024., Adresa: Ulica Oglednih oblaka 7, ena@example.invalid, 091 000 0000.";
    const expected = [
      { kind: "name", offset: text.indexOf("Ena") },
      { kind: "oib", offset: text.indexOf("1234") },
      { kind: "date", offset: text.indexOf("29.") },
      { kind: "address", offset: text.indexOf("Ulica") },
      { kind: "email", offset: text.indexOf("ena@") },
      { kind: "phone", offset: text.indexOf("091") },
    ];
    expect(personalHits(text)).toEqual(expected);
    expect(personalHits(text)).toEqual(expected);
  });

  it.each([
    ["Čitateljica, studentica: Živa Ogledna", "name", "Živa"],
    ["Ime: Šime", "name", "Šime"],
    ["Rođenje 29.2.2000.", "date", "29."],
    ["Trg Oglednih oblaka 8b", "address", "Trg"],
    ["Adresa stanovanja: Ogledna 42", "address", "Ogledna"],
    ["Oglednička 33", "address", "Oglednička"],
    ["Zamišljena ulica 8", "address", "Zamišljena"],
    ["Broj 00000000000", "oib", "000"],
    ["12345678901@example.invalid", "email", "1234"],
    ["(ena.test+rad@demo.example.invalid)", "email", "ena"],
    ["Tel. +385 1 000 0000", "phone", "+385"],
    ["Mob. 00385 91 000 0000", "phone", "00385"],
    ["01/000-0000", "phone", "01"],
  ])("recognises one value in %s", (text, kind, value) => {
    expect(personalHits(text)).toEqual([{ kind, offset: text.indexOf(value) }]);
  });

  it.each([
    "Godina 2026, Hrvatska 2024. Put u grad 2024. Stranica 345.",
    "31. 4. 2024. 29.2.1900. 00.1.2025. 1.13.2000.",
    "A12345678901 B12345678901C 123456789012 1234567890 091-123",
    "Ime:\nPrva rečenica. Studentica je pročitala knjigu. Ena Ogledna.",
    "Ogledna ulica bez broja. x..y@example.invalid, primjer@domena.",
  ])("ignores %s", (text) => {
    expect(personalHits(text)).toEqual([]);
  });

  it("scans long unbroken input without losing the last repeated value", () => {
    const prefix = "a".repeat(300_000) + "@ " + "1".repeat(300_000) + " ";
    const value = "ena@example.invalid";
    expect(personalHits(prefix + value + " " + value)).toEqual([
      { kind: "email", offset: prefix.length },
      { kind: "email", offset: prefix.length + value.length + 1 },
    ]);
  });
});
