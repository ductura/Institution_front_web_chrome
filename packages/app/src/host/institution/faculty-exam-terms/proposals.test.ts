import { describe, expect, it } from "vitest";

import type { TermsCall } from "./model";
import { hostOf, confirmProposal, parseProposal, readProposals, rejectProposal, groupedHash } from "./proposals";

import { proposal } from "./proposals.fixture";
import { stubCall } from "../../shared/api-call-stub";
const answer = (status: number, body: unknown = {}): TermsCall => stubCall<TermsCall>(async () => (status < 400 ? { ok: true, status, body } : { ok: false, status, code: "x" }));

describe("NF-A-PRIJEDLOZI-ROKOVA-WEB: parsing", () => {
  it("accepts a complete proposal and a written window with its parent", () => {
    expect(parseProposal(proposal())).toMatchObject({ name: "Zimski redovni rok", sourceSha256: "a".repeat(64) });
    expect(parseProposal(proposal({ granularity: "written_window", parent: { name: "Redovni rok", startsOn: "2027-01-25" }, scopeNote: "Samo pisani dio" }))).toMatchObject({ partOf: { name: "Redovni rok" } });
  });
  it.each([
    [{ proposalId: "nije-uuid" }], [{ sourceSha256: "abc" }], [{ kind: "drugo" }], [{ startsOn: "2027-02-30" }], [{ sourceUrl: "http://nije-https.example.invalid" }], [{ name: "" }], [{ parent: { name: "x" } }],
  ])("refuses %j", (over) => expect(parseProposal(proposal(over))).toBeNull());
  it("groups the whole hash in eight and shows the source host", () => {
    expect(groupedHash("0123456789abcdef".repeat(4))).toBe(Array.from({ length: 8 }, (_, i) => (i % 2 === 0 ? "01234567" : "89abcdef")).join(" "));
    expect(hostOf("https://izmisljeni-fakultet.example.invalid/ispiti")).toBe("izmisljeni-fakultet.example.invalid");
  });
});

describe("NF-A-PRIJEDLOZI-ROKOVA-WEB: reading", () => {
  it("tells empty, denied, signed out and unavailable apart; an error is never an empty list", async () => {
    expect(await readProposals(answer(200, { proposals: [] }))).toEqual({ kind: "ok", value: [] });
    expect(await readProposals(answer(403))).toEqual({ kind: "denied" });
    expect(await readProposals(answer(401))).toEqual({ kind: "signedOut" });
    expect(await readProposals(answer(503))).toEqual({ kind: "unavailable" });
    expect(await readProposals(answer(200, {}))).toEqual({ kind: "unavailable" });
    expect(await readProposals(async () => { throw new Error("x"); })).toEqual({ kind: "unavailable" });
  });
  it("one malformed row makes the whole read unavailable instead of a shorter list", async () => {
    expect(await readProposals(answer(200, { proposals: [proposal(), proposal({ sourceSha256: "x" })] }))).toEqual({ kind: "unavailable" });
  });
});

describe("NF-A-PRIJEDLOZI-ROKOVA-WEB: decisions", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  it("a confirmation needs 200 with a term id", async () => {
    expect(await confirmProposal(answer(200, { termId: "00000000-0000-4000-8000-0000000000aa" }), id)).toMatchObject({ kind: "done" });
    expect(await confirmProposal(answer(200, {}), id)).toEqual({ kind: "unconfirmed" });
    expect(await confirmProposal(answer(409), id)).toMatchObject({ kind: "refused", status: 409 });
    expect(await confirmProposal(answer(404), id)).toMatchObject({ kind: "refused", status: 404 });
    expect(await confirmProposal(answer(403), id)).toMatchObject({ kind: "refused", status: 403 });
  });
  it("a rejection is only 204; somebody else's or a decided proposal (404) is gone, not rejected", async () => {
    expect(await rejectProposal(answer(204), id)).toMatchObject({ kind: "done" });
    expect(await rejectProposal(answer(404), id)).toMatchObject({ kind: "refused", status: 404 });
    expect(await rejectProposal(answer(409), id)).toMatchObject({ kind: "refused", status: 409 });
    expect(await rejectProposal(answer(503), id)).toEqual({ kind: "unconfirmed" });
    expect(await rejectProposal(async () => { throw new Error("x"); }, id)).toEqual({ kind: "unconfirmed" });
  });
  it("sends the id as the path parameter and no body", async () => {
    const seen: unknown[] = [];
    await rejectProposal(stubCall<TermsCall>(async (op, input) => { seen.push(op, input); return { ok: true, status: 204, body: null }; }), id);
    expect(seen).toEqual(["institution.faculty-exam-term-proposals.reject.post", { params: { proposalId: id } }]);
  });
});
