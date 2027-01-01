// R-3: what followed a paste, read from a verified record of document v5. Invented filler text only.
import { expect, it } from "vitest";

import { replayStepsFor } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, V4_START_JCS, type V4RecordedEdit } from "@/client/replay-record/replay-record-v4.fixture";
import { REVISION_ZERO_V5_JCS } from "@/domain/document/revision-zero";
import { createBrowserReplayStepsV3, createBrowserReplayStepsV4, createBrowserReplayStepsV5 } from "@/client/replay-record/replay-steps";
import { storyFinder } from "./paste-story";
import { segmentSpans } from "./session-mix";

async function story(...plans: V4RecordedEdit[][]) {
  const built = await buildRecordV4(plans, { version: 5 });
  const record = { startDocument: REVISION_ZERO_V5_JCS, segments: built.segments, head: built.head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, replayStepsFor(record)!);
  if (!player.ok) throw new Error(player.reason);
  const spans = segmentSpans(record.segments);
  return { player, spans, hashes: built.hashes, at: storyFinder(player, spans) };
}

const paste: V4RecordedEdit = { source: "paste", edit: (s) => s.tr.insertText("obala i more", 1) };
const rework: V4RecordedEdit = { source: "editor", edit: (s) => s.tr.insertText(" i otok", 6) };

it("ties the paste to its own step and names the last later change of its paragraph", async () => {
  const { at, spans, hashes } = await story([paste], [rework]);
  expect(at(1)).toEqual({ step: { segmentHash: hashes[0], sequence: 1, step: 1 }, later: { index: 2, at: spans[1] }, whole: true });
});

it("says there is no later change when the record holds none, and whether it was read to its end", async () => {
  const { at, player, spans } = await story([paste]);
  expect(at(1)).toMatchObject({ later: null, whole: true });
  expect(storyFinder({ ...player, end: "stopped" }, spans)(1)).toMatchObject({ later: null, whole: false });
  expect(at(2)).toBeNull();
});

it("does not count Enter after the paste and writing in the new paragraph as rework of it", async () => {
  const enter: V4RecordedEdit = { source: "editor", edit: (s) => s.tr.split(13).setNodeAttribute(14, "nodeId", "aaaaaaaa-0000-4000-8000-000000000005") };
  const next: V4RecordedEdit = { source: "editor", edit: (s) => s.tr.insertText("otok", 15) };
  const { at } = await story([paste], [enter, next]);
  expect(at(1)).toMatchObject({ later: null, whole: true });
});

it("counts a footnote added to the pasted paragraph, whose own text stays, as rework of it", async () => {
  const note: V4RecordedEdit = { source: "editor", edit: (s) => s.tr.insert(5, s.schema.nodes.footnote!.create({ text: "More" })) };
  const built = await buildRecordV4([[paste, note]]);
  const record = { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  const spans = segmentSpans(record.segments);
  expect(storyFinder(player, spans)(1)).toMatchObject({ later: { index: 2, at: spans[0] } });
});
