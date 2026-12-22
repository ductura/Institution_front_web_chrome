import { afterEach, describe, expect, it } from "vitest";

import { decideSubstitution, parsePendingTransfer, parseRequests, readRequests, readTransferPreview, transferMentorships } from "./transfer";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const preview = { mentorships: [{ mentorshipId: A, workType: "master_thesis", startedAt: "2026-12-01T10:00:00.000Z" }], committees: [{ documentId: "doc-1", role: "chair" }], courses: [{ courseId: B, name: "Ogledni kolegij", academicYear: "2026/2027", holder: true }] };
const row = (over: Record<string, unknown> = {}) => ({
  substitutionId: A, part: "admin", mentorshipId: B, assignmentId: null, studentId: null, workType: "bachelor_thesis", mentorId: A,
  mentorName: { givenName: "Ana", familyName: "Ogledna" }, substituteId: B, substituteName: null,
  startsAt: "2026-12-20T00:00:00.000Z", endsAt: "2026-12-27T00:00:00.000Z", status: "pending", proposedAt: "2026-12-10T10:00:00.000Z", decidedAt: null, endedAt: null, ...over,
});
const BASE = "https://ductura.example.invalid";
const ERR = (status: number) => ({ error: "e", code: "e", messageKey: "errors.e", status });
let calls: { url: string; body: string }[] = [];
let options: { baseUrl: string; fetchImpl: typeof fetch } = { baseUrl: BASE, fetchImpl: fetch };
const stub = (status: number, body: unknown = status >= 400 ? ERR(status) : {}) => {
  calls = [];
  options = { baseUrl: BASE, fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: new URL(String(input)).pathname, body: String(init?.body ?? "") });
    if (status === 0) throw new TypeError("offline");
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch };
  return calls;
};
afterEach(() => { calls = []; });

describe("parsePendingTransfer", () => {
  it("takes a whole body and refuses any row that does not fit", () => {
    expect(parsePendingTransfer(preview)?.mentorships).toHaveLength(1);
    expect(parsePendingTransfer({ ...preview, mentorships: [{ ...preview.mentorships[0], workType: "essay" }] })).toBeNull();
    expect(parsePendingTransfer({ ...preview, committees: [{ documentId: "d", role: "boss" }] })).toBeNull();
    expect(parsePendingTransfer({ mentorships: [], committees: [] })).toBeNull();
  });
});

describe("readTransferPreview", () => {
  it("reads one person's open obligations", async () => {
    stub(200, preview);
    const read = await readTransferPreview(A, options);
    expect(read.kind).toBe("ok");
    expect(calls[0]?.url).toBe(`/api/v1/institution/teachers/${A}/mentorship-transfer`);
  });
  it("tells 401, 403, a broken body and a broken connection apart, and an empty list is not an error", async () => {
    stub(401); expect((await readTransferPreview(A, options)).kind).toBe("signedOut");
    stub(403); expect((await readTransferPreview(A, options)).kind).toBe("denied");
    stub(200, { mentorships: "x" }); expect((await readTransferPreview(A, options)).kind).toBe("unavailable");
    stub(0); expect((await readTransferPreview(A, options)).kind).toBe("unavailable");
    stub(200, { mentorships: [], committees: [], courses: [] }); expect(await readTransferPreview(A, options)).toEqual({ kind: "ok", value: { mentorships: [], committees: [], courses: [] } });
  });
  it("never calls the server for an identifier that is not one", async () => {
    stub(200, preview);
    expect((await readTransferPreview("../x", options)).kind).toBe("unavailable");
    expect(calls).toHaveLength(0);
  });
});

describe("transferMentorships", () => {
  it("sends the chosen teacher and counts only what the server says", async () => {
    stub(200, { transferId: A, mentorships: 2, committees: 1 });
    expect(await transferMentorships(A, B, options)).toEqual({ kind: "moved", mentorships: 2, committees: 1 });
    expect(JSON.parse(calls[0]!.body)).toEqual({ toTeacherId: B });
  });
  it("a null transfer is 'nothing to move', not a success of a move", async () => {
    stub(200, { transferId: null, mentorships: 0, committees: 0 });
    expect(await transferMentorships(A, B, options)).toEqual({ kind: "nothing" });
  });
  it("an empty or foreign answer, a 5xx and a lost connection are unknown, never moved", async () => {
    stub(200, {}); expect((await transferMentorships(A, B, options)).kind).toBe("unknown");
    stub(503); expect((await transferMentorships(A, B, options)).kind).toBe("unknown");
    stub(0); expect((await transferMentorships(A, B, options)).kind).toBe("unknown");
  });
  it("maps 401, 403, 404 and 422, and refuses to move to the same person without a call", async () => {
    stub(401); expect((await transferMentorships(A, B, options)).kind).toBe("signedOut");
    stub(403); expect((await transferMentorships(A, B, options)).kind).toBe("forbidden");
    stub(404); expect((await transferMentorships(A, B, options)).kind).toBe("notFound");
    stub(422); expect((await transferMentorships(A, B, options)).kind).toBe("invalid");
    stub(200, {});
    expect((await transferMentorships(A, A, options)).kind).toBe("invalid");
    expect(calls).toHaveLength(0);
  });
});

describe("substitution requests", () => {
  it("keeps only the administrator's pending rows", () => {
    const rows = parseRequests({ substitutions: [row(), row({ substitutionId: B, status: "active" }), row({ substitutionId: B, part: "mentor" })] });
    expect(rows).toHaveLength(1);
    expect(rows?.[0]?.substituteName).toBeNull();
  });
  it("one row that does not fit makes the whole read unavailable, not a shorter list", async () => {
    expect(parseRequests({ substitutions: [row(), row({ workType: "essay" })] })).toBeNull();
    stub(200, { substitutions: [row(), { nonsense: true }] });
    expect((await readRequests(options)).kind).toBe("unavailable");
  });
  it("reads 401 and 403 as such", async () => {
    stub(401); expect((await readRequests(options)).kind).toBe("signedOut");
    stub(403); expect((await readRequests(options)).kind).toBe("denied");
  });
});

describe("decideSubstitution", () => {
  it("confirms and declines only on the status that proves it", async () => {
    stub(200, { substitutionId: A, status: "scheduled" });
    expect(await decideSubstitution(A, "confirm", options)).toEqual({ kind: "confirmed" });
    expect(calls[0]?.url).toBe(`/api/v1/institution/mentor-substitutions/${A}/decision`);
    expect(JSON.parse(calls[0]!.body)).toEqual({ decision: "confirm" });
    stub(200, { substitutionId: A, status: "declined" });
    expect(await decideSubstitution(A, "decline", options)).toEqual({ kind: "declined" });
    stub(200, { substitutionId: A, status: "declined" });
    expect((await decideSubstitution(A, "confirm", options)).kind).toBe("unknown");
    stub(200, { substitutionId: B, status: "declined" });
    expect((await decideSubstitution(A, "decline", options)).kind).toBe("unknown");
  });
  it("maps the failures; a 409 is 'already settled' and a lost connection is unknown", async () => {
    stub(409); expect((await decideSubstitution(A, "confirm", options)).kind).toBe("settled");
    stub(404); expect((await decideSubstitution(A, "confirm", options)).kind).toBe("notFound");
    stub(403); expect((await decideSubstitution(A, "confirm", options)).kind).toBe("forbidden");
    stub(401); expect((await decideSubstitution(A, "confirm", options)).kind).toBe("signedOut");
    stub(0); expect((await decideSubstitution(A, "confirm", options)).kind).toBe("unknown");
    stub(200, {});
    expect((await decideSubstitution("nope", "confirm", options)).kind).toBe("notFound");
    expect(calls).toHaveLength(0);
  });
});
