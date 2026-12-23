// ARH-S8c: while names are hidden the first versions route answers 503 and the second one gives the list
// without the submission times. Contract vectors, invented works only.
import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import { readOwnVersions, readTimeMachineVersions } from "./time-machine";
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
    expect(await askWorkVersions(api, "rad-1")).toMatchObject({ ok: true, body: known });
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
    expect(await askWorkVersions(api, "rad-1")).toMatchObject({ ok: false, status });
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
