// An invented report for the tests of this folder: one place with a changed word, one correctly cited, one overlap.
import type { SimilarityReport } from "../../../../../../src/client/work-similarity";

const FIRST = "Građani rjeđe koriste autobus jer kasni";
const SECOND = "Zasebna traka skraćuje put";
export const TEXT = `Uvod\n${FIRST}. Vlastita rečenica.\n${SECOND}.\nLiteratura\nBarišić, T. (2019).`;
const second = TEXT.indexOf(SECOND);
const first = TEXT.indexOf(FIRST);
const list = TEXT.indexOf("Literatura");
export const A = "a".repeat(16);
export const B = "b".repeat(16);

export const REPORT: SimilarityReport = {
  text: TEXT, percent: 37.5, matchedWords: 6, countedWords: 16, checkedAt: "2026-11-02T09:00:00.000Z",
  sources: [
    { id: B, title: "Gradska mobilnost", author: "Barišić, Tena", year: 2019, url: "ftp://izvori.example.invalid/mobilnost", words: 0, readAt: null },
    { id: A, title: "Zašto građani čekaju autobus", author: null, year: null, url: "https://vijesti.example.invalid/a", words: 6, readAt: "2026-11-01T09:00:00.000Z" },
  ],
  matches: [
    { sourceId: B, category: "correctly-cited", start: second, end: second + SECOND.length, same: [], words: 4, source: null, copy: null },
    {
      sourceId: A, category: "uncited", start: first, end: first + FIRST.length, words: 6,
      same: [{ start: first, end: first + 14 }, { start: first + 22, end: first + FIRST.length }],
      source: { before: "Ovako. ", text: "Građani rjeđe biraju autobus jer kasni", after: ".", same: [{ start: 0, end: 14 }, { start: 21, end: 38 }], page: null },
      copy: { part: "page", fragment: "ductura-n0" },
    },
  ],
  notCompared: [{ kind: "bibliography", start: list, end: TEXT.length }],
  internet: { passages: 9, notSearched: 2, pages: 31, wholeWeb: true },
};
