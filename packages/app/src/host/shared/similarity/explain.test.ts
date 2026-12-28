import { describe, expect, it } from "vitest";

import { REPORT } from "./fixture";
import { changes, important, sourceRecord, wording } from "./explain";
import { numbered, type Place } from "./model";

const [uncited, cited] = numbered(REPORT).places as [Place, Place];

describe("wording and changes", () => {
  it("counts the same words and pairs the replaced ones", () => {
    expect(wording(REPORT.text, uncited)).toEqual({ same: 6, total: 7, ordered: true });
    expect(changes(REPORT.text, uncited)).toEqual([{ work: "koriste", source: "biraju" }]);
  });
  it("says nothing of changes without the passage of the source or when the same words cannot be paired", () => {
    expect(changes(REPORT.text, cited)).toBeNull();
    expect(wording(REPORT.text, cited)).toEqual({ same: 4, total: 4, ordered: false });
    expect(changes(REPORT.text, { ...uncited, source: { ...uncited.source!, same: [{ start: 0, end: 7 }] } })).toBeNull();
  });
  it("does not call a one-letter word beside a replaced one a change", () => {
    const text = "brzo i jeftino";
    const place: Place = { ...uncited, start: 0, end: text.length, same: [{ start: 0, end: 4 }],
      source: { before: "", after: "", page: null, text: "brzo i povoljno", same: [{ start: 0, end: 4 }] } };
    expect(changes(text, place)).toEqual([{ work: "jeftino", source: "povoljno" }]);
  });
});

describe("important", () => {
  const place = (index: number, start: number, words: number, category: Place["category"] = "uncited"): Place =>
    ({ ...uncited, index, start, end: start + 10, words, category });
  it("takes the longest first, without a citation before with one, one part of the work once and never a correct citation", () => {
    const all = [place(0, 0, 10, "cited-without-quotes"), place(1, 20, 9), place(2, 25, 8), place(3, 40, 30, "correctly-cited"), place(4, 60, 4)];
    expect(important(all).map(({ index }) => index)).toEqual([1, 0, 4]);
    expect(important(all, 1)).toHaveLength(1);
  });
});

describe("sourceRecord", () => {
  const source = { title: "Gradska mobilnost", author: "Barišić, Tena", year: 2019, url: "https://izvori.example.invalid/m" };
  it("holds only the known facts", () => {
    expect(sourceRecord(source, "2. 11. 2026.")).toBe("Barišić, Tena (2019). Gradska mobilnost. https://izvori.example.invalid/m (pristupljeno 2. 11. 2026.)");
    expect(sourceRecord({ ...source, author: null, year: null }, "d")).toBe("Gradska mobilnost. https://izvori.example.invalid/m (pristupljeno d)");
  });
  it("is not made for a source without a web address", () => {
    expect(sourceRecord({ ...source, url: null }, "d")).toBeNull();
    expect(sourceRecord({ ...source, url: "ftp://izvori.example.invalid/m" }, "d")).toBeNull();
  });
});
