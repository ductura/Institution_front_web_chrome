import { expect, it } from "vitest";

import { recordV3 } from "./replay-compatibility.fixture";
import { replayStepsFor } from "./replay-format";
import { buildReplayPlayer } from "./replay-player";

// R-174: keep the original segment bytes independent of the current recorder.
// A reader that only agrees with today's writer can still lose old changes.
it("replays both frozen v3 segments, including the citation and footnote later removed", async () => {
  const steps = replayStepsFor(recordV3);
  if (!steps) throw new Error("v3 replay unavailable");
  expect(steps.transactionFormat).toBe("ductus-edit-steps-v3");
  const player = await buildReplayPlayer(recordV3, steps);
  if (!player.ok) throw new Error(player.reason);
  expect(player.end).toBe("complete");
  expect(player.total).toBe(5);
  expect(player.entries.map((entry) => entry.entry === "gap" ? entry.gap : entry.change.kind))
    .toEqual(["structure", "insert", "insert", "insert", "delete"]);

  const source = {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", type: "book", title: "Sintetični izvor", year: 2021,
    authors: [{ kind: "person", family: "Sintetičnić", given: "Ana" }], place: "Zagreb", publisher: "Sintetični nakladnik",
  };
  const citation = { type: "citation", attrs: { sourceId: source.id, locator: "7", via: null, rq: null } };
  const footnote = { type: "footnote", attrs: { text: "Sintetična bilješka." } };
  const text = { type: "text", text: " Tekst." };
  const paragraph = { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000000" } };
  const frames = [[], [], [citation], [citation, footnote], [citation, footnote, text], [text]];
  for (const [index, content] of frames.entries()) {
    expect(player.documentAt(index), `v3 change ${index}`).toEqual({
      type: "doc",
      attrs: { sources: index === 0 ? [] : [source] },
      content: [content.length ? { ...paragraph, content } : paragraph],
    });
  }
});
