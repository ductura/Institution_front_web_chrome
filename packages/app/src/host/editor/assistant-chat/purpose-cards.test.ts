import { describe, expect, it } from "vitest";

import { purposeCards, purposeReasonsOf } from "./assistant-chat";

describe("purposeCards (ED-D-SVRHE-PREKIDACI, prototype assist.js btn)", () => {
  it("puts allowed purposes in the prototype's order, the one that cannot be asked yet last", () => {
    const { on, off } = purposeCards(["formatting", "transcription", "proofreading"], {});
    expect(on).toEqual([
      { key: "proofreading", askable: true },
      { key: "formatting", askable: true },
      { key: "transcription", askable: false },
    ]);
    expect(off.map((c) => c.key)).toEqual(["translation", "literature_search"]);
  });

  it("gives a purpose that is not allowed the teacher's reason, trimmed, and none when it is blank", () => {
    const { off } = purposeCards(["proofreading"], { translation: "  Prevodite sami.  ", transcription: "   ", proofreading: "ne prikazuje se" });
    expect(off).toEqual([
      { key: "translation", askable: false, why: "Prevodite sami." },
      { key: "literature_search", askable: false },
      { key: "formatting", askable: false },
      { key: "transcription", askable: false },
    ]);
  });

  it("lists every purpose as not allowed when the assignment allows none", () => {
    const { on, off } = purposeCards([], {});
    expect(on).toEqual([]);
    expect(off).toHaveLength(5);
  });
});

describe("purposeReasonsOf", () => {
  it("reads only string reasons", () => {
    expect(purposeReasonsOf({ aiPurposeReasons: { translation: "Prevodite sami.", formatting: 3 } })).toEqual({ translation: "Prevodite sami." });
  });

  it("is empty without a view, without the field or with a malformed one", () => {
    expect(purposeReasonsOf(null)).toEqual({});
    expect(purposeReasonsOf({ aiPurposes: [] })).toEqual({});
    expect(purposeReasonsOf({ aiPurposeReasons: null })).toEqual({});
    expect(purposeReasonsOf({ aiPurposeReasons: "x" })).toEqual({});
  });
});
