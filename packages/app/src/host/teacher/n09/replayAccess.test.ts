import { describe, expect, it } from "vitest";
import type { ReplaySession } from "@/client/replay";
import { accessLogDaysOf, type AccessLogEntry } from "../../student/access-log/days";
import { replayAccessDays } from "./replayAccess";

const session = (number: number, startedAt: string, endedAt = startedAt): ReplaySession =>
  ({ number, firstIndex: number - 1, lastIndex: number - 1, startedAt, endedAt });
const opening = (id: string, at: string): AccessLogEntry =>
  ({ id, at, surface: "replay", role: "mentor", reader: null });
const page = (...rows: AccessLogEntry[]) => ({
  documentId: "work",
  log: { kind: "ok" as const, days: accessLogDaysOf(rows), next: null, continued: false },
});

describe("the student's access log alongside the replay", () => {
  it("uses the Zagreb start day, even for writing across midnight, and keeps days without sessions", () => {
    const sessions = [
      session(1, "2026-07-12T21:59:00Z", "2026-07-12T22:10:00Z"),
      session(2, "2026-07-12T22:15:00Z"),
      session(3, "2026-07-13T10:00:00Z"),
      session(4, "2026-07-14T10:00:00Z"),
    ];
    const log = page(opening("a", "2026-07-12T21:55:00Z"), opening("b", "2026-07-12T22:00:00Z"), opening("c", "2026-07-15T10:00:00Z"));
    const days = replayAccessDays("work", sessions, log)!;
    expect(days.map(d => [d.key, d.starts.map(s => s.number)])).toEqual([
      ["2026-07-15", []], ["2026-07-13", [2, 3]], ["2026-07-12", [1]],
    ]);
    expect(days.map(d => d.entries)).toEqual(log.log.days.map(d => d.entries));
  });

  it("keeps both openings during the repeated autumn hour without assigning either to a session", () => {
    const log = page(opening("a", "2026-10-25T00:10:00Z"), opening("b", "2026-10-25T01:10:00Z"));
    const days = replayAccessDays("work", [session(1, "2026-10-25T01:10:00Z")], log)!;
    expect(days[0]!.entries.map(row => [row.id, row.from])).toEqual([["b", "02:10"], ["a", "02:10"]]);
    expect(days[0]!.entries).toBe(log.log.days[0]!.entries);
  });

  it("distinguishes an empty page from a stale response or a failed read", () => {
    expect(replayAccessDays("work", [], page())).toEqual([]);
    expect(replayAccessDays("other", [], page(opening("a", "2026-11-12T11:00:00Z")))).toBeNull();
    for (const kind of ["notFound", "signedOut", "unavailable"] as const) {
      expect(replayAccessDays("work", [], { documentId: "work", log: { kind } })).toBeNull();
    }
  });
});
