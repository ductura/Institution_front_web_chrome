import { describe, expect, it } from "vitest";

import { actorOf, rowsOf, windowOf, type ActionLogEntry } from "./model";

const base = {
  seq: 1, at: "2026-12-10T10:00:00.000Z", actorKind: "account", actorId: null, actorRole: "teacher", actorName: null, systemJob: null,
  action: "work_read", subjectKind: "work", subjectId: null, requestId: null, sessionId: null, deviceLabel: null,
} as const satisfies ActionLogEntry;
const e = (over: Partial<ActionLogEntry>): ActionLogEntry => ({ ...base, ...over });

describe("actorOf", () => {
  it("shows name with role, role alone without a name, and never a stand-in name", () => {
    expect(actorOf(e({ actorName: { givenName: "Ana", familyName: "Izmišljena" } }))).toBe("Ana Izmišljena (nastavnik)");
    expect(actorOf(e({}))).toBe("nastavnik");
    expect(actorOf(e({ actorRole: null }))).toBe("Nepoznato");
  });
  it("own sign-in is 'Vi'; a student reading a work is not claimed to be the viewer", () => {
    expect(actorOf(e({ actorRole: "student", action: "login_succeeded" }))).toBe("Vi");
    expect(actorOf(e({ actorRole: "student", action: "work_read" }))).toBe("student");
  });
  it("the system is named with its job", () => {
    expect(actorOf(e({ actorKind: "system", actorRole: null, systemJob: "backup" }))).toBe("Sustav: sigurnosna kopija");
    expect(actorOf(e({ actorKind: "system", actorRole: null }))).toBe("Sustav");
  });
});

describe("rowsOf", () => {
  it("newest first, a repeated seq once, the grade change in words", () => {
    const rows = rowsOf([e({ seq: 1 }), e({ seq: 3, at: "2026-12-10T12:00:00.000Z", action: "grade_changed" }), e({ seq: 1 })]);
    expect(rows.map((r) => [r.seq, r.action])).toEqual([[3, "Ocjena promijenjena"], [1, "Otvoren vaš rad"]]);
  });
  it("sessions viewed and grade given have their own words", () => {
    expect(rowsOf([e({ action: "sessions_viewed" })])[0]!.action).toBe("Pregledane vaše sesije pisanja");
    expect(rowsOf([e({ action: "grade_given" })])[0]!.action).toBe("Ocjena upisana");
  });
});

describe("windowOf", () => {
  it("is the 30 days before now, in UTC", () => {
    expect(windowOf(new Date("2026-12-11T10:00:00.000Z"))).toEqual({ from: "2026-11-11T10:00:00.000Z", to: "2026-12-11T10:00:00.000Z" });
  });
});
