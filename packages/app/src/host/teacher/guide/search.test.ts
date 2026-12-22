import { describe, expect, it } from "vitest";

import { fold, guideAnchor, MAX_QUERY_LENGTH, queryWords, searchGuide } from "./search";
import { teacherGuideHr } from "./messages.hr";

describe("NTE-UPU-1: search in the teacher's guide", () => {
  it("folds case and Croatian diacritics", () => {
    expect(fold("Što je NOVO, čuđenje žaljenje ćup")).toBe("sto je novo, cudenje zaljenje cup");
  });

  it("finds a section without typing diacritics, and links to its anchor", () => {
    const hits = searchGuide(teacherGuideHr, "produljenje roka");
    expect(hits[0]?.sectionId).toBe("produljenje");
    expect(hits[0]?.anchor).toBe(guideAnchor("zadatak", "produljenje"));
    expect(searchGuide(teacherGuideHr, "PRODULJENJE")[0]?.sectionId).toBe("produljenje");
    expect(searchGuide(teacherGuideHr, "izjava")).not.toHaveLength(0);
  });

  it("needs every word, and ranks a title match above a step match", () => {
    expect(searchGuide(teacherGuideHr, "produljenje nepostojecarijec")).toEqual([]);
    const hits = searchGuide(teacherGuideHr, "komentari");
    expect(hits[0]?.sectionId).toBe("komentari");
    expect(hits.map((h) => h.score)).toEqual([...hits.map((h) => h.score)].sort((a, b) => b - a));
  });

  it("returns nothing for an empty, blank or symbol-only query", () => {
    for (const q of ["", "   ", "…?!", "\u0000"]) expect(searchGuide(teacherGuideHr, q)).toEqual([]);
  });

  it("cuts a very long query and takes unique words", () => {
    expect(queryWords("rok rok ROK")).toEqual(["rok"]);
    expect(queryWords("a".repeat(MAX_QUERY_LENGTH * 3)).join("").length).toBe(MAX_QUERY_LENGTH);
  });

  it("gives the line that holds the word as the snippet", () => {
    const hit = searchGuide(teacherGuideHr, "Merlin")[0];
    expect(hit?.snippet).toContain("Merlin");
  });

  it("does not match text that is not in the guide", () => {
    expect(searchGuide(teacherGuideHr, "ocjenjivanje bodova studenata xyz")).toEqual([]);
  });
});
