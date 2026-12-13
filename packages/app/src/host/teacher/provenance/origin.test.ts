import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import type { OriginComposition } from "./origin";
import { originText } from "./origin-messages.hr";
import { percentHr, rhythmCell, shareOfBasis, shareRows, teacherShareRows, unknownLine } from "./origin-model";

// Moved from the removed teacher/origin-map (PIL-P1-PODUDARANJE-KARTA): the captions and rows that the student's
// "Podrijetlo teksta" and N-10 read from here. Invented work; no real person or text.
const COMPOSITION: OriginComposition = {
  totalCodePoints: 1000,
  rhythmRecorded: true,
  shares: [
    { kind: "typed", codePoints: 620, percent: 62 },
    { kind: "assistant_inserted", codePoints: 100, percent: 10 },
    { kind: "assistant_match", codePoints: 40, percent: 4 },
    { kind: "imported_file", codePoints: 120, percent: 12 },
    { kind: "pasted_known", codePoints: 90, percent: 9 },
    { kind: "pasted_unknown", codePoints: 30, percent: 3 },
  ],
  segments: [
    { id: "s1", text: "Izmišljeni uvodni odlomak.", kind: "typed", at: "2026-11-18T09:00:00.000Z", gapsMs: [180, 220, 140] },
    { id: "s2", text: "Izmišljeni zalijepljeni odlomak.", kind: "pasted_unknown", at: "2026-11-18T09:20:00.000Z" },
  ],
};

describe("WEB-0911 origin composition", () => {
  it("names every share by the closed list with its percent", () => {
    expect(shareRows(COMPOSITION).map((r) => r.label)).toEqual([
      "Tipkano u Ducturi, 62 %",
      "Umetnuto iz pomoćnika, 10 %",
      "Podudara se s odgovorom pomoćnika, 4 %",
      "Uvezeno iz datoteke, 12 %",
      "Zalijepljeno, podrijetlo poznato, 9 %",
      "Zalijepljeno, podrijetlo nepoznato, 3 %",
    ]);
    expect(unknownLine(COMPOSITION)).toBe("3 % nepoznato podrijetlo");
  });

  it("leaves out a kind without text and names a share below one percent", () => {
    const shares = COMPOSITION.shares.map((s) => (s.kind === "assistant_match" ? { ...s, codePoints: 0, percent: 0 } : s.kind === "pasted_unknown" ? { ...s, percent: 0 } : s));
    const rows = shareRows({ ...COMPOSITION, shares });
    expect(rows.some((r) => r.kind === "assistant_match")).toBe(false);
    expect(rows.at(-1)?.label).toBe("Zalijepljeno, podrijetlo nepoznato, manje od 1 %");
  });

  it("NF-NAS-6B: gives the teacher every share with the server's basis in words, the student rows unchanged, and no total", () => {
    expect(teacherShareRows(COMPOSITION).map((r) => r.label)).toEqual([
      "Tipkano u Ducturi, 62 % svih zabilježenih unosa u radu",
      "Umetnuto iz pomoćnika, 10 % svih zabilježenih unosa u radu",
      "Podudara se s odgovorom pomoćnika, 4 % svih zabilježenih unosa u radu",
      "Uvezeno iz datoteke, 12 % svih zabilježenih unosa u radu",
      "Zalijepljeno, podrijetlo poznato, 9 % svih zabilježenih unosa u radu",
      "Zalijepljeno, podrijetlo nepoznato, 3 % svih zabilježenih unosa u radu",
    ]);
    expect(shareOfBasis({ percent: 0, codePoints: 3 })).toBe("manje od 1 % svih zabilježenih unosa u radu");
    expect(shareRows(COMPOSITION)[0]?.label).toBe("Tipkano u Ducturi, 62 %");
    expect(teacherShareRows(COMPOSITION).map((r) => r.label).join(" ")).not.toMatch(/ukupno|vjerojatn|autor|verzij/i);
  });

  it("NF-NAS-6B: adds the counts of the share and of the basis when the server sends them", () => {
    const basis = { characters: 6900, changes: 41 };
    expect(shareOfBasis({ percent: 18, codePoints: 1240 }, basis)).toBe("18 % svih zabilježenih unosa u radu, 1\u00a0240 od 6\u00a0900 znakova");
    expect(shareOfBasis({ percent: 18.4, codePoints: 1270 }, basis)).toBe("18,4 % svih zabilježenih unosa u radu, 1\u00a0270 od 6\u00a0900 znakova");
    expect(shareOfBasis({ percent: 50, codePoints: 1 }, { characters: 2, changes: 1 })).toBe("50 % svih zabilježenih unosa u radu, 1 od 2 znaka");
    expect(shareOfBasis({ percent: 0, codePoints: 1 }, { characters: 2001, changes: 9 })).toBe("manje od 1 % svih zabilježenih unosa u radu, 1 od 2\u00a0001 znaka");
    const counted = { ...COMPOSITION, basis: { characters: 1000, changes: 20 } };
    expect(teacherShareRows(counted)[0]?.label).toBe("Tipkano u Ducturi, 62 % svih zabilježenih unosa u radu, 620 od 1\u00a0000 znakova");
    expect(percentHr(0, 0)).toBe("0 %");
    expect(percentHr(12.25, 0)).toBe("12,3 %");
  });

  it("shows the rhythm only as gaps of the segment and only while it is recorded", () => {
    expect(rhythmCell(COMPOSITION, COMPOSITION.segments[0]!)).toBe("180 220 140");
    expect(rhythmCell(COMPOSITION, COMPOSITION.segments[1]!)).toBe(originText.rhythmNone);
    expect(rhythmCell({ ...COMPOSITION, rhythmRecorded: false, segments: [] }, COMPOSITION.segments[0]!)).toBeNull();
  });

  it("holds no forbidden term (PRODUCT §5)", () => {
    for (const value of Object.values(originText)) {
      expect(findForbiddenTerms(typeof value === "string" ? value : value("1", "2", "znaka"), "hr")).toEqual([]);
    }
  });
});
