import { describe, expect, it, vi } from "vitest";

import { readAiTransfers } from "./ai-transfers";
import { createApi } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };

const baseUrl = "https://ductura.example.invalid";
const answering = (body: unknown, status = 200) => createApi({ baseUrl, fetchImpl: vi.fn<typeof fetch>(async () => Response.json(body, { status })) });
const vector = (name: string) => vectors.find(v => v.route === "work.ai-transfers.get" && v.name === name)!.response;

describe("readAiTransfers", () => {
  it("reads when each transfer was recorded and keeps an unknown level unknown", async () => {
    const read = await readAiTransfers("izmisljeni-prijenos-1", answering(vector("known-and-unknown-level").body));
    expect(read).toEqual({ kind: "ready", transfers: new Map([
      ["00000000-0000-4000-8000-0000000019f1", { transferredAt: "2026-12-31T10:05:00.000Z", levelName: null }],
      ["00000000-0000-4000-8000-0000000019f2", { transferredAt: "2026-12-31T10:20:00.000Z", levelName: "AI uz izjavu" }],
    ]) });
  });
  it("says ready and empty only when the server says there are none", async () => {
    await expect(readAiTransfers("d", answering({ transfers: [] }))).resolves.toEqual({ kind: "ready", transfers: new Map() });
  });
  it("never turns a failed read or an older server without the route into an empty list", async () => {
    for (const status of [401, 403, 404, 503]) {
      await expect(readAiTransfers("d", answering(vector(status === 401 ? "unauthorized" : "unavailable").body, status))).resolves.toEqual({ kind: "unavailable" });
    }
    const missing = createApi({ baseUrl, fetchImpl: vi.fn<typeof fetch>(async () => new Response("<!doctype html>", { status: 404 })) });
    await expect(readAiTransfers("d", missing)).resolves.toEqual({ kind: "unavailable" });
    const down = createApi({ baseUrl, fetchImpl: vi.fn<typeof fetch>(async () => { throw new TypeError("offline"); }) });
    await expect(readAiTransfers("d", down)).resolves.toEqual({ kind: "unavailable" });
  });
});
