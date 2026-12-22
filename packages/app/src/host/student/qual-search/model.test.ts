import { describe, expect, it } from "vitest";

import { passageCount, searchByCode, type MaterialSegments } from "./model";

const seg = (id: string, codeId: string, paragraph: number, start: number, quote: string, memo: string | null = null) =>
  ({ id, codeId, paragraph, start, end: start + quote.length, quote, memo, createdOn: "2026-04-01" });
const MATS: MaterialSegments[] = [
  { materialId: "m1", title: "Prvi", segments: [seg("s2", "c1", 3, 0, "Kasnije"), seg("s1", "c1", 0, 5, "Rano"), seg("s3", "c2", 1, 0, "Drugi kod")] },
  { materialId: "m2", title: "Drugi", segments: [seg("s4", "c2", 0, 0, "Samo drugi kod")] },
  { materialId: "m3", title: "Treći", segments: [seg("s5", "c1", 2, 0, "Motivacija", "Važno")] },
];

describe("searchByCode", () => {
  it("keeps the materials' order and the passages' place, and drops materials without the code", () => {
    const hits = searchByCode(MATS, "c1");
    expect(hits.map((h) => h.materialId)).toEqual(["m1", "m3"]);
    expect(hits[0]?.segments.map((s) => s.id)).toEqual(["s1", "s2"]);
  });
  it("finds nothing for an empty or unknown code, never every passage", () => {
    expect(searchByCode(MATS, "")).toEqual([]);
    expect(searchByCode(MATS, "nepoznat")).toEqual([]);
  });
  it("narrows by text in the quote or the memo, ignoring case and blanks", () => {
    expect(searchByCode(MATS, "c1", "MOTIV").map((h) => h.materialId)).toEqual(["m3"]);
    expect(searchByCode(MATS, "c1", "važno").map((h) => h.materialId)).toEqual(["m3"]);
    expect(searchByCode(MATS, "c1", "   ")).toHaveLength(2);
    expect(searchByCode(MATS, "c1", "nema ga")).toEqual([]);
  });
  it("does not change its input", () => {
    const before = JSON.stringify(MATS);
    searchByCode(MATS, "c1");
    expect(JSON.stringify(MATS)).toBe(before);
  });
  it("counts the passages", () => {
    expect(passageCount(searchByCode(MATS, "c1"))).toBe(3);
    expect(passageCount([])).toBe(0);
  });
});
