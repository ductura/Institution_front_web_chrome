import { describe, expect, it } from "vitest";

import { interviewSuggestEn } from "../../../i18n/messages.en";
import { interviewSuggestHr } from "./suggest-messages";
import { SUGGESTION_MAX_CHARS, draftError, draftsOf, suggestFailure } from "./suggest-model";

describe("draftsOf", () => {
  it("numbers the questions and drops blank ones", () => {
    expect(draftsOf(["A?", "  ", "B?"])).toEqual([{ id: 0, text: "A?" }, { id: 1, text: "B?" }]);
  });
});

describe("draftError", () => {
  it("refuses an empty or blank text and a text over the limit, in code points", () => {
    expect(draftError("   ", interviewSuggestHr)).toBe(interviewSuggestHr.empty);
    expect(draftError("a".repeat(SUGGESTION_MAX_CHARS + 1), interviewSuggestHr)).toBe(interviewSuggestHr.tooLong);
    expect(draftError("😀".repeat(SUGGESTION_MAX_CHARS), interviewSuggestHr)).toBeNull();
    expect(draftError("Zašto ta metoda?", interviewSuggestHr)).toBeNull();
  });
});

describe("suggestFailure", () => {
  it("says nothing for a signed-out teacher and a closed text for each other answer", () => {
    expect(suggestFailure({ kind: "signedOut" }, interviewSuggestHr)).toBeNull();
    expect(suggestFailure({ kind: "conflict" }, interviewSuggestHr)).toBe(interviewSuggestHr.conflict);
    expect(suggestFailure({ kind: "notFound" }, interviewSuggestHr)).toBe(interviewSuggestHr.notFound);
    expect(suggestFailure({ kind: "rejected" }, interviewSuggestHr)).toBe(interviewSuggestHr.rejected);
    expect(suggestFailure({ kind: "unavailable" }, interviewSuggestHr)).toBe(interviewSuggestHr.failed);
  });
});

describe("the texts", () => {
  it("English has every Croatian key", () => {
    expect(Object.keys(interviewSuggestEn).sort()).toEqual(Object.keys(interviewSuggestHr).sort());
  });
  it("both languages mark the suggestion as the Assistant's and as unreliable", () => {
    expect(interviewSuggestHr.tag).toMatch(/AI/);
    expect(interviewSuggestHr.unreliable).toMatch(/nepouzdan/);
    expect(interviewSuggestEn.tag).toMatch(/AI/);
    expect(interviewSuggestEn.unreliable).toMatch(/unreliable/);
  });
  it("neither language speaks of points, grades, rank or authorship", () => {
    const all = JSON.stringify([interviewSuggestHr, interviewSuggestEn, interviewSuggestHr.revision(1), interviewSuggestEn.revision(1)]).toLowerCase();
    for (const word of ["bod", "ocjen", "rang", "autor", "podrijetl", "plagij", "score", "grade", "rank", "author", "origin"]) {
      expect(all, word).not.toContain(word);
    }
  });
});
