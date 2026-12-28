import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import { postTimeMachineCheckpoint, readTimeMachineComparison, readTimeMachineVersion, readTimeMachineVersions } from "./time-machine";

const baseUrl = "https://ductura.example.invalid";
const versionsBody = { versions: [
  { kind: "submission", revision: 2, savedMinute: "2026-11-19T10:00:00.000Z", afterDeadline: false },
  { kind: "checkpoint", revision: 1, savedMinute: "2026-11-18T08:30:00.000Z" },
], nextBeforeRevision: null };

describe("time machine client", () => {
  it("accepts a checkpoint precondition only for a positive safe revision", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ outcome: "saved", revision: 2 }));
    const api = createApi({ baseUrl, fetchImpl });
    const checkpoint = (expectedRevision: number) => api("work.checkpoints.post", {
      params: { documentId: "d" }, query: undefined, body: { name: "Prije uvoza", expectedRevision },
    });
    for (const invalid of [-1, 0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect((await checkpoint(invalid)).ok).toBe(false);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await checkpoint(2)).ok).toBe(true);
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual({ name: "Prije uvoza", expectedRevision: 2 });
  });
  it("sends the revision precondition with no request key and never retries unconditionally", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ error: "invalid_input" }, { status: 422 }));
    const api = createApi({ baseUrl, fetchImpl });
    for (const invalid of [-1, 0, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(await postTimeMachineCheckpoint("d", "Prije uvoza", api, invalid)).toEqual({ kind: "unavailable" });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await postTimeMachineCheckpoint("d", "Prije uvoza", api, 2)).toEqual({ kind: "unavailable" });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toEqual({ name: "Prije uvoza", expectedRevision: 2 });
  });
  it("reads versions through the generated client only, and drops everything but kind, revision and minute", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(versionsBody));
    const read = await readTimeMachineVersions("ogledni rad/1", createApi({ baseUrl, fetchImpl }));
    expect(read).toEqual({ kind: "ready", versions: [
      { kind: "submission", revision: 2, savedMinute: "2026-11-19T10:00:00.000Z" },
      { kind: "checkpoint", revision: 1, savedMinute: "2026-11-18T08:30:00.000Z" },
    ] });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${baseUrl}/api/v1/works/${encodeURIComponent("ogledni rad/1")}/versions`);
    expect(init?.method).toBe("GET");
  });
  it("keeps the name of a saved point", async () => {
    const body = { versions: [{ kind: "checkpoint", revision: 4, savedMinute: "2026-11-20T08:30:00.000Z", name: "Prije preslagivanja" }], nextBeforeRevision: null };
    const read = await readTimeMachineVersions("d", createApi({ baseUrl, fetchImpl: async () => Response.json(body) }));
    expect(read).toEqual({ kind: "ready", versions: [{ kind: "checkpoint", revision: 4, savedMinute: "2026-11-20T08:30:00.000Z", name: "Prije preslagivanja" }] });
  });
  it("keeps the server's restore marker for a fresh history read", async () => {
    const body = { versions: [{ kind: "checkpoint", revision: 4, savedMinute: "2026-11-20T08:30:00.000Z", restoredFromRevision: 1 }], nextBeforeRevision: null };
    const api = createApi({ baseUrl, fetchImpl: async () => Response.json(body) });
    expect(await readTimeMachineVersions("d", api)).toEqual({ kind: "ready", versions: body.versions });
  });
  it.each([0, 4, 5, Number.MAX_SAFE_INTEGER + 1, null, "1"])("rejects an invalid or non-earlier restore marker %s", async (restoredFromRevision) => {
    const body = { versions: [{ kind: "checkpoint", revision: 4, savedMinute: "2026-11-20T08:30:00.000Z", restoredFromRevision }], nextBeforeRevision: null };
    expect(await readTimeMachineVersions("d", createApi({ baseUrl, fetchImpl: async () => Response.json(body) }))).toEqual({ kind: "unavailable" });
  });
  it("names the newest saved text as a point, and tells nothing-saved and failures apart", async () => {
    const post = (body: unknown, status = 200) => {
      const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
      return { fetchImpl, api: createApi({ baseUrl, fetchImpl }) };
    };
    const saved = post({ outcome: "saved", revision: 6 });
    await expect(postTimeMachineCheckpoint("d/1", " Moja ", saved.api)).resolves.toEqual({ kind: "saved", revision: 6 });
    const [url, init] = saved.fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${baseUrl}/api/v1/works/${encodeURIComponent("d/1")}/checkpoints`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ name: "Moja" });
    await expect(postTimeMachineCheckpoint("d", "x", post({ outcome: "already_saved", revision: 6 }).api)).resolves.toEqual({ kind: "alreadySaved", revision: 6 });
    await expect(postTimeMachineCheckpoint("d", "x", post({ outcome: "no_saved_revision" }).api)).resolves.toEqual({ kind: "noSavedRevision" });
    await expect(postTimeMachineCheckpoint("d", "x", post({ code: "unauthorized" }, 401).api)).resolves.toEqual({ kind: "signedOut" });
    await expect(postTimeMachineCheckpoint("d", "x", post({ code: "unavailable" }, 503).api)).resolves.toEqual({ kind: "unavailable" });
    const none = post({ outcome: "saved", revision: 1 });
    await expect(postTimeMachineCheckpoint("d", "   ", none.api)).resolves.toEqual({ kind: "unavailable" });
    await expect(postTimeMachineCheckpoint("d", "x".repeat(81), none.api)).resolves.toEqual({ kind: "unavailable" });
    expect(none.fetchImpl).not.toHaveBeenCalled();
  });
  it("maps 401 to signedOut and other failures to unavailable", async () => {
    for (const [status, code, kind] of [[401, "unauthorized", "signedOut"], [503, "unavailable", "unavailable"]] as const) {
      const api = createApi({ baseUrl, fetchImpl: async () => Response.json({ code }, { status }) });
      await expect(readTimeMachineVersions("d", api)).resolves.toEqual({ kind });
    }
  });
  const answering = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  it("reads a comparison through the generated client and keeps only the blocks", async () => {
    const blocks = [
      { kind: "heading", level: 2, change: "unchanged", text: "Uvod" },
      { kind: "paragraph", change: "removed", text: "stara rečenica" },
      { kind: "paragraph", change: "added", text: "nova rečenica" },
    ];
    const fetchImpl = answering({ from: 1, to: 2, blocks });
    await expect(readTimeMachineComparison("ogledni rad/1", 1, 2, createApi({ baseUrl, fetchImpl }))).resolves.toEqual({ kind: "ready", blocks });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${baseUrl}/api/v1/works/${encodeURIComponent("ogledni rad/1")}/compare?from=1&to=2`);
    expect(init?.method).toBe("GET");
  });
  it.each([[2, 3], [1, 2], [2, 4]])("rejects blocks for revisions %i to %i when 1 to 3 were requested", async (from, to) => {
    const blocks = [{ kind: "paragraph", change: "added", text: "Druga verzija" }];
    const api = createApi({ baseUrl, fetchImpl: answering({ from, to, blocks }) });
    await expect(readTimeMachineComparison("d", 1, 3, api)).resolves.toEqual({ kind: "unavailable" });
  });
  it("sends older first and refuses a same or reversed pair without a call", async () => {
    const fetchImpl = answering({ from: 1, to: 3, blocks: [] });
    const api = createApi({ baseUrl, fetchImpl });
    await readTimeMachineComparison("d", 1, 3, api);
    expect(String(fetchImpl.mock.calls[0]![0])).toContain("from=1&to=3");
    await expect(readTimeMachineComparison("d", 3, 3, api)).resolves.toEqual({ kind: "unavailable" });
    await expect(readTimeMachineComparison("d", 3, 1, api)).resolves.toEqual({ kind: "unavailable" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it("maps 401 to signedOut, 404 to notFound and the rest to unavailable", async () => {
    for (const [status, code, kind] of [[401, "unauthorized", "signedOut"], [404, "not_found", "notFound"], [503, "unavailable", "unavailable"]] as const) {
      const api = createApi({ baseUrl, fetchImpl: answering({ code }, status) });
      await expect(readTimeMachineComparison("d", 1, 2, api)).resolves.toEqual({ kind });
    }
  });
  it("reads one version's document through the generated client, read only", async () => {
    const document = JSON.stringify({ schemaVersion: 2, nodes: [] });
    const fetchImpl = answering({ revision: 2, document });
    await expect(readTimeMachineVersion("ogledni rad/1", 2, createApi({ baseUrl, fetchImpl }))).resolves.toEqual({ kind: "ready", revision: 2, document });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${baseUrl}/api/v1/works/${encodeURIComponent("ogledni rad/1")}/versions/2`);
    expect(init?.method).toBe("GET");
  });
  it("refuses a bad revision without a call and never takes another revision or a comparison as the version", async () => {
    const fetchImpl = answering({ revision: 3, document: "{}" });
    const api = createApi({ baseUrl, fetchImpl });
    await expect(readTimeMachineVersion("d", 0, api)).resolves.toEqual({ kind: "unavailable" });
    expect(fetchImpl).not.toHaveBeenCalled();
    await expect(readTimeMachineVersion("d", 2, api)).resolves.toEqual({ kind: "unavailable" });
    const compared = createApi({ baseUrl, fetchImpl: answering({ from: 1, to: 2, blocks: [] }) });
    await expect(readTimeMachineVersion("d", 2, compared)).resolves.toEqual({ kind: "unavailable" });
    for (const [status, code, kind] of [[401, "unauthorized", "signedOut"], [404, "not_found", "notFound"], [503, "unavailable", "unavailable"]] as const) {
      await expect(readTimeMachineVersion("d", 1, createApi({ baseUrl, fetchImpl: answering({ code }, status) }))).resolves.toEqual({ kind });
    }
  });
});
