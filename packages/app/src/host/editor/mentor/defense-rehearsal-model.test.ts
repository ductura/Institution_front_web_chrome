import { describe, expect, it } from "vitest";

import { clock, EMPTY_REHEARSAL, parseRehearsal, rehearsalQuestions } from "./defense-rehearsal-model";

describe("parseRehearsal", () => {
  it("gives the empty store for anything that is no store", () => {
    for (const bad of [null, undefined, 5, "x", [], [1]]) expect(parseRehearsal(bad)).toBe(EMPTY_REHEARSAL);
  });
  it("keeps strings, drops the rest of each entry and skips non-object entries", () => {
    expect(parseRehearsal({ a: { answer: "x", assumption: 3, extra: 1 }, b: null, c: "no" }))
      .toEqual({ a: { answer: "x", assumption: "", whatIf: "" } });
  });
  it("never cuts a text: an entry over the limit is skipped, one at the limit is kept whole", () => {
    expect(parseRehearsal({ a: { answer: "x".repeat(5001) }, b: { whatIf: "y".repeat(5000) } }))
      .toEqual({ b: { answer: "", assumption: "", whatIf: "y".repeat(5000) } });
  });
});

describe("parseRehearsal long keys", () => {
  it("keeps a long question under its full key", () => {
    const q = "x".repeat(1200);
    expect(parseRehearsal({ [q]: { answer: "a" } })[q]!.answer).toBe("a");
  });
});

describe("rehearsalQuestions and clock", () => {
  it("lists the work's question, one per hypothesis and the limits, without duplicates", () => {
    expect(rehearsalQuestions(" Q? ", ["H1"])).toHaveLength(3);
    expect(rehearsalQuestions("", [])).toHaveLength(1);
  });
  it("formats mm:ss", () => { expect(clock(65)).toBe("01:05"); expect(clock(0)).toBe("00:00"); });
});
