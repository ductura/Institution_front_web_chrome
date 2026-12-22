// NF-A-MENTOR-ZAMJENA-WEB: the reads and writes of the mentor's substitute. Every id, name and date is invented.
import { describe, expect, it } from "vitest";

import {
  asMentor, asStudent, asSubstitute, canEnd, endSubstitution, fullName, periodBody, periodText, proposeSubstitution, readSubstitutions,
  type SubstitutionCall,
} from "./substitution";
import { stubCall, type LooseReply } from "../../shared/api-call-stub";

const SUB = "00000000-0000-4000-8000-0000000a7a01";
const MENTORSHIP = "00000000-0000-4000-8000-0000000a7b01";
const row = (n: number, over: Record<string, unknown> = {}) => ({
  substitutionId: `00000000-0000-4000-8000-0000000a7c0${n}`, part: "mentor", mentorshipId: MENTORSHIP, assignmentId: null, studentId: null,
  workType: "master_thesis", mentorId: "00000000-0000-4000-8000-0000000a7d01", mentorName: { givenName: "Marija", familyName: "Ogledna" },
  substituteId: SUB, substituteName: { givenName: "Petar", familyName: "Primjerni" }, startsAt: "2027-02-01T00:00:00.000Z",
  endsAt: "2027-03-01T00:00:00.000Z", status: "pending", proposedAt: "2027-01-10T10:00:00.000Z", decidedAt: null, endedAt: null, ...over,
});
const answering = (answer: LooseReply | Error) => stubCall<SubstitutionCall>(async () => {
  if (answer instanceof Error) throw answer;
  return answer;
});

describe("readSubstitutions", () => {
  it("reads every row of the contract", async () => {
    const read = await readSubstitutions(answering({ ok: true, status: 200, body: { substitutions: [row(1), row(2, { part: "substitute", assignmentId: SUB })] } }));
    expect(read.kind).toBe("ready");
    if (read.kind === "ready") expect(read.items.map((i) => i.part)).toEqual(["mentor", "substitute"]);
  });
  it("an empty list is ready and empty, not unavailable", async () => {
    expect(await readSubstitutions(answering({ ok: true, status: 200, body: { substitutions: [] } }))).toEqual({ kind: "ready", items: [] });
  });
  it("one row off the contract makes the whole read unavailable, never a shorter list", async () => {
    for (const bad of [row(1, { status: "unknown" }), row(2, { startsAt: "not a date" }), row(3, { substituteName: { givenName: 1 } }), row(4, { part: "other" }), "text"]) {
      expect(await readSubstitutions(answering({ ok: true, status: 200, body: { substitutions: [row(5), bad] } }))).toEqual({ kind: "unavailable" });
    }
  });
  it("401 is signed out; any other failure, an odd body and a broken connection are unavailable", async () => {
    expect(await readSubstitutions(answering({ ok: false, status: 401, code: "unauthorized" }))).toEqual({ kind: "signedOut" });
    expect(await readSubstitutions(answering({ ok: false, status: 503, code: "unavailable" }))).toEqual({ kind: "unavailable" });
    expect(await readSubstitutions(answering({ ok: true, status: 200, body: { substitutions: "x" } }))).toEqual({ kind: "unavailable" });
    expect(await readSubstitutions(answering({ ok: true, status: 204, body: {} }))).toEqual({ kind: "unavailable" });
    expect(await readSubstitutions(answering(new Error("offline")))).toEqual({ kind: "unavailable" });
  });
});

describe("periodBody", () => {
  it("takes both chosen days as days of the substitution (the end is the start of the day after)", () => {
    const check = periodBody({ substituteId: ` ${SUB.toUpperCase()} `, from: "2027-02-01", to: "2027-02-28" });
    expect(check.ok).toBe(true);
    if (check.ok) {
      expect(check.body.substituteId).toBe(SUB);
      expect(new Date(check.body.startsAt)).toEqual(new Date("2027-01-31T23:00:00Z"));
      expect(new Date(check.body.endsAt)).toEqual(new Date("2027-02-28T23:00:00Z"));
    }
  });
  it("one day is a period of one day", () => {
    const check = periodBody({ substituteId: SUB, from: "2027-02-01", to: "2027-02-01" });
    expect(check.ok && Date.parse(check.body.endsAt) - Date.parse(check.body.startsAt) > 0).toBe(true);
  });
  it("refuses a bad identifier, a missing or impossible day, an end before the start and a period over 366 days", () => {
    expect(periodBody({ substituteId: "nije-sifra", from: "2027-02-01", to: "2027-02-02" })).toEqual({ ok: false, problem: "substitute" });
    expect(periodBody({ substituteId: SUB, from: "", to: "2027-02-02" })).toEqual({ ok: false, problem: "period" });
    expect(periodBody({ substituteId: SUB, from: "2027-02-30", to: "2027-03-02" })).toEqual({ ok: false, problem: "period" });
    expect(periodBody({ substituteId: SUB, from: "2027-02-05", to: "2027-02-04" })).toEqual({ ok: false, problem: "period" });
    expect(periodBody({ substituteId: SUB, from: "2027-01-01", to: "2028-01-02" })).toEqual({ ok: false, problem: "tooLong" });
    expect(periodBody({ substituteId: SUB, from: "2027-01-01", to: "2028-01-01" }).ok).toBe(true);
  });
});

describe("proposeSubstitution and endSubstitution", () => {
  const body = { substituteId: SUB, startsAt: "2027-02-01T00:00:00.000Z", endsAt: "2027-03-01T00:00:00.000Z" };
  it("only a 201 pending proposal counts as sent", async () => {
    const seen: unknown[] = [];
    const call = stubCall<SubstitutionCall>(async (id, input) => { seen.push({ id, params: input.params, body: input.body }); return { ok: true, status: 201, body: { substitutionId: row(1).substitutionId, status: "pending" } }; });
    expect(await proposeSubstitution(call, MENTORSHIP, body)).toEqual({ kind: "proposed", substitutionId: row(1).substitutionId });
    expect(seen).toEqual([{ id: "mentorship.substitution.post", params: { mentorshipId: MENTORSHIP }, body }]);
    expect(await proposeSubstitution(answering({ ok: true, status: 200, body: {} }), MENTORSHIP, body)).toEqual({ kind: "unknown" });
    expect(await proposeSubstitution(answering({ ok: true, status: 201, body: { substitutionId: "x", status: "pending" } }), MENTORSHIP, body)).toEqual({ kind: "unknown" });
  });
  it("says what the server said, and an unreadable mentorship id is not even sent", async () => {
    const outcome = (status: number) => proposeSubstitution(answering({ ok: false, status, code: "x" }), MENTORSHIP, body);
    expect(await outcome(401)).toEqual({ kind: "signedOut" });
    expect(await outcome(404)).toEqual({ kind: "notFound" });
    expect(await outcome(409)).toEqual({ kind: "overlap" });
    expect(await outcome(422)).toEqual({ kind: "invalid" });
    expect(await outcome(500)).toEqual({ kind: "unknown" });
    expect(await proposeSubstitution(answering(new Error("offline")), MENTORSHIP, body)).toEqual({ kind: "unknown" });
    let sent = 0;
    expect(await proposeSubstitution(stubCall<SubstitutionCall>(async () => { sent++; return { ok: false, status: 500, code: "x" }; }), "../x", body)).toEqual({ kind: "notFound" });
    expect(sent).toBe(0);
  });
  it("ending: only a 200 ended counts; 409 is already over; 404 is gone", async () => {
    const id = row(1).substitutionId;
    expect(await endSubstitution(answering({ ok: true, status: 200, body: { substitutionId: id, status: "ended" } }), id)).toEqual({ kind: "ended" });
    expect(await endSubstitution(answering({ ok: true, status: 200, body: { substitutionId: id, status: "active" } }), id)).toEqual({ kind: "unknown" });
    expect(await endSubstitution(answering({ ok: false, status: 409, code: "conflict" }), id)).toEqual({ kind: "over" });
    expect(await endSubstitution(answering({ ok: false, status: 404, code: "not_found" }), id)).toEqual({ kind: "notFound" });
    expect(await endSubstitution(answering({ ok: false, status: 401, code: "unauthorized" }), id)).toEqual({ kind: "signedOut" });
    expect(await endSubstitution(answering(new Error("offline")), id)).toEqual({ kind: "unknown" });
    expect(await endSubstitution(answering({ ok: true, status: 200, body: {} }), "nije-id")).toEqual({ kind: "notFound" });
  });
});

describe("what each person sees", () => {
  const parse = async (rows: unknown[]) => {
    const read = await readSubstitutions(answering({ ok: true, status: 200, body: { substitutions: rows } }));
    if (read.kind !== "ready") throw new Error("not ready");
    return read.items;
  };
  it("splits the rows by the part the person has, newest start first", async () => {
    const items = await parse([
      row(1, { startsAt: "2027-02-01T00:00:00.000Z" }), row(2, { startsAt: "2027-05-01T00:00:00.000Z", endsAt: "2027-06-01T00:00:00.000Z" }),
      row(3, { part: "substitute", status: "active" }), row(4, { part: "student", status: "scheduled" }), row(5, { part: "student", status: "declined" }),
    ]);
    expect(asMentor(items).map((i) => i.substitutionId.slice(-1))).toEqual(["2", "1"]);
    expect(asSubstitute(items).map((i) => i.substitutionId.slice(-1))).toEqual(["3"]);
    expect(asStudent(items).map((i) => i.substitutionId.slice(-1))).toEqual(["4"]);
  });
  it("a proposal can be ended until it is over", () => {
    expect(["pending", "scheduled", "active"].every((status) => canEnd({ status: status as "pending" }))).toBe(true);
    expect(["expired", "declined", "ended"].some((status) => canEnd({ status: status as "ended" }))).toBe(false);
  });
  it("names and the period read as the server gives them", () => {
    expect(fullName({ givenName: "Petar", familyName: "Primjerni" })).toBe("Petar Primjerni");
    expect(fullName(null)).toBeNull();
    expect(fullName({ givenName: " ", familyName: "" })).toBeNull();
    const start = "2027-01-31T23:00:00.000Z"; // midnight in Zagreb
    const end = "2027-02-28T23:00:00.000Z";
    expect(periodText(start, end)).toBe("1. 2. 2027. – 28. 2. 2027.");
    expect(periodText("nije datum", end)).toBe("");
  });
});
