import { describe, expect, it } from "vitest";

import { connectGdocs, exportToGdocs, readGdocsStatus } from "./client";

// WEB-GDOCS: the three routes over a fake api. Invented ids and text.
const URL_OK = "https://docs.google.com/document/d/izmisljena-oznaka-1234567890/edit";
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const bad = (status: number, code: string) => ({ ok: false, status, code });
const api = (answer: unknown) => (async () => answer) as never;
const throwing = (async () => { throw new Error("mreža"); }) as never;

describe("readGdocsStatus", () => {
  it("reports the flag and the connection", async () => {
    expect(await readGdocsStatus(api(ok({ enabled: true, connected: false })))).toEqual({ kind: "status", enabled: true, connected: false });
  });
  it("is unavailable for a wrong shape, a failure and a thrown error", async () => {
    expect(await readGdocsStatus(api(ok({ enabled: "da", connected: false })))).toEqual({ kind: "unavailable" });
    expect(await readGdocsStatus(api(bad(503, "unavailable")))).toEqual({ kind: "unavailable" });
    expect(await readGdocsStatus(throwing)).toEqual({ kind: "unavailable" });
    expect(await readGdocsStatus(api(bad(401, "unauthorized")))).toEqual({ kind: "signedOut" });
  });
});

describe("connectGdocs", () => {
  it("sends the return path and gives the consent page", async () => {
    const seen: unknown[] = [];
    const call = (async (id: string, input: unknown) => { seen.push([id, input]); return ok({ authorizationUrl: "https://google.example/odobrenje", expiresAt: "2026-12-13T10:00:00.000Z" }); }) as never;
    expect(await connectGdocs("/student/rad", call)).toEqual({ kind: "consent", authorizationUrl: "https://google.example/odobrenje" });
    expect(seen).toEqual([["gdocs.connect.post", { params: undefined, query: undefined, body: { returnPath: "/student/rad" } }]]);
  });
  it("refuses a consent link that is not https, and maps a disabled feature", async () => {
    expect(await connectGdocs("/x", api(ok({ authorizationUrl: "javascript:alert(1)", expiresAt: "2026-12-13T10:00:00.000Z" })))).toEqual({ kind: "unavailable" });
    expect(await connectGdocs("/x", api(bad(503, "gdocs_disabled")))).toEqual({ kind: "disabled" });
  });
});

describe("exportToGdocs", () => {
  it("gives the new document's link and revision", async () => {
    expect(await exportToGdocs("d1", api(ok({ fileId: "izmisljena-oznaka-1234567890", documentUrl: URL_OK, revision: 3 })))).toEqual({ kind: "exported", documentUrl: URL_OK, revision: 3 });
  });
  it("never hands out a link to another site", async () => {
    expect(await exportToGdocs("d1", api(ok({ fileId: "izmisljena-oznaka-1234567890", documentUrl: "https://zlonamjerno.example/document/d/izmisljena-oznaka-1234567890/edit", revision: 1 })))).toEqual({ kind: "unavailable" });
  });
  it.each([
    [401, "unauthorized", "signedOut"], [403, "cross_site", "forbidden"], [404, "not_found", "notFound"],
    [409, "cloud_not_connected", "notConnected"], [413, "body_too_large", "tooLarge"], [503, "gdocs_disabled", "disabled"], [503, "unavailable", "unavailable"],
  ])("maps %i %s to %s", async (status, code, kind) => {
    expect(await exportToGdocs("d1", api(bad(status, code)))).toEqual({ kind });
  });
});
