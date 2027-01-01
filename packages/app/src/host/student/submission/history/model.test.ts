// NF-3 PR-13, PR-15: the student's history read over the contract's own vectors, and the rows of "Moje predaje".
import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../../../src/client/api";
import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { findForbiddenTerms } from "../../../../../../../scripts/forbidden-terms/terms.ts";
import { readStudentHistory, type HistoryCall, type HistoryEvent } from "./contract";
import { historyText } from "./messages.hr";
import { historyRows, lastIsWithdrawal } from "./model";
import { stubCall } from "../../../shared/api-call-stub";

const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const vector = (name: string) => (vectors as { route: string; name: string; response: { status: number; body: unknown } }[])
  .find((v) => v.route === "student.submission-history.get" && v.name === name)!;
const answering = (name: string): HistoryCall => stubCall<HistoryCall>(async () => {
  const { status, body } = vector(name).response;
  return status === 200 ? { ok: true, status, body } : { ok: false, status, code: (body as { code: string }).code };
});

describe("student.submission-history.get (PO-38, PO-39)", () => {
  it("reads the contract's history: two submissions, the first withdrawn, and the switch", async () => {
    const read = await readStudentHistory(answering("history"), ASSIGNMENT);
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.history.withdrawalAllowed).toBe(true);
    expect(read.history.events.map((e) => e.kind)).toEqual(["submission", "withdrawal", "submission"]);
    const withdrawal = read.history.events[1] as Extract<HistoryEvent, { kind: "withdrawal" }>;
    expect(withdrawal.receipt?.payload.receiptSchema).toBe("ductus-submission-withdrawal-receipt-v1");
  });

  it("reads a team submission that carries the team confirmation time (contract 1.331.0)", async () => {
    const read = await readStudentHistory(answering("team-history"), ASSIGNMENT);
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.history.events.map((e) => e.kind)).toEqual(["submission"]);
    expect(historyRows(read.history.events)[0]?.team).toBe("Predaja tima. Vaša potvrda zabilježena je 20. 12. 2026. u 22:14.");
  });

  it("reads one's own submissions, where the server sends teamConfirmedAt as null on every one", async () => {
    const { body } = vector("history").response as { body: { events: { kind: string }[] } };
    const withNull = { ...body, events: body.events.map((e) => (e.kind === "submission" ? { ...e, teamConfirmedAt: null } : e)) };
    const read = await readStudentHistory(stubCall<HistoryCall>(async () => ({ ok: true, status: 200, body: withNull })), ASSIGNMENT);
    expect(read.kind).toBe("ready");
    // null is one's own work or a member who joined later: the row must not guess which.
    if (read.kind === "ready") expect(historyRows(read.history.events).every((r) => !("team" in r))).toBe(true);
  });

  it("reads an empty history and a switched-off withdrawal", async () => {
    expect(await readStudentHistory(answering("empty"), ASSIGNMENT)).toMatchObject({ kind: "ready", history: { withdrawalAllowed: false, events: [] } });
  });

  it("never reads a failure as an empty history", async () => {
    expect(await readStudentHistory(answering("unauthorized"), ASSIGNMENT)).toEqual({ kind: "session-expired" });
    expect(await readStudentHistory(answering("not-found"), ASSIGNMENT)).toEqual({ kind: "nepoznato" });
    expect(await readStudentHistory(answering("unavailable"), ASSIGNMENT)).toEqual({ kind: "nepoznato" });
    expect(await readStudentHistory(stubCall<HistoryCall>(async () => ({ ok: true, status: 200, body: { withdrawalAllowed: true, events: [] } })), ASSIGNMENT)).toEqual({ kind: "nepoznato" });
    expect(await readStudentHistory(async () => { throw new Error("offline"); }, ASSIGNMENT)).toEqual({ kind: "nepoznato" });
    expect(await readStudentHistory(answering("history"), "nije-id")).toEqual({ kind: "nepoznato" });
  });
});

// GR-23-SRV (srv#2273): the members of a team on the caller's own history. Nothing shows them yet; they must only not
// make the history unreadable. The server leaves the field out; it never sends null.
describe("teamMembers in the history (GR-23)", () => {
  type Body = { events: Record<string, unknown>[] };
  const original = vector("team-history").response.body as Body;
  const member = { givenName: "Ogledna", familyName: "Prva", submitted: true, confirmedAt: "2026-12-20T21:00:00.000Z" };
  const other = { givenName: null, familyName: null, submitted: false, confirmedAt: "2026-12-20T21:05:00.000Z" };
  const withMembers = (teamMembers: unknown) => ({ ...original, events: original.events.map((e) => ({ ...e, teamMembers })) });

  // Both readers check the answer: the shared client, then the history's own check.
  async function read(body: unknown) {
    const api = createApi({
      baseUrl: "https://app.test",
      fetchImpl: async () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } }),
    });
    const sent = await api("student.submission-history.get", { params: { assignmentId: ASSIGNMENT }, query: undefined, body: undefined });
    const history = await readStudentHistory(api, ASSIGNMENT);
    return [sent.ok, history.kind];
  }

  it.each([
    ["left out", original],
    ["filled, one name no longer stored", withMembers([member, other])],
    ["a name of the longest length the server sends", withMembers([{ ...member, familyName: "Ž".repeat(255) }])],
    ["a whole team of six", withMembers(Array.from({ length: 6 }, () => other))],
  ])("reads the history with the members %s", async (_, body) => {
    expect(await read(body)).toEqual([true, "ready"]);
  });

  it.each([
    ["an empty list", withMembers([])],
    ["null, which the server never sends", withMembers(null)],
    ["seven members", withMembers(Array.from({ length: 7 }, () => other))],
    ["a member with a field the contract does not name", withMembers([{ ...member, principalId: ASSIGNMENT }])],
    ["a name over the limit", withMembers([{ ...member, familyName: "a".repeat(256) }])],
    ["members on a withdrawal", { ...(vector("history").response.body as Body), events: (vector("history").response.body as Body).events.map((e) => e.kind === "withdrawal" ? { ...e, teamMembers: [member] } : e) }],
  ])("still refuses %s", async (_, body) => {
    expect(await read(body)).toEqual([false, "nepoznato"]);
  });
});

const sub = (attempt: number, id: string, at: string, afterDeadline = false): HistoryEvent =>
  ({ kind: "submission", id, attempt, submissionId: id, revision: attempt + 2, at, afterDeadline });
const wd = (attempt: number, of: string, at: string): HistoryEvent =>
  ({ kind: "withdrawal", id: `${of.slice(0, -2)}ff`, attempt, submissionId: of, revision: attempt + 2, at, receipt: null });
const A = "00000000-0000-4000-8000-0000000000b1";
const B = "00000000-0000-4000-8000-0000000000b2";

describe("Moje predaje (E-11c)", () => {
  it("lists the newest submission first, the latest and the withdrawn one", async () => {
    const read = await readStudentHistory(answering("history"), ASSIGNMENT);
    if (read.kind !== "ready") throw new Error("ready expected");
    const rows = historyRows(read.history.events);
    expect(rows.map((r) => r.attempt)).toEqual([2, 1]);
    expect(rows[0]).toMatchObject({ line: "Predaja 2, 20. 12. 2026. u 23:05", state: { kind: "current" } });
    expect(rows[1]).toMatchObject({ line: "Predaja 1, 20. 12. 2026. u 22:14", state: { kind: "withdrawn", line: "Povučena 20. 12. 2026. u 22:40." } });
    expect(lastIsWithdrawal(read.history.events)).toBe(false);
  });

  it("marks a late submission and says when the newest event is a withdrawal", () => {
    const events = [sub(1, A, "2026-12-21T10:00:00.000Z", true), wd(1, A, "2026-12-21T11:00:00.000Z")];
    expect(historyRows(events)).toEqual([
      expect.objectContaining({ line: "Predaja 1, 21. 12. 2026. u 11:00, nakon roka", state: { kind: "withdrawn", line: "Povučena 21. 12. 2026. u 12:00.", receipt: null } }),
    ]);
    expect(lastIsWithdrawal(events)).toBe(true);
  });

  it("orders by time whatever order the server lists, and marks the latest recorded attempt", () => {
    const rows = historyRows([sub(2, B, "2026-12-02T10:00:00.000Z"), sub(1, A, "2026-12-01T10:00:00.000Z")]);
    expect(rows.map((r) => [r.attempt, r.state.kind])).toEqual([[2, "current"], [1, "earlier"]]);
    expect(historyRows([])).toEqual([]);
  });

  it("uses the attempt and withdrawal order to break timestamp ties", () => {
    const at = "2026-12-21T10:00:00.000Z";
    const events = [sub(2, B, at), wd(1, A, at), sub(1, A, at)];
    expect(historyRows(events).map(r => [r.attempt, r.revision, r.state.kind])).toEqual([[2, 4, "current"], [1, 3, "withdrawn"]]);
    expect(lastIsWithdrawal(events)).toBe(false);
    expect(lastIsWithdrawal([wd(2, B, at), ...events])).toBe(true);
  });

  it("holds no forbidden term", () => {
    for (const value of Object.values(historyText)) expect(findForbiddenTerms(value, "hr")).toEqual([]);
  });
});
