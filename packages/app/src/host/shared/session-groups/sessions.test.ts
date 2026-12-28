import { expect, it } from "vitest";

import { writingSessions } from "./sessions";

const at = (hhmm: string, day = 5) => `2026-10-0${day}T${hhmm}:00.000Z`;
const seen = (from: string, to: string, day?: number) => ({ from: at(from, day), to: at(to, day) });
const places = (segments: Parameters<typeof writingSessions>[0]) => writingSessions(segments).map((s) => [s.firstIndex, s.lastIndex]);

it("ends a session only by a pause longer than thirty minutes", () => {
  expect(places([seen("08:00", "08:10"), seen("08:40", "08:50"), seen("09:21", "09:30")])).toEqual([[0, 1], [2, 2]]);
});

it("numbers the sessions from 1 and gives their own minutes", () => {
  expect(writingSessions([seen("08:00", "08:10"), seen("08:12", "08:20"), seen("08:00", "08:05", 6)])).toEqual([
    { number: 1, firstIndex: 0, lastIndex: 1, startedAt: at("08:00"), endedAt: at("08:20") },
    { number: 2, firstIndex: 2, lastIndex: 2, startedAt: at("08:00", 6), endedAt: at("08:05", 6) },
  ]);
});

it("keeps two tabs and a clock that moved back in one session", () => {
  expect(writingSessions([seen("08:20", "08:40"), seen("08:10", "08:30"), seen("08:00", "08:05")])).toMatchObject([{ firstIndex: 0, lastIndex: 2, startedAt: at("08:00"), endedAt: at("08:40") }]);
});

it("does not end a session at midnight, and an empty record has none", () => {
  expect(places([seen("23:50", "23:58"), seen("00:05", "00:20", 6)])).toEqual([[0, 1]]);
  expect(writingSessions([])).toEqual([]);
});
