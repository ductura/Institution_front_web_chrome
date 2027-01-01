import { formatDate, formatDateTime } from "@ductura/ui";
import { describe, expect, it } from "vitest";

import { DEFAULT_STAMP, dateOptions, formatDeadline, regionOf, zoneOffset, type Stamp } from "../settings/region/region";
import { aboutTime, entryWho } from "./comments/model";
import { matchRows } from "../shared/provenance/match-model";
import { FAKE_FINDING } from "../shared/provenance/fake-match";
import { rowsOf as eventRows } from "./review/event-log/model";
import { rowsOf as rhythmRows } from "./review/rhythm/model";
import { stateOf } from "./work/review/model";
import { givenRows, importantPlaces, noteRows, seenText } from "./work/review/pg-model";
import { longDay } from "./questionnaire/Questionnaires";

// POST-WEB-REGIJA-DATUMI-3: teacher models take the person's region as a `Stamp`; without one they write the defaults.
const london = regionOf({ timeZone: "Europe/London", dateFormat: "yyyy-mm-dd", timeFormat: "12h" });
const stamp: Stamp = {
  date: (i) => formatDate(i, "hr", dateOptions(london)),
  dateTime: (i) => formatDateTime(i, "hr", dateOptions(london)),
  deadline: (i) => formatDeadline(i, "hr", london),
  offset: (i) => zoneOffset(i, london.timeZone),
};
const AT = "2026-12-20T10:00:00.000Z";
const OLD_DEFAULT = formatDateTime(AT, "hr");

describe("teacher models follow the region stamp", () => {
  it("rhythm and event-log rows", () => {
    const burst = [{ id: "b1", gapsMs: [1], recordedAt: AT }];
    expect(rhythmRows(burst)[0]!.at).toBe(OLD_DEFAULT);
    expect(rhythmRows(burst, stamp)[0]!.at).toBe(stamp.dateTime(AT));
    const segment = [{ events: [{ source: "typing", steps: [] }], observedStartedAt: AT, observedEndedAt: AT }] as never;
    expect(eventRows(segment)[0]!.time).toContain(OLD_DEFAULT);
    expect(eventRows(segment, stamp)[0]!.time).toContain(stamp.dateTime(AT));
    expect(eventRows(segment, stamp)[0]!.time).not.toContain(OLD_DEFAULT);
  });

  it("comment author line and assistant-match rows", () => {
    const comment = { isOwn: true, role: "teacher", createdWindow: AT } as const;
    expect(entryWho(comment)).toBe(`Vi, ${aboutTime(OLD_DEFAULT)}`);
    expect(entryWho(comment, stamp)).toBe(`Vi, ${aboutTime(stamp.dateTime(AT))}`);
    expect(matchRows([FAKE_FINDING])[0]!.recorded).toBe(DEFAULT_STAMP.dateTime(FAKE_FINDING.recordedAt));
    expect(matchRows([FAKE_FINDING], stamp)[0]!.recorded).toBe(stamp.dateTime(FAKE_FINDING.recordedAt));
  });

  it("review header, places, notes and given rows", () => {
    const header = { facts: { studentName: "Student A", state: "nije_predano", receipt: null }, context: { course: "K", title: "T", workType: "essay", dueAt: AT }, grade: "eligible" } as never;
    expect(stateOf(header)).toContain(OLD_DEFAULT);
    expect(stateOf(header, stamp)).toContain(stamp.dateTime(AT));
    const summary = { pastes: { listed: [{ at: { from: AT }, characters: 3 }] }, gaps: { items: [] } } as never;
    expect(importantPlaces(summary, null)[0]!.when).toBe(OLD_DEFAULT);
    expect(importantPlaces(summary, null, stamp)[0]!.when).toBe(stamp.dateTime(AT));
    const note = [{ id: "a", eventId: "e1", kind: "dispute", text: "Ogledno.", createdWindow: AT }] as never;
    expect(noteRows(note)[0]!.head).toContain(OLD_DEFAULT);
    expect(noteRows(note, stamp)[0]!.head).toContain(stamp.dateTime(AT));
    const draft = [{ id: "d1", body: "Nacrt.", state: "draft", savedAt: AT }] as never;
    expect(givenRows([], draft)[0]!.when).toBe(OLD_DEFAULT);
    expect(givenRows([], draft, stamp)[0]!.when).toBe(stamp.dateTime(AT));
    const row = { seenable: true, commentId: "c1" } as never;
    const seen = new Map([["c1", AT]]);
    expect(seenText(row, seen)).toContain(OLD_DEFAULT);
    expect(seenText(row, seen, stamp)).toContain(stamp.dateTime(AT));
  });

  it("questionnaire day keeps its date-only meaning", () => {
    expect(longDay("2026-11-12")).toBe("12. studenoga 2026.");
    expect(longDay("2026-11-12", stamp)).toBe("2026-11-12");
    expect(longDay("nije datum", stamp)).toBe("nije datum");
  });
});
