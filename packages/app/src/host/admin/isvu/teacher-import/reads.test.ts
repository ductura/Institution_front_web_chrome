import { describe, expect, it } from "vitest";

import { CSV_MAX_LENGTH, confirmTeachers, previewTeachers } from "./reads";

const IMPORT = "5b1f2c3d-0000-4000-8000-000000000002";
type Seen = { method: string; path: string; body: string };
const transport = (status: number, body: unknown = {}, seen: Seen[] = []) => ({
  baseUrl: "http://localhost",
  fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
    const r = input instanceof Request ? input : new Request(String(input), init);
    seen.push({ method: r.method, path: new URL(r.url, "http://localhost").pathname, body: await r.clone().text() });
    return Response.json(body, { status });
  },
});
const CSV = "identifikator;ime;prezime\nnastavnik@aai-test.hr;Ana;Ogledna\n";
const PREVIEW = { importId: IMPORT, expiresAt: "2099-01-01T10:00:00.000Z", counts: { new: 1, alreadyImported: 0, unsuitable: 0 }, rows: [{ line: 2, identifier: "nastavnik@aai-test.hr", givenName: "Ana", familyName: "Ogledna", status: "new", reason: null }] };

describe("NF-A-UVOZ-NASTAVNIKA-WEB reads", () => {
  it("sends the list once and returns the preview", async () => {
    const seen: Seen[] = [];
    const r = await previewTeachers(CSV, transport(200, PREVIEW, seen));
    expect(r.kind).toBe("ok");
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: "POST", path: "/api/v1/institution/admin/teacher-imports" });
    expect(JSON.parse(seen[0]!.body)).toEqual({ csv: CSV });
  });
  it("does not call the server for an empty or oversized list", async () => {
    const seen: Seen[] = [];
    expect(await previewTeachers("  \n", transport(200, PREVIEW, seen))).toEqual({ kind: "rejected", reason: "invalid" });
    expect(await previewTeachers("x".repeat(CSV_MAX_LENGTH + 1), transport(200, PREVIEW, seen))).toEqual({ kind: "rejected", reason: "invalid" });
    expect(seen).toHaveLength(0);
  });
  it.each([
    ["roster_columns_missing", "columns"], ["roster_too_many_rows", "tooManyRows"], ["roster_malformed", "malformed"], ["invalid_input", "invalid"],
  ])("a 422 %s is the refusal %s", async (code, reason) => {
    expect(await previewTeachers(CSV, transport(422, { error: code }))).toEqual({ kind: "rejected", reason });
  });
  it.each([[401, "signedOut"], [403, "denied"], [404, "notFound"], [503, "unavailable"]])("preview status %i is %s", async (status, kind) => {
    expect((await previewTeachers(CSV, transport(status, { error: "x" }))).kind).toBe(kind);
  });
  it("confirms by id; 410 is expired, 404 not found, a network error unavailable", async () => {
    const seen: Seen[] = [];
    const ok = await confirmTeachers(IMPORT, transport(200, { imported: 1, alreadyImported: 0, alreadyConfirmed: false }, seen));
    expect(ok).toEqual({ kind: "ok", value: { imported: 1, alreadyImported: 0, alreadyConfirmed: false } });
    expect(seen[0]).toMatchObject({ method: "POST", path: `/api/v1/institution/admin/teacher-imports/${IMPORT}/confirm` });
    expect((await confirmTeachers(IMPORT, transport(410, { error: "import_expired" }))).kind).toBe("expired");
    expect((await confirmTeachers(IMPORT, transport(404, { error: "not_found" }))).kind).toBe("notFound");
    expect((await confirmTeachers(IMPORT, { baseUrl: "http://localhost", fetchImpl: async () => { throw new Error("down"); } })).kind).toBe("unavailable");
  });
});
