// REPRODUKCIJA-IZGLED-2: the plain parts of the replay's look: the kinds of a change, the link to a change, the numbers in
// the comparison and the paper of the assignment's format rules. Invented filler text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";

import { changesBetween, numberHighlights } from "./compare-numbers";
import { changeLink } from "./copy-link";
import { replayEntry } from "./entry";
import { kindCounts, kindRuns, lookKindOf, lookKinds, LOOK_KINDS, type LookKind } from "./kinds";
import { kindMessages } from "./messages.hr";
import { paperFormatOf } from "./paper-format";

describe("the kinds of a change", () => {
  const kind = (change: object, removed: string, inserted: string) => lookKindOf({ source: "editor", ...change } as Parameters<typeof lookKindOf>[0], { removed, inserted });

  it("names a change by what it did, and an accepted suggestion or a restored version first", () => {
    expect(kind({}, "", "a")).toBe("type");
    expect(kind({}, "a", "b")).toBe("replace");
    expect(kind({}, "a", "")).toBe("delete");
    expect(kind({}, "", "")).toBe("format");
    expect(kind({ source: "paste" }, "a", "b")).toBe("paste");
    expect(kind({ studio: "insert" }, "", "b")).toBe("studio");
    expect(kind({ suggestion: {} }, "a", "b")).toBe("suggestion");
    expect(kind({ restore: {} }, "a", "b")).toBe("restore");
  });

  it("gives a new empty paragraph a kind of its own, and only a change that wrote nothing", () => {
    const changes = [1, 2, 3].map((index) => ({ index, source: "typed" })) as unknown as Parameters<typeof lookKinds>[0];
    const kinds = lookKinds(changes, new Map([[3, { removed: "", inserted: "a" }]]), new Set([2, 3]));
    expect([...kinds.values()]).toEqual(["format", "paragraph", "type"]);
    expect(kindCounts(kinds)).toEqual([{ kind: "type", count: 1 }, { kind: "paragraph", count: 1 }, { kind: "format", count: 1 }]);
  });

  it("has a word of its own for every kind, so a colour never stands alone", () => {
    const words = LOOK_KINDS.map((k) => kindMessages.title[k]);
    expect(new Set(words).size).toBe(LOOK_KINDS.length);
    expect(words.every((word) => word.trim() !== "")).toBe(true);
  });

  it("joins neighbours of one kind and counts them within a session", () => {
    const kinds = new Map<number, LookKind>([[1, "type"], [2, "type"], [3, "paste"], [4, "type"], [5, "delete"]]);
    expect(kindRuns(kinds)).toEqual([
      { first: 1, last: 2, kind: "type" }, { first: 3, last: 3, kind: "paste" }, { first: 4, last: 4, kind: "type" }, { first: 5, last: 5, kind: "delete" },
    ]);
    expect(kindCounts(kinds)).toEqual([{ kind: "type", count: 3 }, { kind: "delete", count: 1 }, { kind: "paste", count: 1 }]);
    expect(kindCounts(kinds, { first: 3, last: 4 })).toEqual([{ kind: "type", count: 1 }, { kind: "paste", count: 1 }]);
  });
});

describe("the link to a change", () => {
  const at = (search: string, pathname = "/nastavnik/rad/x/reprodukcija") => ({ origin: "https://primjer.test", pathname, search });

  it("is the open page's own route with the change's number", () => {
    expect(changeLink(at(""), 12)).toBe("https://primjer.test/nastavnik/rad/x/reprodukcija?promjena=12");
  });

  it("keeps the way back and the submitted version, and drops the old place", () => {
    const href = changeLink(at("?iz=receipt&promjena=3&predano=2", "/rad/x/reprodukcija"), 7);
    expect(href).toBe("https://primjer.test/rad/x/reprodukcija?iz=receipt&promjena=7&predano=2");
    expect(replayEntry(new URL(href).search, "/rad/x", "student")).toMatchObject({ from: "receipt", target: { kind: "step", index: 7 } });
  });

  it("copies nothing else of the address, and no hint that is unknown, repeated or malformed", () => {
    const plain = "https://primjer.test/nastavnik/rad/x/reprodukcija?promjena=1";
    for (const search of ["?token=tajna&sesija=2026-10-14T09:00:00.000Z", "?iz=https://drugdje.test", "?iz=toString", "?iz=review&iz=summary", "?predano=-1", "?predano=2&predano=3", "?predano=1%26x=2"]) {
      expect(changeLink(at(search), 1)).toBe(plain);
    }
  });
});

describe("the numbers in the comparison", () => {
  const change = (index: number, before: string | null, after: string | null) => ({ entry: "change", index, before, after }) as unknown as ParagraphHistoryEntry;
  const gap = (beforeIndex: number) => ({ entry: "gap", beforeIndex }) as unknown as ParagraphHistoryEntry;
  const history = [change(1, null, "Prva"), change(2, "Prva", "Prva riječ"), change(3, "Prva riječ", "riječ"), change(4, "riječ", "riječ 😀!")];

  it("says which change put a character in and which one took it out", () => {
    const by = changesBetween(history, 2, 4, "Prva riječ", "riječ 😀!")!;
    expect(by.removedBy).toEqual([3, 3, 3, 3, 3, 0, 0, 0, 0, 0]);
    // The emoji takes two units of the text, so both carry the number.
    expect(by.insertedBy).toEqual([0, 0, 0, 0, 0, 4, 4, 4, 4]);
  });

  it("gives no number when the record does not lead from one text to the other", () => {
    expect(changesBetween(history, 4, 2, "riječ 😀!", "Prva riječ")).toBeNull();
    expect(changesBetween(history, 2, 4, "Drugi tekst", "riječ 😀!")).toBeNull();
    expect(changesBetween([...history.slice(0, 2), gap(3), ...history.slice(2)], 2, 4, "Prva riječ", "riječ 😀!")).toBeNull();
  });

  it("cuts a marked range where the change behind it differs", () => {
    expect(numberHighlights([{ from: 0, to: 4, kind: "added" }], [2, 2, 0, 5], (n) => n)).toEqual([
      { from: 0, to: 3, kind: "added", change: 2 }, { from: 3, to: 4, kind: "added", change: 5 },
    ]);
    expect(numberHighlights([{ from: 0, to: 2, kind: "added" }], [2, 5], (n) => n, (n) => (n === 5 ? "paste" : undefined))).toEqual([
      { from: 0, to: 1, kind: "added", change: 2 }, { from: 1, to: 2, kind: "added", change: 5, tone: "paste" },
    ]);
    // Two keys of one group are one piece, under the number the list shows.
    expect(numberHighlights([{ from: 0, to: 2, kind: "added" }], [2, 3], () => 2)).toEqual([{ from: 0, to: 2, kind: "added", change: 2 }]);
  });
});

describe("the paper of the format rules", () => {
  it("takes the font, the size and the spacing only when all three are known", () => {
    expect(paperFormatOf({ font: "Times New Roman", size: 12, spacing: 1.5 })).toMatchObject({ size: "1rem" });
    expect(paperFormatOf({ font: "Times New Roman", size: 12, spacing: 1.5 })!.font).toContain("Times New Roman");
    expect(paperFormatOf({ font: "Times New Roman", size: 12, spacing: 1.5 })!.line).toBeGreaterThan(1.5);
    expect(paperFormatOf({ font: null, size: 12, spacing: 1.5 })).toBeNull();
    expect(paperFormatOf({ font: "Arial", size: null, spacing: 1.5 })).toBeNull();
    expect(paperFormatOf({ font: "Arial", size: 11, spacing: null })).toBeNull();
  });
});
