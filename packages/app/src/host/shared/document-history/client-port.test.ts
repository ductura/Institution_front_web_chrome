import { describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../src/client/api.ts";
import { clientDocumentHistoryPort } from "./client-port";
import { loadHistory } from "./model";

const baseUrl = "https://ductura.example.invalid";
const item = (n: number, state: string, over: Record<string, unknown> = {}) => ({
  importId: `0000000${n}-0000-4000-8000-000000000000`, importKind: "file-upload", fileFormat: "docx", rawByteLength: 1000,
  fileName: `izmisljeno-${n}.docx`, baseRevision: 1, preparedAt: "2026-11-10T09:00:00.000Z", state,
  confirmedAt: state === "confirmed" ? "2026-11-10T09:30:00.000Z" : null, eventId: null, ...over,
});

function answering(status: number, body: unknown) {
  return vi.fn<typeof fetch>(async () => Response.json(body, { status }));
}
const portOver = (fetchImpl: typeof fetch) => clientDocumentHistoryPort(createApi({ baseUrl, fetchImpl }));

describe("document history real port (F4-PM2-R14)", () => {
  it("reads work.imports.get for the given work and keeps only confirmed imports", async () => {
    const fetchImpl = answering(200, { imports: [item(1, "confirmed"), item(2, "pending"), item(3, "expired"), item(4, "confirmed", { fileFormat: "pdf", fileName: null })] });
    const read = await portOver(fetchImpl).read("rad-1");
    expect(new URL(String(fetchImpl.mock.calls[0]![0])).pathname).toBe("/api/v1/works/rad-1/imports");
    expect(fetchImpl.mock.calls[0]![1]?.method).toBe("GET");
    expect(read).toEqual({ kind: "ready", imports: [
      { id: "00000001-0000-4000-8000-000000000000", importedAt: "2026-11-10T09:30:00.000Z", source: "docx", claims: { fileName: "izmisljeno-1.docx" } },
      { id: "00000004-0000-4000-8000-000000000000", importedAt: "2026-11-10T09:30:00.000Z", source: "pdf", claims: {} },
    ] });
  });

  it("shows an empty list when nothing was confirmed, not an error", async () => {
    const view = await loadHistory(portOver(answering(200, { imports: [item(1, "pending")] })), "rad-1");
    expect(view).toEqual({ kind: "empty" });
  });

  it("401 is signedOut; a stranger's work (404) and 503 are unavailable, never a made-up list", async () => {
    expect(await portOver(answering(401, { code: "unauthorized" })).read("rad-1")).toEqual({ kind: "signedOut" });
    expect(await portOver(answering(404, { code: "not_found" })).read("tudji-rad")).toEqual({ kind: "unavailable" });
    expect(await portOver(answering(503, { code: "unavailable" })).read("rad-1")).toEqual({ kind: "unavailable" });
  });

  it("an answer outside the contract shape and a network failure are unavailable", async () => {
    expect(await portOver(answering(200, { imports: [{ importId: "x" }] })).read("rad-1")).toEqual({ kind: "unavailable" });
    expect(await portOver(vi.fn<typeof fetch>(async () => { throw new Error("offline"); })).read("rad-1")).toEqual({ kind: "unavailable" });
  });
});
