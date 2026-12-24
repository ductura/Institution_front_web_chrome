import { describe, expect, it, vi } from "vitest";

import { readTeacherWorkAccess, readTeacherWorkReceipt } from "./teacher-work";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };

const baseUrl = "https://ductura.example.invalid";
const profile = vectors.find((v) => v.route === "profile.me.get" && v.name === "teacher-without-name")!.response.body;
const legacyProfile = Object.fromEntries(Object.entries(profile).filter(([key]) => key !== "unit" && key !== "mentorshipEligible"));
const currentProfile = { ...legacyProfile, unit: null, mentorshipEligible: false };
const doc = "izmisljeni-rad-1";
const assignmentId = "00000000-0000-4000-8000-0000000000a1";
const studentId = "00000000-0000-4000-8000-0000000000e1";
const work = { documentId: doc, assignmentId, studentId, studentName: "Iva Ogledna", state: "ceka",
  prevDocumentId: null, nextDocumentId: null };
const reply = (status: number, body: unknown) => Response.json(body, { status });

describe("teacher work access", () => {
  it("requires an allowed role and the current login's tag", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(reply(200, { access: "allowed", scope: "a".repeat(64) }))
      .mockResolvedValueOnce(reply(200, profile));

    expect(await readTeacherWorkAccess({ baseUrl, fetchImpl })).toMatchObject({
      kind: "ready", value: { tag: "sessionTag" in profile ? profile.sessionTag : undefined, at: expect.any(Number) },
    });
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).toEqual([
      `${baseUrl}/api/v1/teacher/access`, `${baseUrl}/api/v1/me`,
    ]);
  });

  // The actual server reply that blocked INT-04 includes both fields. They are optional in API v1,
  // so older replies still work; the current reply must reach the same teacher/session checks.
  it.each([
    ["the previous profile shape", {}],
    ["no institution unit", { unit: null }],
    ["an institution unit", { unit: { slug: "demo-fakultet", displayName: "Demo fakultet (test)" } }],
    ["an unnamed institution unit", { unit: { slug: "demo-fakultet", displayName: null } }],
    ["mentor eligibility", { mentorshipEligible: true }],
    ["no mentor eligibility", { mentorshipEligible: false }],
    ["both current profile fields", { unit: null, mentorshipEligible: false }],
    ["both account flags off", { operator: false, appAdmin: false }],
  ])("opens the teacher's work with %s", async (_name, fields) => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(reply(200, { access: "allowed", scope: "a".repeat(64) }))
      .mockResolvedValueOnce(reply(200, { ...legacyProfile, ...fields }));

    expect(await readTeacherWorkAccess({ baseUrl, fetchImpl })).toEqual({
      kind: "ready", value: { tag: legacyProfile.sessionTag, at: expect.any(Number) },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["an undeclared profile field", { unexpectedField: true }],
    ["an undeclared unit field", { unit: { slug: "demo-fakultet", displayName: null, unexpectedField: true } }],
    ["a unit that is not an object", { unit: "demo-fakultet" }],
    ["a missing unit name", { unit: { slug: "demo-fakultet" } }],
    ["a unit name of another type", { unit: { slug: "demo-fakultet", displayName: 1 } }],
    ["an empty unit slug", { unit: { slug: "", displayName: null } }],
    ["an invalid unit slug", { unit: { slug: "Demo Fakultet", displayName: null } }],
    ["an oversized unit slug", { unit: { slug: "a".repeat(121), displayName: null } }],
    ["a text eligibility flag", { mentorshipEligible: "false" }],
    ["a null eligibility flag", { mentorshipEligible: null }],
    ["a missing session tag", { sessionTag: undefined }],
    ["an invalid session tag", { sessionTag: "invalid" }],
    ["a text operator flag", { operator: "true" }],
    ["a null administrator flag", { appAdmin: null }],
    ["an unknown role", { roles: ["administrator"] }],
  ])("keeps the profile closed for %s", async (_name, fields) => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(reply(200, { access: "allowed", scope: "a".repeat(64) }))
      .mockResolvedValueOnce(reply(200, { ...currentProfile, ...fields }));

    expect(await readTeacherWorkAccess({ baseUrl, fetchImpl })).toEqual({ kind: "unavailable" });
  });

  it.each([
    ["a student", { roles: ["student"] }],
    ["no roles (API 1.409.0)", { roles: [] }],
    ["an operator without a role", { roles: [], operator: true, appAdmin: false }],
  ])("still requires the teacher role after the access check allows the request: %s", async (_name, fields) => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(reply(200, { access: "allowed", scope: "a".repeat(64) }))
      .mockResolvedValueOnce(reply(200, { ...currentProfile, ...fields }));

    expect(await readTeacherWorkAccess({ baseUrl, fetchImpl })).toEqual({ kind: "notTeacher" });
  });

  it.each([[401, "signedOut"], [403, "unavailable"], [503, "unavailable"]])(
    "still stops when the subsequent profile read returns %i", async (status, kind) => {
      const fetchImpl = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(reply(200, { access: "allowed", scope: "a".repeat(64) }))
        .mockResolvedValueOnce(reply(status, { error: "unavailable" }));

      expect(await readTeacherWorkAccess({ baseUrl, fetchImpl })).toEqual({ kind });
    },
  );

  it("accepts the new closed profile without granting access through mentorship eligibility", async () => {
    const read = (fields: Record<string, unknown>) => {
      const fetchImpl = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(reply(200, { access: "allowed", scope: "a".repeat(64) }))
        .mockResolvedValueOnce(reply(200, Object.assign({}, profile, fields)));
      return readTeacherWorkAccess({ baseUrl, fetchImpl });
    };
    expect((await read({ mentorshipEligible: false, unit: null })).kind).toBe("ready");
    expect((await read({ mentorshipEligible: true, unit: { slug: "demo-1", displayName: null } })).kind).toBe("ready");
    expect((await read({ mentorshipEligible: true, roles: ["student"] })).kind).toBe("notTeacher");
    for (const invalid of [
      { mentorshipEligible: "true" }, { unit: { slug: "?", displayName: null } },
      { unit: { slug: "demo", displayName: null, extra: true } }, { extra: true },
    ]) expect((await read(invalid)).kind).toBe("unavailable");
  });

  it.each([
    [200, { access: "denied", scope: "a".repeat(64) }, "notTeacher"],
    [401, { error: "unauthorized" }, "signedOut"],
    [403, { error: "forbidden" }, "notTeacher"],
    [503, { error: "unavailable" }, "unavailable"],
  ])("stops before the profile read for %i %j", async (status, body, kind) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(reply(status, body));
    expect(await readTeacherWorkAccess({ baseUrl, fetchImpl })).toEqual({ kind });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("teacher work receipt", () => {
  it("looks up the student and assignment before reading their receipt", async () => {
    const requestedAt = "2026-11-20T12:00:00.000000Z";
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(reply(200, work))
      .mockResolvedValueOnce(reply(200, { state: "ceka", revision: 1, requestedAt }));
    expect(await readTeacherWorkReceipt(doc, () => true, { baseUrl, fetchImpl })).toEqual({
      kind: "ready", state: "ceka", studentName: work.studentName, submission: { kind: "ceka", revision: 1, requestedAt }, assignmentId, studentId,
    });
    expect(fetchImpl.mock.calls.map(([url]) => String(url))).toEqual([
      `${baseUrl}/api/v1/teacher/works/${doc}`, `${baseUrl}/api/v1/teacher/assignments/${assignmentId}/students/${studentId}/submission`,
    ]);
  });

  it("does not ask for a receipt from a different work or after the session ends", async () => {
    const wrong = vi.fn<typeof fetch>().mockResolvedValueOnce(reply(200, { ...work, documentId: "izmisljeni-drugi" }));
    expect(await readTeacherWorkReceipt(doc, () => true, { baseUrl, fetchImpl: wrong })).toEqual({ kind: "unavailable" });
    expect(wrong).toHaveBeenCalledTimes(1);

    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(reply(200, work));
    const current = () => fetchImpl.mock.calls.length === 0;
    expect(await readTeacherWorkReceipt(doc, current, { baseUrl, fetchImpl })).toEqual({ kind: "signedOut" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([[401, "signedOut"], [404, "notFound"], [503, "unavailable"]])(
    "preserves the receipt read's %i", async (status, kind) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(reply(200, work))
        .mockResolvedValueOnce(reply(status, {}));
      expect(await readTeacherWorkReceipt(doc, () => true, { baseUrl, fetchImpl })).toEqual({ kind });
    },
  );

  it("keeps a missing name null, never an invented one", async () => {
    const requestedAt = "2026-11-20T12:00:00.000000Z";
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(reply(200, { ...work, studentName: null }))
      .mockResolvedValueOnce(reply(200, { state: "ceka", revision: 1, requestedAt }));
    expect(await readTeacherWorkReceipt(doc, () => true, { baseUrl, fetchImpl })).toMatchObject({ kind: "ready", studentName: null });
  });

  it("refuses a signed receipt that belongs to another work", async () => {
    const { receipt } = vectors.find((v) => v.route === "submission.submit.post" && v.name === "submitted")!
      .response.body as unknown as { receipt: { payload: { assignmentId: string; documentId: string } } };
    const signedFor = { ...work, assignmentId: receipt.payload.assignmentId };
    const read = (documentId: string) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(reply(200, { ...signedFor, documentId }))
        .mockResolvedValueOnce(reply(200, { state: "potvrdeno", receipt }));
      return readTeacherWorkReceipt(documentId, () => true, { baseUrl, fetchImpl });
    };
    expect(receipt.payload.documentId).not.toBe(doc);
    expect(await read(receipt.payload.documentId)).toMatchObject({ kind: "ready", submission: { receipt } });
    expect(await read(doc)).toEqual({ kind: "unavailable" });
  });

  it.each([[401, "signedOut"], [404, "notFound"], [503, "unavailable"]])(
    "preserves the work read's %i and asks for no receipt", async (status, kind) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(reply(status, {}));
      expect(await readTeacherWorkReceipt(doc, () => true, { baseUrl, fetchImpl })).toEqual({ kind });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    ["an extra personal field", { ...work, email: "izmisljeno@example.invalid" }],
    ["an unknown state", { ...work, state: "spremljeno" }],
    ["an empty name", { ...work, studentName: "" }],
    ["a student id of another shape", { ...work, studentId: "demo-student-3" }],
    ["a missing neighbour", Object.fromEntries(Object.entries(work).filter(([key]) => key !== "nextDocumentId"))],
  ])("refuses a work answer with %s and asks for no receipt", async (_name, body) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(reply(200, body));
    expect(await readTeacherWorkReceipt(doc, () => true, { baseUrl, fetchImpl })).toEqual({ kind: "unavailable" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("calls a broken connection unavailable on either read, never a missing submission", async () => {
    const down = new TypeError("Failed to fetch");
    const first = vi.fn<typeof fetch>().mockRejectedValue(down);
    expect(await readTeacherWorkReceipt(doc, () => true, { baseUrl, fetchImpl: first })).toEqual({ kind: "unavailable" });
    const second = vi.fn<typeof fetch>().mockResolvedValueOnce(reply(200, work)).mockRejectedValue(down);
    expect(await readTeacherWorkReceipt(doc, () => true, { baseUrl, fetchImpl: second })).toEqual({ kind: "unavailable" });
  });
});
