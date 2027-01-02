import { describe, expect, it } from "vitest";

import type { ChangeGroup, WordRows } from "../panel-model";
import { nearestStop, stripOf, passageAt, rowEvidence, rowLevels, wordStops } from "./session-panel";

describe("session replay words", () => {
  it("scales pasted words and preserves intermediate formatting stops", () => {
    const strip = stripOf([1, 2, 3, 4], new Map([[1, "type"], [2, "paste"]]), [16, 24, null, 39]);
    expect(strip.ticks).toEqual([0, 16, 24, 25, 40]);
    expect(strip.parts.map(part => part.width)).toEqual([16, 8, 16]);
    expect([0, 15, 23, 25, 40].map(value => nearestStop(strip.ticks, value))).toEqual([0, 1, 2, 3, 4]);
  });

  it("counts all words at a paste stop, counts extensions once, and leaves formatting to the change label", () => {
    const words: WordRows = {
      session: 2, total: 4, count: 3,
      rows: [[
        { first: 3, last: 6, text: "Prva", kind: "text" },
        { first: 9, last: 9, text: "druga", kind: "paste" },
        { first: 9, last: 9, text: "treća", kind: "paste" },
        { first: 10, last: 10, text: "trećaa", kind: "text", again: true },
      ]],
    };
    expect(wordStops([7, 8, 9, 10, 11], words)).toEqual([1, null, 3, 3, null]);
    expect(wordStops([3, 4], { session: 3, total: 0, count: 0, rows: [] })).toEqual([null, null]);
  });
});

describe("session replay passage", () => {
  const span = { first: 2, last: 6 };
  const changes = ["old", "", "first", "second", "third", ""].map((id) => ({ blockIds: id ? [id] : [] }));

  it("shows the first passage on entry and follows later passages and non-text stops", () => {
    expect([...passageAt(changes, span, null, null)]).toEqual(["first"]);
    expect([...passageAt(changes, span, 2, null)]).toEqual(["first"]);
    expect([...passageAt(changes, span, 4, null)]).toEqual(["second"]);
    expect([...passageAt(changes, span, 6, null)]).toEqual(["third"]);
  });

  it("keeps every block of a grouped edit reachable at its stop", () => {
    const group: ChangeGroup = { first: 4, last: 5, kind: "type", blockId: "third", session: 2, removed: "", inserted: "riječ" };
    expect([...passageAt(changes, span, 5, group)]).toEqual(["second", "third"]);
  });
});

describe("evidence of a session row", () => {
  const changes = [
    { index: 1, evidenceKind: "imported" }, { index: 2, evidenceKind: "observed" },
    { index: 3, evidenceKind: "observed" }, { index: 4, evidenceKind: undefined },
  ] as const;

  it("uses the recorded evidence of this row, including a group of like changes", () => {
    expect(rowEvidence(changes, { first: 1, last: 1 })).toBe("imported");
    expect(rowEvidence(changes, { first: 2, last: 2 })).toBe("observed");
    expect(rowEvidence(changes, { first: 2, last: 3 })).toBe("observed");
  });

  it("does not label mixed, unknown or incomplete rows", () => {
    expect(rowEvidence(changes, { first: 1, last: 2 })).toBeNull();
    expect(rowEvidence(changes, { first: 4, last: 4 })).toBeNull();
    expect(rowEvidence(changes, { first: 3, last: 4 })).toBeNull();
    expect(rowEvidence(changes.slice(0, 2), { first: 2, last: 3 })).toBeNull();
  });

  it("reports a row with a change whose level was never recorded", () => {
    expect(rowLevels(changes, { first: 2, last: 3 })).toBe("observed");
    expect(rowLevels(changes, { first: 1, last: 3 })).toEqual(["imported", "observed"]);
    expect(rowLevels(changes, { first: 3, last: 4 })).toEqual(["observed", undefined]);
    expect(rowLevels(changes, { first: 4, last: 4 })).toBeUndefined();
    expect(rowLevels(changes, { first: 5, last: 6 })).toBeNull();
  });
});
