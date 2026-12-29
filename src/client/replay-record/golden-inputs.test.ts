import { expect, it } from "vitest";
import { goldenInputs, inputs } from "./golden-inputs.fixture";
import { buildReplayPlayer } from "./replay-player";
import { createBrowserReplayStepsV4 } from "./replay-steps";

// The same recorder bytes are a frozen test vector in server/evidence/fixtures/golden-inputs.json.
const segmentHash = "1d0466d0c499209575134f234b394acf4faf3698579c5d606ce4223b1c9f9fbd";
const kinds = ["insert", "delete", "insert", "insert", "replace", "insert"];
const nodeId = "00000000-0000-4000-8000-000000000000";

it("recreates six input sources with identical bytes and replays every before and after snapshot", async () => {
  const first = await goldenInputs();
  const second = await goldenInputs();
  expect(first.head).toEqual({ segmentHash, segmentCount: 6 });
  expect(second).toEqual(first);
  for (const record of [first, second]) {
    const player = await buildReplayPlayer(record, createBrowserReplayStepsV4());
    if (!player.ok) throw new Error(player.reason);
    expect(player.end).toBe("complete");
    expect(player.total).toBe(6);
    expect(player.entries).toEqual(inputs.map(([source], i) => ({
      entry: "change", change: { index: i + 1, sequence: i + 1, source, kind: kinds[i],
        segment: i, blockIds: [nodeId], evidenceKind: "observed" },
    })));
    for (const [index, text] of ["", ...inputs.map(([, value]) => value)].entries()) {
      const expected = {
        type: "doc", attrs: { sources: [], cover: null },
        content: [{ type: "paragraph", attrs: { nodeId, variantGroup: null },
          ...(text ? { content: [{ type: "text", text }] } : {}) }],
      };
      expect(player.documentAt(index)).toEqual(expected);
      if (index < player.total) expect(player.documentBefore(index + 1)).toEqual(expected);
    }
  }
});

it("does not accept an unrelated valid label on any step of the pinned record", async () => {
  const record = await goldenInputs();
  for (const [i, [source]] of inputs.entries()) {
    const segments = record.segments.slice();
    segments[i] = segments[i]!.replace(`"source":"${source}"`, '"source":"editor"');
    expect(segments[i]).not.toBe(record.segments[i]);
    expect((await buildReplayPlayer({ ...record, segments }, createBrowserReplayStepsV4())).ok).toBe(false);
  }
});
