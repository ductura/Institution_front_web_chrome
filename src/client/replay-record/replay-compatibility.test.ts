import { createHash } from "node:crypto";
import { expect, it } from "vitest";

import { recordV1, recordV3, recordV4, recordV5 } from "./replay-compatibility.fixture";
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

// The two v4 segments legitimately move from evidence schema v3 (citation-form)
// to v2 (editor), while retaining a single step format throughout.
it.each([
  { version: 1, record: recordV1, text: "Miš", source: "composition", mark: "bold" },
  { version: 4, record: recordV4, text: "Izvor", source: "citation-form", mark: "underline" },
  { version: 5, record: recordV5, text: "Višak", source: "editor", mark: "strike" },
])("replays frozen v$version text before and after the $mark mark", async ({ version, record, text, source, mark }) => {
  const steps = replayStepsFor(record);
  if (!steps) throw new Error("v" + version + " replay unavailable");
  expect(steps.transactionFormat).toBe("ductus-edit-steps-v" + version);
  const player = await buildReplayPlayer(record, steps);
  if (!player.ok) throw new Error(player.reason);
  expect(player.end).toBe("complete");
  expect(player.total).toBe(2);

  const nodeId = "00000000-0000-4000-8000-000000000000";
  const evidence = { evidenceKind: "observed", blockIds: [nodeId] };
  expect(player.entries).toEqual([
    { entry: "change", change: { ...evidence, index: 1, sequence: 1, kind: "insert", source, segment: 0 } },
    { entry: "change", change: { ...evidence, index: 2, sequence: 2, kind: "format", source: "editor", segment: version === 4 ? 1 : 0 } },
  ]);
  const attrs = { nodeId, ...(version >= 4 && { variantGroup: null }), ...(version === 5 && { align: null, indent: null, layout: null, definition: null, style: null }) };
  const word = { type: "text", text };
  for (const [index, content] of [[], [word], [{ ...word, marks: [{ type: mark }] }]].entries()) {
    expect(player.documentAt(index), "change " + index).toEqual({
      type: "doc",
      ...(version >= 4 && { attrs: { sources: [], cover: null, ...(version === 5 && { paragraphStyles: null, formulaMacros: null, bibliographyGroups: null }) } }),
      content: [{ type: "paragraph", attrs, ...(content.length > 0 && { content }) }],
    });
  }
});

it.each(["ductus-edit-steps-v5", "ductus-edit-steps-v99"])("rejects a v4 chain switching to %s", async (format) => {
  const [first, last] = recordV4.segments;
  const changed = last.replace("ductus-edit-steps-v4", format);
  // Keep the head valid so a stale digest cannot mask a missing format check.
  const head = { segmentCount: 2, segmentHash: createHash("sha256").update(changed).digest("hex") };
  const record = { ...recordV4, segments: [first, changed], head };
  const steps = replayStepsFor(record);
  if (!steps) throw new Error("v4 replay unavailable");
  expect(await buildReplayPlayer(record, steps)).toEqual({ ok: false, reason: "invalid_segment", segment: 1 });
});
