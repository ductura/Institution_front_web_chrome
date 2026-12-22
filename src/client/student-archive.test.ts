import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import { readArchive, requestOwnExport, type ArchiveCall } from "./student-archive";

const ORIGIN = "https://ductura.example.invalid";
const A = "a0000000-0000-4000-8000-000000000001";
const C = "c0000000-0000-4000-8000-000000000001";
const EXPORT = "e0000000-0000-4000-8000-000000000001";
const TOKEN = "B".repeat(40) + "_-1";
const work = {
  workId: "rad-izmisljeni-1", workKind: "text", assignmentId: A, assignmentTitle: "Ogledni esej", courseId: C,
  courseName: "Ogledni kolegij", academicYear: "2025/2026", deletesOn: "2027-03-15",
  submissions: [{ submittedAt: "2026-01-10T09:00:00.000Z", afterDeadline: false, withdrawn: false }],
};
const CODES: Record<number, string> = { 401: "unauthorized", 403: "forbidden", 409: "conflict", 429: "too_many_attempts", 503: "unavailable" };

function serving(status: number, body: unknown = { code: CODES[status] }) {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const call: ArchiveCall = createApi({ baseUrl: ORIGIN, fetchImpl });
  return { fetchImpl, call };
}
const offline = (): ArchiveCall => createApi({ baseUrl: ORIGIN, fetchImpl: vi.fn(async () => { throw new TypeError("offline"); }) });

describe("readArchive", () => {
  it("reads the caller's own works, closed courses included, with the day each is deleted", async () => {
    const { fetchImpl, call } = serving(200, { works: [work, { ...work, workId: "rad-izmisljeni-2", deletesOn: null, submissions: [] }] });
    const out = await readArchive(call);
    expect(out.kind).toBe("ok");
    expect(out.kind === "ok" ? out.works.map((w) => [w.workId, w.deletesOn]) : null).toEqual([["rad-izmisljeni-1", "2027-03-15"], ["rad-izmisljeni-2", null]]);
    expect(String(fetchImpl.mock.calls[0]![0])).toBe(`${ORIGIN}/api/v1/student/archive`);
  });
  it.each([
    ["a work listed twice", { works: [work, work] }],
    ["a field the contract does not name", { works: [{ ...work, grade: 5 }] }],
    ["a day that is not a day", { works: [{ ...work, deletesOn: "15. 3. 2027." }] }],
  ])("%s is unavailable, never a partial list", async (_name, body) => {
    expect(await readArchive(serving(200, body).call)).toEqual({ kind: "unavailable" });
  });
  it.each([[401, "signedOut"], [403, "denied"], [503, "unavailable"]] as const)("status %i is %s", async (status, kind) => {
    expect(await readArchive(serving(status).call)).toEqual({ kind });
  });
  it("is unavailable offline", async () => {
    expect(await readArchive(offline())).toEqual({ kind: "unavailable" });
  });
});

describe("requestOwnExport", () => {
  it("sends exactly {} and keeps the one-time token of the answer", async () => {
    const { fetchImpl, call } = serving(201, { exportId: EXPORT, token: TOKEN });
    expect(await requestOwnExport(call)).toEqual({ kind: "ok", exportId: EXPORT, token: TOKEN });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect([String(url), init?.method, init?.body]).toEqual([`${ORIGIN}/api/v1/student/data-exports`, "POST", "{}"]);
  });
  it.each([[409, "open"], [429, "limit"], [401, "signedOut"], [403, "denied"], [503, "unavailable"]] as const)("status %i is %s", async (status, kind) => {
    expect(await requestOwnExport(serving(status).call)).toEqual({ kind });
  });
  it("is unavailable offline", async () => {
    expect(await requestOwnExport(offline())).toEqual({ kind: "unavailable" });
  });
});
