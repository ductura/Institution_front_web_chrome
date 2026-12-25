import { describe, expect, it } from "vitest";

import { GOLDEN_IDS, goldenRecord } from "./golden-records.fixture";
import { buildReplayPlayer } from "./replay-player";
import { createBrowserReplayStepsV4 } from "./replay-steps";

// R-179: the same writing gives the same bytes and the same replay in every release.
type ViewNode = { type: string; text?: string; content?: ViewNode[] };
const textOf = (node: ViewNode): string => node.text ?? (node.content ?? []).map(textOf).join("");

describe.each(GOLDEN_IDS)("the golden record %s", (id) => {
  it("has the pinned bytes, every time it is written", async () => {
    const [first, second] = [await goldenRecord(id), await goldenRecord(id)];
    expect(first.record.head?.segmentHash).toBe(first.headHash);
    expect(second.record.segments).toEqual(first.record.segments);
  });

  it("replays to its finished text, whole and the same twice", async () => {
    const { record, paragraphs } = await goldenRecord(id);
    const read = async () => {
      const player = await buildReplayPlayer(record, createBrowserReplayStepsV4());
      if (!player.ok) throw new Error(player.reason);
      return player;
    };
    const [one, two] = [await read(), await read()];
    expect(one.end).toBe("complete");
    const sheet = (one.documentAt(one.total) as unknown as ViewNode).content ?? [];
    expect(sheet.filter((node) => node.type === "paragraph").map(textOf)).toEqual(paragraphs);
    expect(two.entries).toEqual(one.entries);
    for (let i = 0; i <= one.total; i++) expect(two.documentAt(i)).toEqual(one.documentAt(i));
  });

  it("has no break between its segments", async () => {
    const player = await buildReplayPlayer((await goldenRecord(id)).record, createBrowserReplayStepsV4());
    if (!player.ok) throw new Error(player.reason);
    expect(player.entries.filter((e) => e.entry === "gap" && e.gap !== "starts_later")).toEqual([]);
  });

  it("does not replay once a single character of it is changed", async () => {
    const { record } = await goldenRecord(id);
    const segments = record.segments.map((text, i) => (i === 0 ? text.replace("Ogledn", "ogledn").replace("Prvi", "prvi") : text));
    expect(segments).not.toEqual(record.segments);
    expect((await buildReplayPlayer({ ...record, segments }, createBrowserReplayStepsV4())).ok).toBe(false);
  });
});
