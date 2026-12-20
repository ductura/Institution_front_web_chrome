import { describe, expect, it } from "vitest";

import { dayBars, largestListed, manuscriptCounts, wordsOf } from "./facts-model";

describe("facts column rules (PRIKAZ-RADA-WEB)", () => {
  it("sums the minutes of the sessions per Zagreb day, oldest first, scaled to the longest day", () => {
    const bars = dayBars([
      { from: "2026-11-20T17:00:00Z", to: "2026-11-20T17:30:00Z" },
      { from: "2026-11-21T09:00:00Z", to: "2026-11-21T10:00:00Z" },
      { from: "2026-11-20T19:00:00Z", to: "2026-11-20T19:30:00Z" },
    ]);
    expect(bars).toEqual([
      { day: "20. 11.", minutes: 60, level: 10 },
      { day: "21. 11.", minutes: 60, level: 10 },
    ]);
  });

  it("counts a session after 23:00 UTC on the next Zagreb day and keeps only the last days", () => {
    expect(dayBars([{ from: "2026-11-20T23:30:00Z", to: "2026-11-20T23:45:00Z" }])[0]?.day).toBe("21. 11.");
    const many = Array.from({ length: 9 }, (_, i) => ({ from: `2026-11-1${i}T08:00:00Z`, to: `2026-11-1${i}T08:10:00Z` }));
    expect(dayBars(many).map((b) => b.day)).toEqual(["12. 11.", "13. 11.", "14. 11.", "15. 11.", "16. 11.", "17. 11.", "18. 11."]);
  });

  it("drops a span that is not a time or ends before it starts", () => {
    expect(dayBars([{ from: "x", to: "y" }, { from: "2026-11-20T10:00:00Z", to: "2026-11-20T09:00:00Z" }])).toEqual([]);
  });

  it("gives the largest listed paste, or null when none is listed", () => {
    const at = { from: "2026-11-20T10:00:00Z", to: "2026-11-20T10:00:00Z" };
    const pastes = (sizes: number[]) => ({ evidenceKind: "observed" as const, listedAboveCharacters: 300, smallerCount: 2,
      listed: sizes.map((characters) => ({ at, characters, origin: "not_observed" as const })) });
    expect(largestListed(pastes([420, 1200, 380]))).toBe(1200);
    expect(largestListed(pastes([]))).toBeNull();
  });

  it("counts words, not punctuation or spaces", () => {
    expect(wordsOf(["Kompostiranje u gradu: 3 primjera.", "", "  — čak i  zimi "])).toBe(8);
  });

  it("counts a bibliography like the student status bar without changing version comparisons", () => {
    const blocks = [
      { heading: true, text: "Popis literature" },
      { heading: false, text: "Harper & Row." },
      { heading: false, text: "Acta Politica 49(3): 349–367." },
      { heading: false, text: "  \t " },
    ];
    expect(manuscriptCounts(blocks)).toEqual({ words: 9, paragraphWords: 8 });
  });

  it("keeps block boundaries and ignores empty blocks", () => {
    expect(manuscriptCounts([])).toEqual({ words: 0, paragraphWords: 0 });
    expect(manuscriptCounts([{ heading: true, text: "Uvod" }, { heading: false, text: "Tlo" }]))
      .toEqual({ words: 2, paragraphWords: 1 });
  });
});
