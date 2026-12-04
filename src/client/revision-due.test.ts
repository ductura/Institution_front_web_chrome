import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import { readRevisionDue } from "./revision-due";

const baseUrl = "https://ductura.example.invalid";
const answering = (body: unknown, status = 200) => createApi({ baseUrl, fetchImpl: vi.fn<typeof fetch>(async () => Response.json(body, { status })) });
const AT = "2026-12-01T09:00:00.000Z";

describe("readRevisionDue", () => {
  it("reads the open round through the generated client", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ returned: { round: 2, revisionDueAt: "2026-12-10T10:00:00.000Z", returnedAt: AT } }));
    const read = await readRevisionDue("izmisljeni-rad-1", createApi({ baseUrl, fetchImpl }));
    expect(read).toEqual({ kind: "ready", returned: { round: 2, revisionDueAt: "2026-12-10T10:00:00.000Z", returnedAt: AT } });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toContain("izmisljeni-rad-1");
    expect(init?.method).toBe("GET");
  });
  it("says ready with no round when nothing was sent back", async () => {
    await expect(readRevisionDue("d", answering({ returned: null }))).resolves.toEqual({ kind: "ready", returned: null });
  });
  it("keeps a missing date as null", async () => {
    const read = await readRevisionDue("d", answering({ returned: { round: 1, revisionDueAt: null, returnedAt: AT } }));
    expect(read).toEqual({ kind: "ready", returned: { round: 1, revisionDueAt: null, returnedAt: AT } });
  });
  it("maps 401, 404 and other failures honestly", async () => {
    for (const [status, code, kind] of [[401, "unauthorized", "signedOut"], [404, "not_found", "notFound"], [503, "unavailable", "unavailable"]] as const) {
      await expect(readRevisionDue("d", answering({ code }, status))).resolves.toEqual({ kind });
    }
  });
  it("refuses a round that is not a positive integer", async () => {
    await expect(readRevisionDue("d", answering({ returned: { round: 0, revisionDueAt: null, returnedAt: AT } }))).resolves.toEqual({ kind: "unavailable" });
  });
});
