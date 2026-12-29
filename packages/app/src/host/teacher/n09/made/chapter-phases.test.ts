import { expect, it } from "vitest";
import { chapterPhases } from "./chapter-phases";

const span = (number: number, first: number, last: number) => ({
  number, first, last, startedAt: "2026-10-31T22:59:00Z", endedAt: "2026-11-01T00:01:00Z",
});
const spans = [span(1, 1, 4), span(3, 5, 6)];
const kinds = new Map([1, 2, 3, 4, 5, 6].map(step => [step, "type"] as const));
const row = { chapter: { kind: "chapter", label: "Isti naslov", steps: [1, 2, 3, 4, 5, 6],
  stretches: [{ first: 1, last: 4, kind: "type" }, { first: 5, last: 6, kind: "type" }] } } as const;

it("splits equal kinds by session and omits shared steps even for identical titles", () => {
  const other = { chapter: { ...row.chapter, steps: [2, 3], stretches: [{ first: 2, last: 3, kind: "type" }] } } as const;
  const rows = [row, other];
  expect(chapterPhases(row, rows, { spans, kinds })).toEqual([
    { first: 1, last: 1, session: 1, kind: "type" },
    { first: 4, last: 4, session: 1, kind: "type" },
    { first: 5, last: 6, session: 3, kind: "type" },
  ]);
  expect(chapterPhases(other, rows, { spans, kinds })).toEqual([]);
});

it("never treats a fallback kind, absent session or aggregate row as a milestone", () => {
  const missing = new Map(kinds);
  missing.delete(2);
  expect(chapterPhases(row, [row], { spans: [spans[0]!], kinds: missing })).toEqual([
    { first: 1, last: 1, session: 1, kind: "type" }, { first: 3, last: 4, session: 1, kind: "type" },
  ]);
  expect(chapterPhases(row, [row], { spans: [], kinds })).toEqual([]);
  expect(chapterPhases(row, [row], { spans: [span(1, 1, 4), span(2, 4, 6)], kinds })).toEqual([]);
  for (const kind of ["before", "gone"] as const) {
    const group = { chapter: { ...row.chapter, kind } };
    expect(chapterPhases(group, [group], { spans, kinds })).toEqual([]);
  }
});
