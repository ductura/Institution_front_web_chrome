// R-3: what followed a paste, read from a verified record of document v5. Invented filler text only.
import { expect, it } from "vitest";

import { replayStepsFor } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, type V4RecordedEdit } from "@/client/replay-record/replay-record-v4.fixture";
import { REVISION_ZERO_V5_JCS } from "@/domain/document/revision-zero";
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
