import { beforeAll, describe, expect, it } from "vitest";

import { GOLDEN_IDS, goldenRecord, type GoldenId, type GoldenRecord } from "@/client/replay-record/golden-records.fixture";
import { buildReplayPlayer, type ReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";

import { kindCounts, lookKinds } from "./kinds";
import { sessionSpans } from "./model";
import { changeTexts } from "./panel-model";
import { shownRecord } from "./shown-record";
import { bigPastes, historiesOf, marksOf, railMarksOf } from "./video";

// R-141, R-167: dictation, a team, a technical work and a lost connection are ordinary writing, so the replay marks nothing in
// them. A new rule that points at any of these records fails here first.
type Player = Extract<ReplayPlayer, { ok: true }>;
const read = new Map<GoldenId, { golden: GoldenRecord; player: Player }>();
beforeAll(async () => {
  for (const id of GOLDEN_IDS) {
    const golden = await goldenRecord(id);
    const player = await buildReplayPlayer(golden.record, createBrowserReplayStepsV4());
    if (!player.ok) throw new Error(player.reason);
    read.set(id, { golden, player: shownRecord(player, golden.sessions).player });
  }
});
const changesOf = (player: Player) => player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
const view = (id: GoldenId) => {
  const { golden, player } = read.get(id)!;
  const changes = changesOf(player);
  const histories = historiesOf(changes, player.paragraphHistory);
  return { golden, changes, histories, kinds: kindCounts(lookKinds(changes, changeTexts(histories))).map((c) => c.kind) };
};

describe.each(GOLDEN_IDS)("the golden record %s in the replay", (id) => {
  it("has no paste, deletion or other mark, whatever the faculty's threshold", () => {
    const { changes, histories } = view(id);
    expect(changes.length).toBeGreaterThan(0);
    expect(marksOf(histories)).toEqual([]);
    expect(railMarksOf(histories, changes)).toEqual([]);
    expect(bigPastes(marksOf(histories), 0).size).toBe(0);
  });

  it("puts every change in exactly one session", () => {
    const { golden, changes } = view(id);
    const spans = sessionSpans(golden.sessions, changes);
    expect(spans).toHaveLength(golden.sessions.length);
    expect(spans.flatMap((s) => Array.from({ length: s.last - s.first + 1 }, (_, i) => s.first + i))).toEqual(changes.map((c) => c.index));
  });
});

describe("what sets the golden records apart", () => {
  it("calls dictated text added, never typed or pasted", () => {
    expect(view("dictated").kinds).toEqual(["add"]);
  });

  it("shows two people as sessions only, with no name the record does not have", () => {
    const { golden, changes } = view("team");
    expect(golden.sessions.map((s) => s.number)).toEqual([1, 2, 3]);
    expect(changes.every((c) => !("author" in c))).toBe(true);
  });

  it("shows text written offline as one whole session at the server's minute", () => {
    const { golden } = view("offline");
    expect(golden.sessions).toEqual([{ number: 1, firstIndex: 0, lastIndex: 1, startedAt: "2026-12-09T18:30:00.000Z", endedAt: "2026-12-09T18:30:00.000Z" }]);
  });
});
