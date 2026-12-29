import { expect, it } from "vitest";

import { REVISION_ZERO_V5_JCS } from "../../../../../editor-core/src/document/document/revision-zero";
import { replayStepsFor } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, V4_START_JCS, v4Schema, v5Schema, type V4Edit } from "@/client/replay-record/replay-record-v4.fixture";
import { replayBlocks } from "@/components/replay/replay-view";

import { chapterRows, type ChapterInput } from "./chapter-tracks";
import { shownRecord } from "./shown-record";
import { historiesOf } from "./video";

async function replacement(remove = false, version: 4 | 5 = 4) {
  const schema = version === 5 ? v5Schema : v4Schema;
  const blocks = ["Rad", "Uvod", "Prvi", "Zaključak", "Drugi"].map((text, i) => {
    const heading = i < 2 || i === 3;
    return schema.node(heading ? "heading" : "paragraph", {
      nodeId: "cccccccc-1111-4333-8111-00000000000" + (i + 1), level: i === 0 ? 1 : 2,
    }, schema.text(text, [schema.mark("imported")]));
  });
  const first: V4Edit = state => state.tr.replaceWith(0, state.doc.content.size, blocks);
  const removeChapter: V4Edit = state => state.tr.delete(blocks[0]!.nodeSize,
    blocks.slice(0, 3).reduce((n, block) => n + block.nodeSize, 0));
  const event = { source: "unattributed" as const, edit: first };
  const { segments, head } = await buildRecordV4(remove ? [[event], [removeChapter]] : [[event]], { version });
  const record = { startDocument: version === 5 ? REVISION_ZERO_V5_JCS : V4_START_JCS, segments, head, resumeDocuments: {} };
  const result = await buildReplayPlayer(record, replayStepsFor(record)!);
  if (!result.ok) throw Error(result.reason);
  const { player } = shownRecord(result, []);
  const changes = player.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
  const input: ChapterInput = {
    changes, histories: historiesOf(changes, player.paragraphHistory), kinds: new Map(), spans: [],
    nodes: replayBlocks(player.documentAt(player.total))!,
    blocksBefore: i => replayBlocks(player.documentBefore(i)), blocksAt: i => replayBlocks(player.documentAt(i)),
  };
  return input;
}

it.each([4, 5] as const)("v%i keeps all seven changes without reporting the initial empty paragraph as a deleted chapter", async version => {
  const input = await replacement(false, version);
  expect(input.changes).toHaveLength(7);
  expect(chapterRows(input).map(row => [row.kind, row.steps])).toEqual([
    ["before", [3]], ["chapter", [4, 5]], ["chapter", [6, 7]],
  ]);
});

it("still reports a real chapter deleted after the initial replacement", async () => {
  const input = await replacement(true);
  const deleted = chapterRows(input).find(row => row.kind === "gone")?.steps;
  expect(deleted).toContain(8);
  expect(deleted).not.toContain(2);
});

it("does not infer an initial replacement across events, missing snapshots or a real earlier heading", async () => {
  const input = await replacement();
  const gone = (update: Partial<ChapterInput>) =>
    chapterRows({ ...input, ...update }).find(row => row.kind === "gone")?.steps;
  for (const fields of [{ sequence: 2 }, { segment: 1 }, { sequence: undefined }]) {
    expect(gone({ changes: input.changes.map(c => c.index === 2 ? { ...c, ...fields } : c) })).toEqual([2]);
  }
  expect(gone({ blocksBefore: i => i === 1 ? null : input.blocksBefore(i) })).toEqual([2]);
  expect(gone({ blocksAt: () => null })).toEqual([2]);
  expect(gone({ blocksBefore: i => i === 1 ? [input.nodes[0]!, ...input.blocksBefore(1)!] : input.blocksBefore(i) })).toEqual([2]);
});
