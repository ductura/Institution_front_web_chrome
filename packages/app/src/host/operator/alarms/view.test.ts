import { describe, expect, it } from "vitest";

import type { Alarm, Incident, JournalEntry } from "./read";
import { checkForm, isEmpty, journalOf, openIncidentOf, sortAlarms, sortIncidents } from "./view";

const A = (n: number, over: Partial<Alarm> = {}): Alarm => ({
  alarmId: `00000000-0000-4000-8000-00000000000${n}`, kind: "ready_queue", category: "operational",
  firstRaisedAt: "2026-12-01T08:00:00.000Z", lastRaisedAt: `2026-12-01T09:0${n}:00.000Z`, raiseCount: 1, resolvedAt: null, acknowledgedAt: null, acknowledgedBy: null, ...over,
});
const I = (n: number, over: Partial<Incident> = {}): Incident => ({
  incidentId: `10000000-0000-4000-8000-00000000000${n}`, institutionId: null, alarmId: null, state: "investigating", publicMessage: null,
  openedAt: "2026-12-01T09:00:00.000Z", updatedAt: `2026-12-01T10:0${n}:00.000Z`, resolvedAt: null, ...over,
});
const ACK = { acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: "20000000-0000-4000-8000-000000000001" };

describe("alarmi: redoslijed", () => {
  it("otvoreni na vrhu, nepotvrđeni prije potvrđenih, riješeni zadnji", () => {
    const resolved = A(1, { resolvedAt: "2026-12-01T12:00:00.000Z" });
    const acked = A(9, ACK);
    const fresh = A(2);
    const older = A(4);
    const { open, resolved: done } = sortAlarms([resolved, acked, older, fresh]);
    expect(open.map((a) => a.alarmId)).toEqual([older.alarmId, fresh.alarmId, acked.alarmId]);
    expect(done).toEqual([resolved]);
  });

  it("prazan ulaz daje prazne popise", () => {
    expect(sortAlarms([])).toEqual({ open: [], resolved: [] });
    expect(isEmpty({ alarms: [], incidents: [], journal: [], truncated: false })).toBe(true);
  });
});

describe("incidenti", () => {
  it("nerazriješeni incident alarma; riješeni se ne računa, tuđi alarm nema incident", () => {
    const alarm = A(1);
    expect(openIncidentOf(alarm.alarmId, [I(1, { alarmId: alarm.alarmId, state: "resolved" })])).toBeNull();
    expect(openIncidentOf(alarm.alarmId, [I(2, { alarmId: A(2).alarmId })])).toBeNull();
    const open = I(3, { alarmId: alarm.alarmId, state: "monitoring" });
    expect(openIncidentOf(alarm.alarmId, [open])).toBe(open);
  });

  it("nerazriješeni prvi, pa najnovija izmjena", () => {
    const done = I(1, { state: "resolved" });
    const a = I(2);
    const b = I(3);
    expect(sortIncidents([done, a, b]).map((i) => i.incidentId)).toEqual([b.incidentId, a.incidentId, done.incidentId]);
  });

  it("bilješke samo svog incidenta, najnovije prve", () => {
    const e = (id: string, incidentId: string, at: string): JournalEntry => ({ entryId: id, kind: "incident_updated", alarmId: null, incidentId, state: null, note: "n", publicMessage: null, operatorId: "20000000-0000-4000-8000-000000000001", at });
    const list = [e("1", "x", "2026-12-01T10:00:00.000Z"), e("2", "y", "2026-12-01T11:00:00.000Z"), e("3", "x", "2026-12-01T12:00:00.000Z")];
    expect(journalOf("x", list).map((v) => v.entryId)).toEqual(["3", "1"]);
    expect(journalOf("z", list)).toEqual([]);
  });
});

describe("obrazac", () => {
  it("bilješka je obavezna i ograničena, poruka ustanovama također", () => {
    expect(checkForm("  ", "")).toBe("noteRequired");
    expect(checkForm("a".repeat(2001), "")).toBe("noteTooLong");
    expect(checkForm("ok", "b".repeat(501))).toBe("messageTooLong");
    expect(checkForm("ok", "")).toBeNull();
  });
});
