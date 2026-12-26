import { expect, it } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, type V4Edit, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";

import { changeTexts, groupChanges } from "./panel-model";
import { shownRecord } from "./shown-record";
import { historiesOf, marksOf, railMarksOf } from "./video";

// R-104: identical text, source, session and grouped deletion. Only the
// distribution of the 21 removed characters across the two steps differs.
const kept = "Ostaje.";
const removed = "abcdefghijklmnopqrstu";
const cut = (count: number): V4Edit => state => {
  const from = 1 + kept.length;
  return state.tr.delete(from, from + count);
};

async function replay(first: number, second: number) {
  const { segments, head, ends } = await buildRecordV4([[
    state => state.tr.insertText(kept + removed, 1),
    cut(first), cut(second),
  ]]);
  const record = await buildReplayPlayer(
    { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4(),
  );
  if (!record.ok) throw new Error(record.reason);
  const { player } = shownRecord(record, []);
  const changes = player.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
  expect(changes.map(c => c.source)).toEqual(["editor", "editor", "editor"]);
  const histories = historiesOf(changes, player.paragraphHistory);
  const texts = changeTexts(histories);
  expect([texts.get(2)?.removed, texts.get(3)?.removed]).toEqual([removed.slice(0, first), removed.slice(first)]);
  const groups = groupChanges(changes, texts, []);
  expect(groups).toMatchObject([
    { kind: "type", first: 1, last: 1, inserted: kept + removed },
    { kind: "delete", first: 2, last: 3, removed, inserted: "" },
  ]);
  expect(ends[0]!.textContent).toBe(kept);
  expect(player.documentAt(3)).toEqual(ends[0]!.toJSON());
  return { final: player.documentAt(3), marks: marksOf(histories), rail: railMarksOf(histories, changes) };
}

it("marks only the individual deletion of 20, never the group of 10 and 11 with the same final document", async () => {
  const largeFirst = await replay(20, 1);
  const small = await replay(10, 11);
  const largeLast = await replay(1, 20);
  expect(small.final).toEqual(largeFirst.final);
  expect(largeLast.final).toEqual(largeFirst.final);
  for (const key of ["marks", "rail"] as const) {
    expect(small[key]).toEqual([]);
    expect(largeFirst[key]).toMatchObject([{ index: 2, source: "editor", kind: "delete", chars: 20 }]);
    expect(largeLast[key]).toMatchObject([{ index: 3, source: "editor", kind: "delete", chars: 20 }]);
  }
});
