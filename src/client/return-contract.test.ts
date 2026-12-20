import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import { returnWorkForRevision } from "./return-for-revision";

const baseUrl = "https://ductura.example.invalid";
const target = "00000000-0000-4000-8000-000000000a05";
const comment = "Dopuni uvod.";

describe("work.return-for-revision.post on the wire", () => {
  it("carries the displayed submission through createApi and does not retry a stale decision", async () => {
    const fetchImpl = vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
      Response.json({
        error: "conflict", code: "conflict", messageKey: "errors.conflict",
        status: 409, requestId: "00000000-0000-4000-8000-000000110313",
      }, { status: 409 }));
    const call = createApi({ baseUrl, fetchImpl });
    const answer = await returnWorkForRevision("doc-a", comment, null, target, call);
    expect(answer.kind).toBe("conflict");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(baseUrl + "/api/v1/works/doc-a/return-for-revision");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ comment, expectedSubmissionId: target });
  });

  it("refuses an invalid ID instead of removing the guard and sending the comment", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const call = createApi({ baseUrl, fetchImpl });
    for (const expectedSubmissionId of ["", "not-a-uuid", target.toUpperCase(), target + "\n"]) {
      expect(await call("work.return-for-revision.post", {
        params: { documentId: "doc-a" }, query: undefined, body: { comment, expectedSubmissionId },
      })).toMatchObject({ ok: false, code: "client_rejected" });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
