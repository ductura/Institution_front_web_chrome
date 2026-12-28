import { describe, expect, it } from "vitest";

import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { tiptapToCanonicalV3 } from "../../../packages/editor-core/src/editor/interop-v3";
import { buildReplayPlayer, type ReplayRecord } from "./replay-player";
import { buildRecordV3, citeAndFootnote, typeAt, V3_SOURCE, V3_START_JCS, type V3Edit } from "./replay-record-v3.fixture";
import { createBrowserReplayStepsV3 } from "./replay-steps";

const other = { ...V3_SOURCE, id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" };
const add: V3Edit = (s) => s.tr.setDocAttribute("sources", [V3_SOURCE]);
const remove: V3Edit = (s) => s.tr.setDocAttribute("sources", []);

async function history(record: ReplayRecord) {
  const player = await buildReplayPlayer(record, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  return {
    end: player.end,
    events: player.entries.flatMap((entry) => entry.entry === "change" && entry.change.sourceChanges
      ? [{ index: entry.change.index, ...entry.change.sourceChanges }] : []),
  };
}

describe("source membership at verified replay steps (R-8)", () => {
  it("keeps removals and returns, even within a segment, and distinguishes ids with the same title", async () => {
    const edited = { ...V3_SOURCE, year: 2022 };
    const { segments, head } = await buildRecordV3([[
      add, remove, add,
      (s) => s.tr.setDocAttribute("sources", [edited]),
      (s) => s.tr.setDocAttribute("sources", [edited, other]),
    ]]);
    expect(await history({ startDocument: V3_START_JCS, segments, head, resumeDocuments: {} })).toEqual({
      end: "complete",
      events: [
        { index: 1, added: [V3_SOURCE.id], removed: [] },
        { index: 2, added: [], removed: [V3_SOURCE.id] },
        { index: 3, added: [V3_SOURCE.id], removed: [] },
        { index: 5, added: [other.id], removed: [] },
      ],
    });
  });

  it("names only the source that came back when the ones behind it are written again after it", async () => {
    const third = { ...V3_SOURCE, id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" };
    const list = (...sources: unknown[]): V3Edit => (s) => s.tr.setDocAttribute("sources", sources);
    const read = async (...back: V3Edit[]) => {
      const { segments, head } = await buildRecordV3([[list(V3_SOURCE, other, third), list(other, third)], back]);
      const { end, events } = await history({ startDocument: V3_START_JCS, segments, head, resumeDocuments: {} });
      expect(end).toBe("complete");
      expect(events.slice(0, 4)).toEqual([
        { index: 1, added: [V3_SOURCE.id], removed: [] }, { index: 2, added: [other.id], removed: [] },
        { index: 3, added: [third.id], removed: [] }, { index: 4, added: [], removed: [V3_SOURCE.id] },
      ]);
      return events.slice(4);
    };
    expect(await read(list(V3_SOURCE, other, third))).toEqual([{ index: 7, added: [V3_SOURCE.id], removed: [] }]);
    // The same steps in changes of their own: each source did leave and return.
    expect(await read(list(third), list(), list(V3_SOURCE), list(V3_SOURCE, other), list(V3_SOURCE, other, third))).toEqual([
      { index: 5, added: [], removed: [other.id] }, { index: 6, added: [], removed: [third.id] },
      { index: 7, added: [V3_SOURCE.id], removed: [] }, { index: 8, added: [other.id], removed: [] }, { index: 9, added: [third.id], removed: [] },
    ]);
  });

  it("names every source when an import of several is undone and redone within one event", async () => {
    const all = [V3_SOURCE, other, ...["dddddddd-dddd-4ddd-8ddd-dddddddddddd", "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"].map((id) => ({ ...V3_SOURCE, id }))];
    const list = (sources: unknown[]): V3Edit => (s) => s.tr.setDocAttribute("sources", sources);
    const { segments, head } = await buildRecordV3([[list(all), [list([]), list(all)]]]);
    expect(JSON.parse(segments[0]!).events).toHaveLength(2);
    const ids = all.map(({ id }) => id);
    expect(await history({ startDocument: V3_START_JCS, segments, head, resumeDocuments: {} })).toEqual({
      end: "complete",
      events: [
        ...ids.map((id, i) => ({ index: i + 1, added: [id], removed: [] })),
        ...ids.map((id, i) => ({ index: i + 5, added: [], removed: [id] })),
        ...ids.map((id, i) => ({ index: i + 9, added: [id], removed: [] })),
      ],
    });
  });

  it("counts the source step alone when a citation and footnote follow in the same event", async () => {
    const { segments, head } = await buildRecordV3([[citeAndFootnote]]);
    expect((await history({ startDocument: V3_START_JCS, segments, head, resumeDocuments: {} })).events)
      .toEqual([{ index: 1, added: [V3_SOURCE.id], removed: [] }]);
  });

  it("attributes no additions to a start or resume snapshot and stops without a checkpoint", async () => {
    const r = await buildRecordV3([[typeAt(1, "A")], [add], [typeAt(2, "B"), remove]]);
    const snapshot = tiptapToCanonicalV3(r.ends[1]!.toJSON());
    if (!snapshot.ok) throw new Error("invalid fixture snapshot");
    const checkpoint = canonicalizeJcs(snapshot.doc);
    // Omit the middle segment in which the source was registered.
    const last = (predecessorSegmentHash: string | null) => canonicalizeJcs({ ...JSON.parse(r.segments[2]!), predecessorSegmentHash });
    const tail = last(null);
    expect(await history({
      startDocument: checkpoint, segments: [tail], resumeDocuments: {},
      head: { segmentCount: 1, segmentHash: await sha256WebCrypto(tail) },
    })).toEqual({ end: "complete", events: [{ index: 2, added: [], removed: [V3_SOURCE.id] }] });

    const next = last(r.hashes[0]!);
    const broken = {
      startDocument: V3_START_JCS, segments: [r.segments[0]!, next],
      head: { segmentCount: 2, segmentHash: await sha256WebCrypto(next) },
    };
    expect(await history({ ...broken, resumeDocuments: {} })).toEqual({ end: "stopped", events: [] });
    expect(await history({ ...broken, resumeDocuments: { [await sha256WebCrypto(checkpoint)]: checkpoint } }))
      .toEqual({ end: "complete", events: [{ index: 3, added: [], removed: [V3_SOURCE.id] }] });
  });
});
