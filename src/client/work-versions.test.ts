// ARH-S8c: while names are hidden the first versions route answers 503 and the second one gives the list
// without the submission times. Contract vectors, invented works only.
import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import { readOlderOwnVersions, readOwnVersions, readTimeMachineVersions } from "./time-machine";
import { askWorkVersions } from "./work-versions";

const baseUrl = "https://ductura.example.invalid";
const hidden = vectors.find((v) => v.route === "work.versions-second.get" && v.name === "names-hidden")!.response.body as { versions: { savedMinute: string | null }[] };
const known = { versions: [{ kind: "submission", revision: 2, savedMinute: "2026-11-19T10:00:00.000Z", afterDeadline: false }], nextBeforeRevision: null };

function server(first: Response, second: Response = Response.json(hidden)) {
  const fetchImpl = vi.fn<typeof fetch>(async (url) => (String(url).endsWith("/versions-v2") ? second : first).clone());
  return { api: createApi({ baseUrl, fetchImpl }), paths: () => fetchImpl.mock.calls.map(([url]) => new URL(String(url)).pathname) };
}
const refused = (status: number) => Response.json({ error: "unavailable" }, { status });

describe("versions of a work", () => {
  it("takes the first answer, so a student and a work without hidden names see what they always saw", async () => {
    const { api, paths } = server(Response.json(known));
    expect(await askWorkVersions("rad-1", api)).toMatchObject({ ok: true, body: known });
    expect(paths()).toEqual(["/api/v1/works/rad-1/versions"]);
  });
  it("asks the second route only after 503, and keeps the withheld time empty", async () => {
    const { api, paths } = server(refused(503));
    const read = await readTimeMachineVersions("rad-1", api);
    expect(read.kind === "ready" && read.versions.map((v) => [v.kind, v.savedMinute])).toEqual([
      ["submission", null], ["checkpoint", "2026-11-27T22:40:00.000Z"], ["checkpoint", "2026-11-20T16:02:00.000Z"],
    ]);
    expect(paths()).toEqual(["/api/v1/works/rad-1/versions", "/api/v1/works/rad-1/versions-v2"]);
  });
  it.each([401, 403, 404])("never asks a second time after %i", async (status) => {
    const { api, paths } = server(refused(status));
    expect(await askWorkVersions("rad-1", api)).toMatchObject({ ok: false, status });
    expect(paths()).toHaveLength(1);
  });
  it.each([[401, "signedOut"], [404, "unavailable"], [503, "unavailable"]])("a refusal %i of the second route is %s, never an empty list", async (status, kind) => {
    const { api } = server(refused(503), refused(status));
    expect(await readTimeMachineVersions("rad-1", api)).toEqual({ kind });
  });
  it("does not give the author a version without a time", async () => {
    expect(await readOwnVersions("rad-1", server(refused(503)).api)).toEqual({ kind: "unavailable" });
    expect(await readOwnVersions("rad-1", server(Response.json(known)).api)).toEqual(await readTimeMachineVersions("rad-1", server(Response.json(known)).api));
  });
});

describe("older pages of the student's versions", () => {
  const checkpoint = (revision: number) => ({ kind: "checkpoint", revision, savedMinute: "2026-11-18T08:30:00.000Z" });
  const apiFor = (body: unknown) => createApi({ baseUrl, fetchImpl: async () => Response.json(body) });

  it("uses the last revision as an exclusive cursor on both routes and keeps a same-revision pair together", async () => {
    const versions = [known.versions[0]!, { ...checkpoint(2), name: "Uvod", restoredFromRevision: 1 }];
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ versions: [checkpoint(5)], nextBeforeRevision: 5 }))
      .mockResolvedValueOnce(refused(503))
      .mockResolvedValueOnce(Response.json({ versions, nextBeforeRevision: 2 }))
      .mockResolvedValueOnce(Response.json({ versions: [checkpoint(1)], nextBeforeRevision: null }));
    const api = createApi({ baseUrl, fetchImpl });
    expect(await readOwnVersions("rad", api)).toEqual({ kind: "ready", versions: [checkpoint(5)], more: true });
    expect(await readOlderOwnVersions("rad", 5, api)).toEqual({
      kind: "ready", versions: [{ ...checkpoint(2), kind: "submission", savedMinute: known.versions[0]!.savedMinute }, versions[1]], more: true,
    });
    expect(await readOlderOwnVersions("rad", 2, api)).toEqual({ kind: "ready", versions: [checkpoint(1)] });
    expect(fetchImpl.mock.calls.map(([url]) => String(url).split("/rad/")[1])).toEqual([
      "versions", "versions?beforeRevision=5", "versions-v2?beforeRevision=5", "versions?beforeRevision=2",
    ]);
  });

  it.each([0, 1, -2, 2.5, NaN, Number.MAX_SAFE_INTEGER + 1])("refuses cursor %s before reading", async (cursor) => {
    const fetchImpl = vi.fn<typeof fetch>();
    expect(await readOlderOwnVersions("rad", cursor, createApi({ baseUrl, fetchImpl }))).toEqual({ kind: "unavailable" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    { versions: [], nextBeforeRevision: 2 },
    { versions: [checkpoint(4)], nextBeforeRevision: 3 },
    { versions: [checkpoint(1)], nextBeforeRevision: 1 },
  ])("rejects a cursor without a usable last revision on any page", async (body) => {
    expect(await readOwnVersions("rad", apiFor(body))).toEqual({ kind: "unavailable" });
    expect(await readOlderOwnVersions("rad", 5, apiFor(body))).toEqual({ kind: "unavailable" });
  });

  it.each([
    { versions: [checkpoint(5)], nextBeforeRevision: 5 },
    { versions: [checkpoint(6), checkpoint(3)], nextBeforeRevision: null },
    { versions: [checkpoint(2), checkpoint(3)], nextBeforeRevision: 3 },
    { versions: [checkpoint(2), checkpoint(2)], nextBeforeRevision: null },
    { versions: [checkpoint(2), known.versions[0]!], nextBeforeRevision: null },
  ])("rejects an overlapping, reversed or repeated page", async (body) => {
    expect(await readOlderOwnVersions("rad", 5, apiFor(body))).toEqual({ kind: "unavailable" });
  });

  it("accepts an empty last page and refuses a withheld time or a lost session", async () => {
    expect(await readOlderOwnVersions("rad", 5, apiFor({ versions: [], nextBeforeRevision: null }))).toEqual({ kind: "ready", versions: [] });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(refused(503)).mockResolvedValueOnce(Response.json(hidden));
    expect(await readOlderOwnVersions("rad", 100, createApi({ baseUrl, fetchImpl }))).toEqual({ kind: "unavailable" });
    expect(await readOlderOwnVersions("rad", 5, server(refused(401)).api)).toEqual({ kind: "signedOut" });
  });
});
