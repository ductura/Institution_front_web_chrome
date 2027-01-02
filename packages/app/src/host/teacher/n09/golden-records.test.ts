import { beforeAll, describe, expect, it } from "vitest";

import { GOLDEN_IDS, goldenRecord, type GoldenId, type GoldenRecord } from "@/client/replay-record/golden-records.fixture";
import { buildReplayPlayer, type ReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";

import { placeVersions, versionsAt, type DrawingVersion } from "./drawing-versions";
import { kindCounts, lookKinds } from "./kinds";
import { sessionSpans } from "./model";
import { changeTexts } from "./panel-model";
import { storyOf } from "./story-rows";
import { shownRecord } from "./shown-record";
import { bigPastes, historiesOf, marksOf, railMarksOf } from "./video";

// R-141, R-167: dictation, a team, a technical work and a lost connection are ordinary writing, so the replay marks nothing in
// them. A new rule that points at any of these records fails here first.
type Player = Extract<ReplayPlayer, { ok: true }>;
const read = new Map<GoldenId, { golden: GoldenRecord; original: Player; shownOf: (index: number) => number; player: Player }>();
beforeAll(async () => {
  for (const id of GOLDEN_IDS) {
    const golden = await goldenRecord(id);
    const player = await buildReplayPlayer(golden.record, createBrowserReplayStepsV4());
    if (!player.ok) throw new Error(player.reason);
    const shown = shownRecord(player, golden.sessions);
    read.set(id, { golden, original: player, shownOf: shown.shownOf, player: shown.player });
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

it("reads each changed cell of the technical table at its own row and column in the story only", () => {
  const { golden, player } = read.get("technical")!;
  const histories = historiesOf(changesOf(player), player.paragraphHistory);
  const original = changeTexts(histories).get(11);
  const rows = storyOf(player, golden.sessions).flatMap(day => day.rows);
  expect(rows.find(row => row.row === "change" && row.first === 11)).toMatchObject({
    first: 11, last: 11, kind: "add", removed: "",
    inserted: "Redak 1, stupac 1, Masa. Redak 1, stupac 2, Sila. Redak 2, stupac 1, 2. Redak 2, stupac 2, 19,6. Redak 3, stupac 1, 4. Redak 3, stupac 2, 39,2.",
  });
  expect(changeTexts(histories).get(11)).toEqual(original);
  expect(original?.inserted).toBe("MasaSila219,6439,2");
});

describe("the drawing kept beside the built record", () => {
  const PREVIEW = { mediaType: "image/png", byteSize: 4, sha256: "a".repeat(64) } as const;
  const placed = (change?: (version: DrawingVersion) => DrawingVersion) => {
    const { golden, original, shownOf } = read.get("built")!;
    const versions = golden.drawings.map((drawing): DrawingVersion => ({ ...drawing, summary: null, preview: PREVIEW }));
    return placeVersions(change ? versions.map(change) : versions, original, shownOf);
  };

  it("shows no version, then the first and then the second, in the order of the writing", () => {
    const { player } = read.get("built")!;
    const versions = placed();
    const states = Array.from({ length: player.total + 1 }, (_, n) => versionsAt(versions, n).map((v) => v.version).join());
    expect(states.filter((state, n) => n === 0 || state !== states[n - 1])).toEqual(["", "1", "2"]);
    // Each stands behind the last change of the segment the server had before it.
    const last = (segment: number) => changesOf(player).filter((c) => c.segment === segment).at(-1)!.index;
    expect(versions.map((v) => v.after)).toEqual([last(0), last(2)]);
  });

  it("puts a version from before the first segment at the start, and says when the record does not hold its place", () => {
    const start = placed((v) => ({ ...v, afterSegmentHash: null }));
    expect(start.map((v) => v.after)).toEqual([0, 0]);
    expect(versionsAt(start, 0).map((v) => v.version)).toEqual([2]);
    const unknown = placed((v) => v.version === 2 ? { ...v, afterSegmentHash: "0".repeat(64) } : v);
    expect(unknown.map((v) => v.after === null)).toEqual([false, true]);
    expect(versionsAt(unknown, read.get("built")!.player.total).map((v) => v.version)).toEqual([1]);
  });
});
