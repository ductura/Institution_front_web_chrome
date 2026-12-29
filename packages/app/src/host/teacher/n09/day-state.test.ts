import { expect, it } from "vitest";

import type { ReplaySession } from "@/client/replay";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { dayState } from "./day-state";

const session = (segment: number, start: string, end = start): ReplaySession => ({
  number: segment + 1, firstIndex: segment, lastIndex: segment,
  startedAt: start + ":00.000Z", endedAt: end + ":00.000Z",
});

const player: Extract<ReplayPlayer, { ok: true }> = {
  ok: true, end: "complete", total: 3, documentAt: () => null, documentBefore: () => null, paragraphHistory: () => [],
  entries: [0, 0, 1].map((segment, i) => ({ entry: "change", change: {
    index: i + 1, segment, source: "editor", kind: "insert", blockIds: ["a"],
  } })),
};

it.each([
  ["2026-03-29", "2026-03-29T21:59", "2026-03-29T22:00"],
  ["2026-10-25", "2026-10-25T22:59", "2026-10-25T23:00"],
])("uses the last minute of the Zagreb day %s", (day, first, second) => {
  const sessions = [session(0, first), session(1, second)];
  expect(dayState(player, sessions, day)).toMatchObject({ change: 2, earlier: false });
});

it("carries forward only a checked change within the record", () => {
  const sessions = [session(0, "2026-12-31T22:59"), session(1, "2027-01-01T23:00")];
  expect(dayState(player, sessions, "2027-01-01")).toEqual({ change: 2, date: "31. 12. 2026.", earlier: true });
  expect(dayState(player, sessions, "2027-01-02")).toMatchObject({ change: 3, earlier: false });
  for (const day of ["2026-12-30", "2027-01-03", "2026-12-32", ""]) expect(dayState(player, sessions, day)).toBeNull();
  expect(dayState(player, sessions.slice(0, 1), "2026-12-31")).toBeNull();
  expect(dayState({ ...player, end: "stopped" }, sessions, "2027-01-01")).toBeNull();
  expect(dayState({ ...player, entries: [{ entry: "gap", beforeIndex: 1, gap: "resumed" }, ...player.entries] },
    sessions, "2027-01-01")).toBeNull();
  const entries = player.entries.map(e => e.entry === "gap" ? e : { ...e, change: { ...e.change, stepsNotReceived: true as const } });
  expect(dayState({ ...player, entries }, sessions, "2027-01-01")).toBeNull();
});

it("does not invent times inside a session across midnight or reverse the record", () => {
  const first = session(0, "2026-12-31T22:59", "2026-12-31T23:01");
  expect(dayState(player, [first, session(1, "2027-01-01T10:00")], "2026-12-31")).toBeNull();
  expect(dayState(player, [first, session(1, "2026-12-31T23:00")], "2027-01-01")).toBeNull();
});
