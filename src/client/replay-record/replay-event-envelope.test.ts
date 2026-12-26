import { expect, it } from "vitest";

import { webPasteRecord } from "./replay-event-envelope.fixture";
import { replayStepsFor } from "./replay-format";
import { buildReplayPlayer } from "./replay-player";

// R-174: a paste source exists only in the v4 event envelope. The next
// segment uses v2 again and must neither erase nor inherit that observation.
it("replays the archived external paste and the edit in the following v2 segment", async () => {
  const steps = replayStepsFor(webPasteRecord);
  if (!steps) throw new Error("v4 replay unavailable");
  expect(steps.transactionFormat).toBe("ductus-edit-steps-v4");
  const player = await buildReplayPlayer(webPasteRecord, steps);
  if (!player.ok) throw new Error(player.reason);
  expect(player.end).toBe("complete");
  expect(player.total).toBe(2);

  const nodeId = "00000000-0000-4000-8000-000000000000";
  const evidence = { evidenceKind: "observed", blockIds: [nodeId] };
  expect(player.entries).toEqual([
    { entry: "change", change: { ...evidence, index: 1, sequence: 1, segment: 0, kind: "insert", source: "paste", pasteExternal: "web" } },
    { entry: "change", change: { ...evidence, index: 2, sequence: 2, segment: 1, kind: "delete", source: "editor" } },
  ]);
  for (const [index, text] of ["", "Čaj i med.", "Čaj."].entries()) {
    expect(player.documentAt(index)).toEqual({
      type: "doc", attrs: { sources: [], cover: null },
      content: [{
        type: "paragraph", attrs: { nodeId, variantGroup: null },
        ...(text && { content: [{ type: "text", text }] }),
      }],
    });
  }
});
