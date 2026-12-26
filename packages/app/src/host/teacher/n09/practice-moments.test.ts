import { expect, it } from "vitest";
import { buildReplayPlayer, type ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { BLOCK_D, buildRecord, jcsOf, recordSchema, startNode } from "@/client/replay-record/replay-record.fixture";
import { createBrowserReplayStepsV1 } from "@/client/replay-record/replay-steps";
import { enterAt } from "./enter.fixture";
import { practiceMoments } from "./practice-moments";
import { shownRecord } from "./shown-record";
import { submissionSteps } from "./submissions";

const minute = "2026-10-12T08:02:00.000Z";
const span = (first: number, last: number) => ({ number: first, first, last, startedAt: minute, endedAt: minute });
const edit = (index: number, sequence = index, segment = 0, source: "paste" | "editor" = "paste"): ReplayPlayerEntry => ({
  entry: "change", change: { index, sequence, segment, source, kind: "insert", blockIds: ["a"],
    arrival: { recorded: minute, received: minute, late: false } },
});
const complete = (...entries: ReplayPlayerEntry[]) => ({ entries, end: "complete" as const });

it("distinguishes pastes of the same minute but samples a multi-step event only once", () => {
  const player = complete(edit(1), edit(2, 1), edit(3), edit(4));
  const read = (visible: number[]) => practiceMoments(player, [span(1, 4)], new Map([[4, 9]]), visible);
  const items = read([1, 2, 3]);
  expect(items.map(m => [m.kind, m.step])).toEqual([["paste", 1], ["paste", 3]]);
  expect(new Set(items.map(m => m.id)).size).toBe(2);
  expect(read([3])).toEqual([items[1]]);
  expect(read([1, 2, 3, 4]).at(-1)).toMatchObject({ kind: "submission", step: 4 });
  expect(practiceMoments(player, [], new Map([[2, 9]]), [1, 2])).toEqual([
    expect.objectContaining({ step: 2, kind: "submission" }),
  ]);
});

it("uses visible session examples, excluding the baseline, future changes and unplaced submissions", () => {
  const player = complete(...[1, 2, 3, 4, 5].map(i => edit(i, i, 0, "editor")));
  const examples = practiceMoments(player, [span(1, 3), span(4, 5)], new Map([[5, 1], [6, 2]]), [2, 3, 4, 6]);
  expect(examples.map(m => [m.kind, m.step])).toEqual([["session", 2], ["session", 4]]);
  expect(practiceMoments(player, [], new Map(), [1])).toEqual([]);
  expect(practiceMoments({ ...player, end: "stopped" }, [], new Map([[5, 1]]), [5])).toEqual([]);
});

it("does not jump onto gaps or confuse restarted event numbers across segments", () => {
  const player = complete({ entry: "gap", gap: "starts_later", beforeIndex: 1 }, edit(1), edit(2),
    { entry: "gap", gap: "resumed", beforeIndex: 3 }, edit(3, 1, 1), edit(4, 2, 1));
  const items = practiceMoments(player, [], new Map([[1, 7], [3, 9]]), [1, 2, 3, 4]);
  expect(items.map(m => m.step)).toEqual([2, 4]);
  expect(items[0]!.id).not.toBe(items[1]!.id);
});

it("uses the displayed step of a grouped paragraph split for the pinned submission", async () => {
  const record = buildRecord(startNode, [{ at: "10:00", events: [
    { edit: tr => { tr.insert(1, recordSchema.text("X")); } },
    { edit: tr => enterAt(tr, 2 + startNode.firstChild!.content.size, BLOCK_D) },
  ] }]);
  const raw = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments,
    head: record.head, resumeDocuments: {} }, createBrowserReplayStepsV1());
  if (!raw.ok) throw new Error(raw.reason);
  const { player, shownOf } = shownRecord(raw, []);
  expect(raw.total).toBe(3);
  expect(player.total).toBe(2);
  const sent = new Map([...submissionSteps([], raw, 9)].map(([step, revision]) => [shownOf(step), revision]));
  const items = practiceMoments(player, [span(1, 2)], sent, [2]);
  expect(items).toEqual([expect.objectContaining({ kind: "submission", step: 2 })]);
  expect(player.documentAt(items[0]!.step)).toEqual(raw.documentAt(3));
});

it("bounds paste examples in record order, independently of submission history", () => {
  const player = complete(...Array.from({ length: 7 }, (_, i) => edit(i + 1)));
  const items = practiceMoments(player, [], new Map([[7, 42]]), [7, 6, 5, 4, 3, 2, 1]);
  expect(items.map(m => m.step)).toEqual([1, 2, 3, 4, 5, 7]);
});
