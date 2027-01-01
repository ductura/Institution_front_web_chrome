import { describe, expect, it } from "vitest";
import type { ReplaySession } from "@/client/replay";
import { accessLogDaysOf, type AccessLogEntry } from "./days";
import { replayAccessDays, type ReplayAccessDay } from "./replayAccess";

const session = (number: number, startedAt: string, endedAt = startedAt): ReplaySession =>
  ({ number, firstIndex: number - 1, lastIndex: number - 1, startedAt, endedAt });
const opening = (id: string, at: string): AccessLogEntry =>
  ({ id, at, surface: "replay", role: "mentor", reader: null });
const page = (...rows: AccessLogEntry[]) => ({
  documentId: "work",
  cursor: null,
  log: { kind: "ok" as const, days: accessLogDaysOf(rows), next: null, continued: false },
});

const line = (days: ReplayAccessDay[] | null) =>
  days!.map(d => [d.key, d.moments.map(m => m.kind === "start" ? m.session.number : m.row.id)]);

describe("the student's access log alongside the replay", () => {
  it("puts sessions and openings in one line by time, on the Zagreb day of their start", () => {
    const sessions = [
      session(1, "2026-07-12T21:59:00Z", "2026-07-12T22:10:00Z"),
      session(2, "2026-07-12T22:15:00Z"),
      session(3, "2026-07-13T10:00:00Z"),
      session(4, "2026-07-14T10:00:00Z"),
    ];
    const log = page(opening("a", "2026-07-12T21:55:00Z"), opening("b", "2026-07-12T22:00:00Z"), opening("c", "2026-07-15T10:00:00Z"));
    expect(line(replayAccessDays("work", sessions, log))).toEqual([
      ["2026-07-15", ["c"]], ["2026-07-14", [4]], ["2026-07-13", [3, 2, "b"]], ["2026-07-12", ["a", 1]],
    ]);
  });

  it("orders an opening between two sessions of the same day", () => {
    const sessions = [session(1, "2026-11-12T09:00:00Z"), session(2, "2026-11-12T12:00:00Z")];
    expect(line(replayAccessDays("work", sessions, page(opening("a", "2026-11-12T10:30:00Z"))))).toEqual([["2026-11-12", [2, "a", 1]]]);
  });

  it("lists every session of the window below the opening, whichever minute it started in", () => {
    const sessions = [session(1, "2026-11-12T11:00:00Z"), session(2, "2026-11-12T11:04:00Z"), session(3, "2026-11-12T11:05:00Z")];
    expect(line(replayAccessDays("work", sessions, page(opening("a", "2026-11-12T11:00:00Z"))))).toEqual([["2026-11-12", [3, "a", 2, 1]]]);
  });

  it("puts each session on exactly one page of a log read in parts", () => {
    const sessions = ["08:00", "10:01", "11:59", "13:00"].map((time, i) => session(i + 1, `2026-11-12T${time}:00Z`));
    const cursor = { beforeAt: "2026-11-12T10:00:00.000Z", beforeId: "b" };
    const newer = page(opening("a", "2026-11-12T12:00:00Z"), opening("b", cursor.beforeAt));
    expect(line(replayAccessDays("work", sessions, { ...newer, log: { ...newer.log, next: cursor } }))).toEqual([["2026-11-12", [4, "a", 3, "b", 2]]]);
    expect(line(replayAccessDays("work", sessions, { ...page(opening("c", "2026-11-12T07:00:00Z")), cursor }))).toEqual([["2026-11-12", [1, "c"]]]);
    expect(line(replayAccessDays("work", sessions, { ...page(), cursor }))).toEqual([["2026-11-12", [1]]]);
  });

  it("keeps both openings during the repeated autumn hour without assigning either to a session", () => {
    const log = page(opening("a", "2026-10-25T00:10:00Z"), opening("b", "2026-10-25T01:10:00Z"));
    const days = replayAccessDays("work", [session(1, "2026-10-25T01:10:00Z")], log)!;
    expect(line(days)).toEqual([["2026-10-25", ["b", 1, "a"]]]);
  });

  it("distinguishes an empty page from a stale response or a failed read", () => {
    expect(replayAccessDays("work", [], page())).toEqual([]);
    expect(replayAccessDays("other", [], page(opening("a", "2026-11-12T11:00:00Z")))).toBeNull();
    for (const kind of ["notFound", "signedOut", "unavailable"] as const) {
      expect(replayAccessDays("work", [], { documentId: "work", cursor: null, log: { kind } })).toBeNull();
    }
  });
});
