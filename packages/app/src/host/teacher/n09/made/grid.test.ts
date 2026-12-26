// The columns and the chapters on the page of the replay. Every text is invented.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import type { DocumentNodeV3 } from "@/domain/document";
import { groupSessions } from "../../../shared/session-groups/groups";
import { chapterHomes, chapterRows } from "../chapter-tracks";
import type { LookKind } from "../kinds";
import { activityDays, chartColumns, gridRows, sessionColumns } from "./grid";

const nodes = [["h1", "Uvod"], ["a", ""], ["h2", "Kraj"], ["b", ""]].map(([id, text]) => ({ type: text ? "heading" : "paragraph", id, ...(text && { level: 1 }), children: [{ type: "text", text: text || "x", marks: [] }] })) as unknown as DocumentNodeV3[];
type Step = { source?: string; studio?: boolean; id: string; before: string; after: string; kind: LookKind; day?: string };

/** One segment and one session for each step, a week apart unless the day is given. */
function made(steps: readonly Step[], sent: ReadonlyMap<number, number> = new Map(), most?: number) {
  const histories = new Map<string, ParagraphHistoryEntry[]>();
  steps.forEach(({ id, before, after }, i) => histories.set(id, [...(histories.get(id) ?? []), { entry: "change", index: i + 1, kind: before === after ? "format" : "insert", source: "editor", before, after, removed: "", inserted: "" } as ParagraphHistoryEntry]));
  const changes = steps.map(({ id, source = "editor", studio = false }, i) => ({ source, studio, index: i + 1, segment: i, blockIds: [id] }));
  const spans = steps.map(({ day }, i) => { const at = day ?? new Date(Date.UTC(2026, 9, 5 + 7 * i, 10)).toISOString(); return { number: i + 1, first: i + 1, last: i + 1, startedAt: at, endedAt: new Date(Date.parse(at) + 30 * 60_000).toISOString() }; });
  const input = { changes, spans, histories, sent, kinds: new Map(steps.map((s, i) => [i + 1, s.kind])) };
  const starts = spans.map((s) => s.startedAt), periods = groupSessions(starts, most);
  const chapters = { ...input, nodes, blocksBefore: () => null, blocksAt: () => null }, homes = chapterHomes(chapters);
  const columns = sessionColumns(input, groupSessions(starts, Infinity).groups);
  return { columns, chart: chartColumns(columns, periods), rows: gridRows(input, chapterRows(chapters, homes), homes.rowOf, periods.groups) };
}

const WORK: readonly Step[] = [
  { id: "a", before: "", after: "jedan dva tri četiri", kind: "type" },
  { id: "b", before: "", after: "pet šest", kind: "paste" },
  { id: "a", before: "jedan dva tri četiri", after: "jedan dva", kind: "delete" },
];

describe("the columns of the replay's page", () => {
  it("counts the Zagreb calendar span across the autumn clock change separately from active days", () => {
    const spans = [
      { number: 1, first: 1, last: 1, startedAt: "2026-10-18T22:30:00Z", endedAt: "2026-10-18T23:00:00Z" },
      { number: 2, first: 2, last: 2, startedAt: "2026-11-25T22:55:00Z", endedAt: "2026-11-25T23:30:00Z" },
    ];
    expect(activityDays(spans)).toEqual({ active: 2, elapsed: 39 });
    expect(activityDays([])).toEqual({ active: 0, elapsed: 0 });
  });

  it("distinguishes an imported file from a Studio capture and from a paste", () => {
    const { columns } = made([{ ...WORK[0]!, source: "import" }, { ...WORK[0]!, source: "import", studio: true }, WORK[1]!]);
    expect(columns.map(c => c.events)).toEqual([["import"], [], ["paste"]]);
  });

  it("hold the words of each session by kind, its marks and the versions sent from it", () => {
    const { columns } = made(WORK, new Map([[2, 1], [3, 2]]));
    expect(columns.map((c) => [c.number, c.parts, c.removed, c.events, c.minutes])).toEqual([
      ["1", [{ kind: "type", words: 4 }], 0, [], 30], ["2", [{ kind: "paste", words: 2 }], 0, ["paste", "review"], 30], ["3", [], 2, ["submitted"], 30],
    ]);
    expect(columns.map((c) => c.height)).toEqual([100, 50, 0]);
  });

  it("are put together by period when there are too many, with the sessions' own numbers", () => {
    const { chart, rows } = made(WORK, undefined, 2);
    expect(chart.filter((c) => c.sessions > 0).map((c) => [c.number, c.parts])).toEqual([["1", [{ kind: "type", words: 4 }]], ["2", [{ kind: "paste", words: 2 }]], ["3", []]]);
    // A chapter has a place under every column, also under a period without a session.
    expect(rows.every((row) => row.cells.length === chart.length)).toBe(true);
  });
});

describe("the chapters under the columns", () => {
  it("say what each session did in each, and nothing where it did nothing", () => {
    const { rows } = made(WORK);
    expect(rows.map((r) => [r.chapter.label, r.cells.map((c) => c && [c.parts, c.removed, c.first])])).toEqual([
      ["Uvod", [[[{ kind: "type", words: 4 }], 0, 1], null, [[], 2, 3]]],
      ["Kraj", [null, [[{ kind: "paste", words: 2 }], 0, 2], null]],
    ]);
    expect(rows[0]!.cells.map((c) => c?.width)).toEqual([100, undefined, 50]);
  });

  it("keep a change of no words, with no width of its own", () => {
    const { rows } = made([WORK[0]!, { id: "a", before: "jedan dva tri četiri", after: "jedan dva tri četiri", kind: "format" }]);
    expect(rows[0]!.cells[1]).toEqual({ parts: [], removed: 0, first: 2, changes: 1, width: 0 });
  });

  it("add up to the columns above them", () => {
    const { columns, rows } = made(WORK), sum = (parts: readonly { words: number }[]) => parts.reduce((n, p) => n + p.words, 0);
    columns.forEach((column, i) => expect(rows.reduce((n, row) => n + sum(row.cells[i]?.parts ?? []), 0)).toBe(sum(column.parts!)));
  });
});
