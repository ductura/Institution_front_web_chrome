// What each column shows, and the colours it shares with the replay. Invented figures only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { sessionRows } from "../n06/timeline-model";
import { columnsOf, daysBetween } from "./columns";
import { sentMarks } from "./useSent";
import type { SessionMix } from "./session-mix";

const span = (from: string, to: string) => ({ from: `2026-11-${from}:00.000Z`, to: `2026-11-${to}:00.000Z` });
const items = [span("02T10:00", "02T11:00"), span("03T10:00", "03T10:30"), span("04T10:00", "04T10:10")];
const rows = (words: readonly (number | null)[] | null) => sessionRows(items, [{ at: span("03T10:05", "03T10:05"), characters: 640, origin: "not_observed" }], words, [], [false, false, true]);
const mix = (added: Partial<SessionMix["added"]>, removed = 0): SessionMix => ({ added: { type: 0, replace: 0, suggestion: 0, paste: 0, other: 0, ...added }, removed, first: 0 });

it("draws the words by kind, and what the paragraphs do not hold as other input", () => {
  const { columns, by } = columnsOf(rows([100, 50, 10]), new Map([
    [`${items[0]!.from}#0`, mix({ type: 90, paste: 10 }, 8)], [`${items[1]!.from}#0`, mix({ type: 40 }, 2)], [`${items[2]!.from}#0`, mix({ type: 10 })],
  ]), []);
  expect(by).toBe("words");
  expect(columns.map((c) => c.parts)).toEqual([[{ kind: "type", words: 90 }, { kind: "paste", words: 10 }], [{ kind: "type", words: 40 }, { kind: "other", words: 10 }], [{ kind: "type", words: 10 }]]);
  expect(columns.map((c) => c.height)).toEqual([100, 50, 10]);
  expect(columns.map((c) => c.depth)).toEqual([100, 25, 0]);
});

it("states the server's words: parts that add up to more are brought down to it, and what was taken out is its own figure", () => {
  const mixes = new Map([[`${items[0]!.from}#0`, mix({ type: 70, replace: 21, paste: 20 }, 3)], [`${items[1]!.from}#0`, mix({ type: 5, paste: 1 }, 9)], [`${items[2]!.from}#0`, mix({ type: 4 }, 2)]]);
  const { columns } = columnsOf(rows([100, 1, 0]), mixes, [], [12, 0, null]);
  expect(columns.map((c) => c.parts!.reduce((n, p) => n + p.words, 0))).toEqual([100, 1, 0]);
  expect(columns[0]!.parts).toEqual([{ kind: "type", words: 63 }, { kind: "replace", words: 19 }, { kind: "paste", words: 18 }]);
  expect(columns.map((c) => c.height)).toEqual([100, 1, 0]);
  expect(columns.map((c) => c.removed)).toEqual([12, 0, 2]);
});

it("gives each of two sessions of the same minute its own words", () => {
  const twin = sessionRows([items[0]!, { ...items[0]! }], [], [3, 4], [], [false, false]);
  const { columns } = columnsOf(twin, new Map([[`${items[0]!.from}#0`, mix({ type: 3 })], [`${items[0]!.from}#1`, mix({ paste: 4 })]]), []);
  expect(columns.map((c) => c.parts![0]!.kind)).toEqual(["type", "paste"]);
});

it("names no kind before the record is read, and goes by minutes when a session has no words", () => {
  expect(columnsOf(rows([100, 50, 10]), null, []).columns.map((c) => c.parts)).toEqual([null, null, null]);
  const { columns, by } = columnsOf(rows([100, null, 10]), null, []);
  expect(by).toBe("minutes");
  expect(columns.map((c) => Math.round(c.height))).toEqual([100, 50, 17]);
});

it("puts what else happened in a session above its column", () => {
  const { columns } = columnsOf(rows(null), null, [{ kind: "import", at: items[1]!.from }, { kind: "ai-transfer", at: items[2]!.to }]);
  expect(columns.map((c) => c.events)).toEqual([[], ["import", "paste"], ["assistant", "restore"]]);
});

it("marks the session a version was sent from, the newest one as submitted", () => {
  const versions = [
    { kind: "submission", revision: 9, savedMinute: "2026-11-05T08:00:00.000Z" }, { kind: "checkpoint", revision: 5, savedMinute: items[1]!.to },
    { kind: "submission", revision: 4, savedMinute: items[0]!.to }, { kind: "submission", revision: 6, savedMinute: null },
  ] as const;
  const { columns } = columnsOf(rows(null), null, [], [], sentMarks(versions));
  expect(columns.map((c) => c.events)).toEqual([["review"], ["paste"], ["restore", "submitted"]]);
  // Sent before any recorded writing: no session to mark.
  expect(columnsOf(rows(null), null, [], [], [{ kind: "review", at: "2026-11-01T08:00:00.000Z" }]).columns.flatMap((c) => c.events)).toEqual(["paste", "restore"]);
});

it("uses the replay's own colours in both themes", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const replay = read("../n09/uzor/stil.ograden.css"), mine = read("./kinds.module.css");
  const values = (css: string, name: string) => [...css.matchAll(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "g"))].map((x) => x[1]);
  for (const [theirs, ours] of [["utip", "k-type"], ["izmj", "k-replace"], ["bris", "k-removed"], ["lijep", "k-paste"], ["prij", "k-suggestion"]] as const) {
    expect(values(mine, ours), ours).toHaveLength(2);
    expect(values(mine, ours), ours).toEqual(values(replay, theirs));
  }
});

describe("a break between two sessions", () => {
  it("counts whole days without writing in Zagreb time", () => {
    expect(daysBetween("2026-11-02T10:00:00Z", "2026-11-02T18:00:00Z")).toBe(0);
    expect(daysBetween("2026-11-02T10:00:00Z", "2026-11-03T09:00:00Z")).toBe(0);
    expect(daysBetween("2026-11-02T10:00:00Z", "2026-11-15T09:00:00Z")).toBe(12);
    // Just before and after midnight in Zagreb, winter time.
    expect(daysBetween("2026-11-02T22:30:00Z", "2026-11-02T23:30:00Z")).toBe(0);
    expect(daysBetween("2026-11-01T22:00:00Z", "2026-11-03T23:30:00Z")).toBe(2);
  });
});
