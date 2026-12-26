import { describe, expect, it } from "vitest";

import { A, B, REPORT, TEXT } from "./fixture";
import { EVERYTHING, numbered, paragraphs, parts, shown, step } from "./model";

const { sources, places } = numbered(REPORT);

describe("numbered", () => {
  it("numbers sources by their part in the share and places by where they stand", () => {
    expect(sources.map(({ id, number, places: n, percent }) => [id, number, n, percent])).toEqual([[A, 1, 1, 37.5], [B, 2, 1, 0]]);
    expect(places.map(({ index, number }) => [index, number])).toEqual([[1, 1], [0, 2]]);
  });
  it("leaves out a place outside the text and a place of an unknown source", () => {
    const [good] = REPORT.matches;
    const report = { ...REPORT, matches: [{ ...good!, end: TEXT.length + 1 }, { ...good!, sourceId: "c".repeat(16) }, { ...good!, start: good!.end }] };
    expect(numbered(report).places).toEqual([]);
  });
});

describe("shown and step", () => {
  it("filters by kind, source and length", () => {
    expect(shown(places, { ...EVERYTHING, category: "uncited" })).toHaveLength(1);
    expect(shown(places, { ...EVERYTHING, sourceId: B }).map(({ index }) => index)).toEqual([0]);
    expect(shown(places, { ...EVERYTHING, minWords: 5 }).map(({ index }) => index)).toEqual([1]);
  });
  it("goes around the ends", () => {
    expect(step(places, null, 1)?.index).toBe(1);
    expect(step(places, null, -1)?.index).toBe(0);
    expect(step(places, 0, 1)?.index).toBe(1);
    expect(step([], 0, 1)).toBeNull();
  });
});

describe("paragraphs", () => {
  it("keeps every character of the work and marks the changed word apart", () => {
    const lines = paragraphs(REPORT, places, null);
    expect(lines.map((line) => line.map(({ text }) => text).join("")).join("\n")).toBe(TEXT);
    const marked = lines.flat().filter(({ place }) => place?.index === 1);
    expect(marked.map(({ text, same, first }) => [text, same, first])).toEqual([["Građani rjeđe ", true, true], ["koriste ", false, false], ["autobus jer kasni", true, false]]);
    expect(lines.at(-1)?.every(({ notCompared }) => notCompared)).toBe(true);
  });
  it("gives overlapping words to the chosen place, else to the longer one", () => {
    const long = places[0]!;
    const inside = { ...long, index: 7, number: 2, start: long.start + 2, end: long.start + 9, same: [] };
    const owners = (chosen: number | null) => [...new Set(paragraphs(REPORT, [long, inside], chosen).flat().flatMap(({ place }) => (place === null ? [] : [place.index])))];
    expect(owners(null)).toEqual([1]);
    expect(owners(7)).toEqual([1, 7]);
  });
});

it("parts cuts a passage and tolerates ranges outside it", () => {
  expect(parts("abcdef", [{ start: 12, end: 14 }, { start: 10, end: 13 }, { start: 15, end: 99 }], 10)).toEqual([
    { text: "abc", same: true }, { text: "d", same: true }, { text: "e", same: false }, { text: "f", same: true }]);
});
