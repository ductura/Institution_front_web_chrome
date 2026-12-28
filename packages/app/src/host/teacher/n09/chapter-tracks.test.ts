// R-7, R-44, R-116: which changes, sessions and how much of the text belong to a chapter. Every text is invented.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import type { DocumentNodeV3 } from "@/domain/document";
import { chapterPlayback, chapterRows, mainChapters, type ChapterInput } from "./chapter-tracks";
import type { LookKind } from "./kinds";
import { chaptersOf } from "./portions";
import { lineageOf } from "./text-lineage";

const heading = (id: string, text: string, level = 1) => ({ type: "heading", id, level, children: [{ type: "text", text, marks: [] }] });
const paragraph = (id: string, text: string) => ({ type: "paragraph", id, children: [{ type: "text", text, marks: [] }] });
const nodes = (...all: object[]) => all as unknown as DocumentNodeV3[];

type Step = readonly [id: string, before: string, after: string];
function rowsOf(steps: readonly (readonly Step[])[], final: DocumentNodeV3[], before: Record<number, DocumentNodeV3[]> = {}, kinds: Record<number, LookKind> = {}, after: Record<number, DocumentNodeV3[]> = {}) {
  const histories = new Map<string, ParagraphHistoryEntry[]>();
  steps.forEach((step, i) => step.forEach(([id, was, now]) => histories.set(id, [...(histories.get(id) ?? []),
    { entry: "change", index: i + 1, kind: was === now ? "format" : "insert", source: "editor", before: was, after: now, removed: "", inserted: "" } as ParagraphHistoryEntry])));
  const half = Math.ceil(steps.length / 2);
  const read: number[] = [];
  const input: ChapterInput = {
    nodes: final, changes: steps.map((step, i) => ({ index: i + 1, blockIds: step.map(([id]) => id) })),
    kinds: new Map(steps.map((_, i) => [i + 1, kinds[i + 1] ?? "type"])),
    spans: [
      { number: 1, first: 1, last: half, startedAt: "2026-10-14T10:00:00Z", endedAt: "2026-10-14T11:00:00Z" },
      { number: 2, first: half + 1, last: steps.length, startedAt: "2026-10-16T10:00:00Z", endedAt: "2026-10-16T11:00:00Z" },
    ],
    histories, lineage: lineageOf(histories, steps.length), blocksBefore: (index) => { read.push(index); return before[index] ?? null; },
    blocksAt: (index) => after[index] ?? null,
  };
  return { rows: chapterRows(input), read, input };
}

const UVOD = heading("h1", "Uvod"), KRAJ = heading("h2", "Zaključak");

describe("the chapters of a work", () => {
  it("are its highest headings, below a title that holds them all", () => {
    const labels = (...all: object[]) => mainChapters(chaptersOf(nodes(...all))).map((c) => c.label);
    expect(labels(UVOD, heading("s", "Cilj", 2), KRAJ)).toEqual(["Uvod", "Zaključak"]);
    expect(labels(heading("t", "Ogledni rad", 1), heading("a", "Uvod", 2), heading("s", "Cilj", 3), heading("b", "Zaključak", 2))).toEqual(["Uvod", "Zaključak"]);
    expect(labels(UVOD, heading("s", "Cilj", 2))).toEqual(["Uvod"]);
    expect(labels(paragraph("a", "Bez naslova"))).toEqual([]);
  });

  it("have their changes in the order of the record, their sessions, and say when one was begun before the one in front of it", () => {
    const { rows, read } = rowsOf([[["b", "", "Kraj"]], [["b", "Kraj", "Kraj."]], [["a", "", "Početak"]], [["b", "Kraj.", "Kraj!"]]],
      nodes(UVOD, paragraph("a", "Početak"), KRAJ, paragraph("b", "Kraj!")), {}, { 2: "replace" });
    expect(rows.map((r) => [r.label, r.steps, r.sessions, r.begunBefore])).toEqual([["Uvod", [3], [2], null], ["Zaključak", [1, 2, 4], [1, 2], "Uvod"]]);
    expect(rows[1]!.stretches).toEqual([{ kind: "type", first: 1, last: 1 }, { kind: "replace", first: 2, last: 2 }, { kind: "type", first: 4, last: 4 }]);
    // Nothing was deleted, so no earlier state of the work is read.
    expect(read).toEqual([]);
  });

  it("replays the same deleted paragraph from the grid and the menu, without the untouched neighbour", () => {
    const final = nodes(UVOD, paragraph("a", "Uvodni tekst"), KRAJ, paragraph("b", "Kraj"));
    const was = nodes(UVOD, paragraph("a", "Uvodni tekst"), paragraph("x", "Nacrt"), KRAJ, paragraph("b", "Kraj"));
    const { rows, input, read } = rowsOf([[["a", "", "Uvodni tekst"]], [["b", "", "Kraj"]], [["x", "", "Nacrt"], ["b", "Kraj", "Kraj"]],
      [["x", "Nacrt", ""]]], final, { 4: was });
    expect(rows.map(row => row.steps)).toEqual([[1, 3, 4], [2]]);
    const chapters = chaptersOf(final);
    const playback = chapterPlayback(input, chapters);
    expect(read).toEqual([4]); // The grid alone has read the state before deletion.
    expect(chapters.map(playback)).toEqual(rows.map(row => row.steps));
    expect(read).toEqual([4, 4]); // One additional lookup for the entire menu.
  });

  it("keeps the narrower scope of a subheading and the full scope of a title outside the grid", () => {
    const final = nodes(heading("title", "Rad"), heading("h1", "Uvod", 2), paragraph("a", "A"),
      heading("s", "Cilj", 3), paragraph("x", "X"), heading("h2", "Kraj", 2), paragraph("b", "B"));
    const { input, read } = rowsOf([[["a", "", "A"]], [["x", "", "X"]], [["b", "", "B"]]], final);
    const chapters = chaptersOf(final);
    expect(chapters.map(chapterPlayback(input, chapters))).toEqual([[1, 2, 3], [1, 2], [2], [3]]);
    expect(read).toEqual([]);
  });

  it("keeps a deleted draft under its own subheading and title without adding an untouched neighbour", () => {
    const title = heading("t", "Rad"), intro = heading("u", "Uvod", 2), end = heading("k", "Kraj", 2);
    const goal = heading("s", "Cilj", 3), other = heading("o", "Cilj", 3), next = paragraph("b", "B");
    const final = nodes(title, intro, goal, other, next, end);
    const was = nodes(title, intro, goal, paragraph("x", "Nacrt"), other, next, end);
    const { input, rows, read } = rowsOf([[["b", "", "B"]], [["x", "", "Nacrt"], ["b", "B", "B"]], [["x", "Nacrt", ""]]], final, { 3: was });
    const chapters = chaptersOf(final);
    const play = chapterPlayback(input, chapters);
    expect(read).toEqual([3]); // No menu lookup until the first selection.
    expect(play(chapters[2]!)).toEqual([2, 3]);
    expect(chapters.map(play)).toEqual([[1, 2, 3], rows[0]!.steps, [2, 3], [1], []]);
    expect(read).toEqual([3, 3]);
  });

  it("does not put a missing paragraph under a subheading without a verified earlier state", () => {
    const final = nodes(UVOD, heading("s", "Cilj", 2), paragraph("a", "A"), KRAJ);
    const { input } = rowsOf([[["x", "Nacrt", ""], ["a", "A", "A"]]], final);
    const chapters = chaptersOf(final);
    expect(chapters.map(chapterPlayback(input, chapters))).toEqual([[], [], []]);
  });

  it("keeps a deleted draft in the first chapter when a second chapter was added later", () => {
    const title = heading("t", "Rad"), intro = heading("u", "Uvod", 2), end = heading("k", "Kraj", 2);
    const final = nodes(title, intro, end), was = nodes(title, intro, paragraph("x", "Nacrt"));
    const { rows, input } = rowsOf([[["x", "", "Nacrt"]], [["x", "Nacrt", ""]], [["k", "", "Kraj"]]], final, { 2: was });
    expect(rows.map(row => [row.label, row.steps])).toEqual([["Uvod", [1, 2]], ["Kraj", [3]]]);
    const chapters = chaptersOf(final);
    expect(chapters.map(chapterPlayback(input, chapters))).toEqual([[1, 2, 3], [1, 2], [3]]);
  });

  it("does not give a removed chapter to the title when only one chapter remains", () => {
    const title = heading("t", "Rad"), intro = heading("u", "Uvod", 2), end = heading("k", "Kraj", 2);
    const final = nodes(title, intro), was = nodes(title, intro, end, paragraph("x", "Nacrt"));
    const { rows, input } = rowsOf([[["x", "", "Nacrt"]], [["x", "Nacrt", ""], ["k", "Kraj", ""]]], final, { 2: was });
    expect(rows.map(row => [row.kind, row.steps])).toEqual([["chapter", []], ["gone", [1, 2]]]);
    const chapters = chaptersOf(final);
    expect(chapters.map(chapterPlayback(input, chapters))).toEqual([[], []]);
  });

  it("are not touched by a new paragraph next door, but by a change of formatting alone they are", () => {
    const { rows } = rowsOf([[["a", "", "Prvi"]], [["a", "Prvi", "Prvi"], ["b", "", "Drugi"]], [["a", "Prvi", "Prvi"]]], nodes(UVOD, paragraph("a", "Prvi"), KRAJ, paragraph("b", "Drugi")));
    expect(rows.map((r) => r.steps)).toEqual([[1, 3], [2]]);
  });

  it("keep a chapter without a change, and a change in two chapters counts in both", () => {
    const { rows } = rowsOf([[["a", "", "Prvi"], ["b", "", "Drugi"]]], nodes(UVOD, paragraph("a", "Prvi"), KRAJ, paragraph("b", "Drugi"), heading("h3", "Prilozi")));
    expect(rows.map((r) => [r.label, r.steps.length, r.kept])).toEqual([["Uvod", 1, 1], ["Zaključak", 1, 1], ["Prilozi", 0, null]]);
  });
});

describe("a step that added no text", () => {
  const was = nodes(UVOD, paragraph("a", "Prvi")), silent = [["a", "Prvi", "Prvi"]] as const;
  const steps = (kind: string, now: DocumentNodeV3[]) => {
    const change = (index: number, own: string, before: string, after: string) => ({ entry: "change", index, kind: own, source: "editor", before, after, removed: "", inserted: "" }) as ParagraphHistoryEntry;
    const histories = new Map([["a", [change(1, "insert", "", "Prvi"), change(2, kind, silent[0][1], silent[0][2])]]]);
    return chapterRows({ nodes: now, changes: [1, 2].map((index) => ({ index, blockIds: ["a"] })), kinds: new Map(), spans: [], histories, lineage: lineageOf(histories, 2),
      blocksBefore: () => was, blocksAt: () => now })[0]!.steps;
  };
  it("is left out when it left the paragraph as it was, and stays when it put something in or only formatted", () => {
    expect(steps("insert", was)).toEqual([1]);
    expect(steps("insert", nodes(UVOD, { ...paragraph("a", "Prvi"), align: "center" }))).toEqual([1, 2]);
    expect(steps("format", was)).toEqual([1, 2]);
  });
});

describe("how much of the text written in a chapter stands", () => {
  it("does not charge both chapters when one change wrote into both and only one lost text", () => {
    const { rows } = rowsOf([[["a", "", "0123456789"], ["b", "", "abcdefghij"]], [["a", "0123456789", ""]]],
      nodes(UVOD, paragraph("a", ""), KRAJ, paragraph("b", "abcdefghij")));
    expect(rows.map(r => r.kept)).toEqual([0, 1]);
  });

  it("charges a cut after a move to the paragraph where the text was written", () => {
    const { rows } = rowsOf([[["a", "", "abcd"], ["b", "", "xy"]], [["a", "abcd", "ab"], ["b", "xy", "xycd"]], [["b", "xycd", "xyc"]]],
      nodes(UVOD, paragraph("a", "ab"), KRAJ, paragraph("b", "xyc")));
    expect(rows.map(r => r.kept)).toEqual([2 / 3, 1]);
  });

  it("withholds the percentage when a record breaks, even with text left on the page", () => {
    const final = nodes(UVOD, paragraph("a", "Kiša"));
    const histories = new Map<string, ParagraphHistoryEntry[]>([["a", [
      { entry: "change", index: 1, source: "editor", kind: "insert", before: "", after: "Kiša", inserted: "Kiša", removed: "" },
      { entry: "gap", gap: "not_resumed", beforeIndex: 2 },
    ]]]);
    const rows = chapterRows({ nodes: final, changes: [{ index: 1, blockIds: ["a"] }], kinds: new Map(), spans: [],
      histories, lineage: lineageOf(histories, 1), blocksBefore: () => null, blocksAt: () => final });
    expect(rows[0]!.kept).toBeNull();
  });

  it("does not choose a chapter for identical cuts that could have come from either one", () => {
    const { rows } = rowsOf([[["a", "", "aaxx"], ["b", "", "bbxx"]],
      [["a", "aaxx", "aa"], ["b", "bbxx", "bb"], ["c", "", "xx"], ["d", "", "xx"]], [["a", "aa", ""]]],
      nodes(UVOD, paragraph("a", ""), paragraph("c", "xx"), KRAJ, paragraph("b", "bb"), paragraph("d", "xx")));
    expect(rows.map(r => r.kept)).toEqual([null, null]);
  });

  it("counts what was cut out of a paragraph and what went with a deleted one where it was written", () => {
    const was = nodes(UVOD, paragraph("a", "12345"), paragraph("x", "12345"), KRAJ, paragraph("b", "1234567890"));
    const { rows, read } = rowsOf([[["a", "", "1234567890"]], [["a", "1234567890", "12345"]], [["x", "", "12345"]], [["b", "", "1234567890"]], [["x", "12345", ""]]],
      nodes(UVOD, paragraph("a", "12345"), KRAJ, paragraph("b", "1234567890")), { 5: was });
    expect(read).toEqual([5]);
    expect(rows.map((r) => [r.label, r.kept])).toEqual([["Uvod", 5 / 15], ["Zaključak", 1]]);
    expect(rows[0]!.steps).toEqual([1, 2, 3, 5]);
  });

  it("puts the text of a chapter that is gone in a row of its own", () => {
    const was = nodes(UVOD, paragraph("a", "Tu"), heading("h9", "Stari dio"), paragraph("x", "Nema"));
    const { rows } = rowsOf([[["a", "", "Tu"]], [["x", "", "Nema"]], [["x", "Nema", ""], ["h9", "Stari dio", ""]]], nodes(UVOD, paragraph("a", "Tu")), { 3: was });
    expect(rows.map((r) => [r.kind, r.steps, r.kept])).toEqual([["chapter", [1], 1], ["gone", [2, 3], 0]]);
  });

  it("follows text moved to another chapter, and text brought back is not lost", () => {
    const moved = rowsOf([[["a", "", "Prvi drugi"]], [["a", "Prvi drugi", "Prvi "], ["b", "", "drugi"]]], nodes(UVOD, paragraph("a", "Prvi "), KRAJ, paragraph("b", "drugi")));
    expect(moved.rows.map((r) => r.kept)).toEqual([1, 1]);
  });
});
