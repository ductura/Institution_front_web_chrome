import { describe, expect, it } from "vitest";

import { cloudProviders, cloudVersions, connectCloud, disconnectCloud, isFileRef, previewCloudVersion } from "./cloud-import";

// F4-PM2-R21 (M8.11): the cloud-version client over the generated contract, with a fake api. Invented ids and text.
const D = "33333333-3333-4333-8333-333333333333";
const I = "22222222-2222-4222-8222-222222222222";
type Call = { id: string; input: { params: unknown; query: unknown; body: unknown } };
function fake(answer: unknown) {
  const calls: Call[] = [];
  const api = async (id: string, input: Call["input"]) => { calls.push({ id, input }); return answer; };
  return { calls, api: api as unknown as Parameters<typeof cloudProviders>[0] };
}
const REF = "izmisljeni-dokument.1";
const text = (t: string) => ({ type: "text", text: t, marks: [] });
const BODY = {
  importId: I, manifestSha256: "a".repeat(64), source: "import", evidenceKind: "imported", importKind: "cloud-version", fileFormat: "docx",
  content: { schemaVersion: 2, sources: [], nodes: [
    { type: "paragraph", id: "p1", children: [text("Ogledni odlomak verzije.")] },
    { type: "paragraph", id: "p2", children: [text("   ")] },
  ] },
  traces: [], rawByteLength: 10, fileName: "rad.docx", savedAt: "2026-11-20T10:05:00.000Z", baseRevision: 2, expiresAt: "2026-11-25T12:00:00.000Z",
};

describe("cloudProviders", () => {
  it("keeps only provider, enabled and connected", async () => {
    const { api, calls } = fake({ ok: true, status: 200, body: { providers: [{ provider: "microsoft", enabled: true, connected: false }, { provider: "google", enabled: false, connected: false }] } });
    expect(await cloudProviders(api)).toEqual({ kind: "providers", providers: [{ provider: "microsoft", enabled: true, connected: false }, { provider: "google", enabled: false, connected: false }] });
    expect(calls[0]?.id).toBe("cloud-imports.providers.get");
  });
  it("maps signed out and a thrown error", async () => {
    expect(await cloudProviders(fake({ ok: false, status: 401, code: "unauthorized" }).api)).toEqual({ kind: "signedOut" });
    expect(await cloudProviders((async () => { throw new Error("x"); }) as never)).toEqual({ kind: "unavailable" });
  });
});

describe("connectCloud and disconnectCloud", () => {
  it("asks for the consent page of the work and provider", async () => {
    const { api, calls } = fake({ ok: true, status: 200, body: { authorizationUrl: "https://prijava.example/odobrenje", expiresAt: "2026-11-25T12:00:00.000Z" } });
    expect(await connectCloud(D, "google", "/student/radni-prostor/1", api)).toEqual({ kind: "consent", authorizationUrl: "https://prijava.example/odobrenje", expiresAt: "2026-11-25T12:00:00.000Z" });
    expect(calls[0]).toEqual({ id: "work.cloud-imports.connect.post", input: { params: { documentId: D, provider: "google" }, query: undefined, body: { returnPath: "/student/radni-prostor/1" } } });
  });
  it("maps the server's refusals", async () => {
    const answer = (status: number, code: string) => connectCloud(D, "microsoft", "/student/nastavi-pisati", fake({ ok: false, status, code }).api);
    expect(await answer(403, "import_not_allowed")).toEqual({ kind: "notAllowed" });
    expect(await answer(404, "not_found")).toEqual({ kind: "notFound" });
    expect(await answer(503, "cloud_import_disabled")).toEqual({ kind: "disabled" });
    expect(await answer(422, "invalid_input")).toEqual({ kind: "invalid" });
  });
  it("disconnects without a body", async () => {
    const { api, calls } = fake({ ok: true, status: 204, body: undefined });
    expect(await disconnectCloud("microsoft", api)).toEqual({ kind: "disconnected" });
    expect(calls[0]?.input.params).toEqual({ provider: "microsoft" });
  });
});

describe("cloudVersions", () => {
  const list = (versions: unknown[], over: Record<string, unknown> = {}) => ({ ok: true, status: 200, body: { provider: "microsoft", fileRef: REF, versions, complete: false, ...over } });
  it("lists newest first", async () => {
    const { api, calls } = fake(list([
      { versionId: "v1", savedAt: "2026-11-01T10:00:00.000Z", byteLength: 10 },
      { versionId: "v3", savedAt: "2026-11-03T10:00:00.000Z", byteLength: null },
      { versionId: "v2", savedAt: "2026-11-02T10:00:00.000Z", byteLength: 12 },
    ]));
    const r = await cloudVersions(D, "microsoft", REF, api);
    expect(r.kind === "versions" && r.versions.map((v) => v.versionId)).toEqual(["v3", "v2", "v1"]);
    expect(calls[0]).toEqual({ id: "work.cloud-imports.versions.get", input: { params: { documentId: D, provider: "microsoft" }, query: { fileRef: REF }, body: undefined } });
  });
  it("refuses a bad file reference before any call", async () => {
    const { api, calls } = fake(list([]));
    expect(await cloudVersions(D, "microsoft", "ne smije biti razmak/ni kosa", api)).toEqual({ kind: "invalid" });
    expect(isFileRef("")).toBe(false);
    expect(isFileRef("a:b")).toBe(true);
    expect(calls).toHaveLength(0);
  });
  it("does not trust an answer for another provider or file", async () => {
    expect(await cloudVersions(D, "microsoft", REF, fake(list([], { provider: "google" })).api)).toEqual({ kind: "unavailable" });
    expect(await cloudVersions(D, "microsoft", REF, fake(list([], { fileRef: "drugi" })).api)).toEqual({ kind: "unavailable" });
  });
  it("maps not connected, someone else's work (404) and not allowed", async () => {
    const answer = (status: number, code: string) => cloudVersions(D, "google", REF, fake({ ok: false, status, code }).api);
    expect(await answer(409, "cloud_not_connected")).toEqual({ kind: "notConnected" });
    expect(await answer(404, "not_found")).toEqual({ kind: "notFound" });
    expect(await answer(403, "import_not_allowed")).toEqual({ kind: "notAllowed" });
  });
});

describe("previewCloudVersion", () => {
  it("returns the same preview as a file import, without empty blocks", async () => {
    const { api, calls } = fake({ ok: true, status: 201, body: BODY });
    const r = await previewCloudVersion(D, "microsoft", REF, "v1", api);
    expect(calls[0]).toEqual({ id: "work.cloud-imports.versions.post", input: { params: { documentId: D, provider: "microsoft" }, query: undefined, body: { fileRef: REF, versionId: "v1", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } } });
    expect(r).toEqual({ kind: "preview", preview: {
      importId: I, manifestSha256: "a".repeat(64), format: "docx", fileName: "rad.docx", words: 3, expiresAt: BODY.expiresAt,
      blocks: [{ type: "paragraph", children: [text("Ogledni odlomak verzije.")] }],
    } });
  });
  it("keeps the key after a lost answer, and takes a new one for another file, another version or after a refusal", async () => {
    const lost = fake({ ok: false, status: 503, code: "unavailable" });
    const refused = fake({ ok: false, status: 409, code: "cloud_not_connected" });
    const keyOf = async (ref: string, version: string, by = lost) => {
      await previewCloudVersion(D, "google", ref, version, by.api);
      return (by.calls.at(-1) as unknown as { input: { body: { requestKey: string } } }).input.body.requestKey;
    };
    const first = await keyOf(REF, "v1");
    expect(await keyOf(REF, "v1")).toBe(first);
    const otherVersion = await keyOf(REF, "v2");
    const otherFile = await keyOf("druga-datoteka", "v2");
    expect(new Set([first, otherVersion, otherFile]).size).toBe(3);
    expect(await keyOf("druga-datoteka", "v2", refused)).toBe(otherFile);
    expect(await keyOf("druga-datoteka", "v2")).not.toBe(otherFile);
  });
  it("says empty when no text is left, and maps refusals", async () => {
    const empty = { ...BODY, content: { ...BODY.content, nodes: [BODY.content.nodes[1]] } };
    expect(await previewCloudVersion(D, "google", REF, "v1", fake({ ok: true, status: 201, body: empty }).api)).toEqual({ kind: "empty" });
    expect(await previewCloudVersion(D, "google", REF, "v1", fake({ ok: false, status: 409, code: "cloud_not_connected" }).api)).toEqual({ kind: "notConnected" });
    expect(await previewCloudVersion(D, "google", "lose ime", "v1", fake({}).api)).toEqual({ kind: "invalid" });
  });
});
