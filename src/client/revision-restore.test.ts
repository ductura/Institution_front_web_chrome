import { describe, expect, it, vi } from "vitest";

import { createApi } from "./api";
import { postParagraphRestore, postRevisionRestore } from "./revision-restore";

const baseUrl = "https://ductura.example.invalid";
const reply = (body: unknown, status = 200) => {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  return { fetchImpl, api: createApi({ baseUrl, fetchImpl }) };
};

describe("recording the exact confirmed restore revision", () => {
  it.each(["recorded", "already_recorded"])("confirms %s only for the revision whose receipt the caller verified", async (outcome) => {
    const { api, fetchImpl } = reply({ outcome, revision: 5 });
    expect(await postRevisionRestore("ogledni rad/1", 2, 5, api)).toEqual({ kind: "recorded", revision: 5 });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${baseUrl}/api/v1/works/${encodeURIComponent("ogledni rad/1")}/restores`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ fromRevision: 2, revision: 5 });
  });

  it.each([
    { outcome: "recorded", revision: 4 },
    { outcome: "already_recorded", revision: 4 },
    { outcome: "recorded", revision: 6 },
    { outcome: "recorded", revision: "5" },
    { outcome: "recorded", revision: 5, extra: true },
    { outcome: "recorded" },
    { outcome: "no_matching_revision", revision: 5 },
  ])("rejects an unrelated or malformed answer %j", async (body) => {
    expect(await postRevisionRestore("rad-1", 2, 5, reply(body).api)).toEqual({ kind: "unavailable" });
  });

  it("keeps no_matching_revision distinct from a recorded label", async () => {
    expect(await postRevisionRestore("rad-1", 2, 5, reply({ outcome: "no_matching_revision" }).api)).toEqual({ kind: "notMatched" });
  });

  it.each([
    [0, 5], [-1, 5], [2.5, 5], [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
    [2, 2], [2, 1], [2, 2.5], [2, Number.MAX_SAFE_INTEGER + 1], [NaN, 5], [2, Infinity],
  ])("sends no request for from %s / revision %s", async (from, revision) => {
    const { api, fetchImpl } = reply({ outcome: "recorded", revision: 5 });
    expect(await postRevisionRestore("rad-1", from, revision, api)).toEqual({ kind: "unavailable" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([[401, "unauthorized", "signedOut"], [404, "not_found", "rejected"], [422, "invalid_input", "rejected"], [400, "bad_request", "unavailable"], [503, "unavailable", "unavailable"]] as const)(
    "maps HTTP %s without claiming a recorded label", async (status, code, kind) => {
      expect(await postRevisionRestore("rad-1", 2, 5, reply({ code }, status).api)).toEqual({ kind });
    },
  );

  it("a transport failure never confirms the label", async () => {
    const api = createApi({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } });
    expect(await postRevisionRestore("rad-1", 2, 5, api)).toEqual({ kind: "unavailable" });
  });

  // R-205: one paragraph has its own route and otherwise the same rules.
  const BLOCK = "aaaaaaaa-0000-4000-8000-00000000000a";

  it("records one paragraph on its own route and believes only the asked revision", async () => {
    const { api, fetchImpl } = reply({ outcome: "already_recorded", revision: 5 });
    expect(await postParagraphRestore("rad-1", 2, 5, BLOCK, api)).toEqual({ kind: "recorded", revision: 5 });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(`${baseUrl}/api/v1/works/rad-1/paragraph-restores`);
    expect(JSON.parse(String(init?.body))).toEqual({ fromRevision: 2, revision: 5, blockId: BLOCK });
    expect(await postParagraphRestore("rad-1", 2, 6, BLOCK, api)).toEqual({ kind: "unavailable" });
  });

  it("keeps a paragraph the server does not find in that version apart, and never asks for a wrong order", async () => {
    const { api, fetchImpl } = reply({ outcome: "no_matching_revision" });
    expect(await postParagraphRestore("rad-1", 2, 5, BLOCK, api)).toEqual({ kind: "notMatched" });
    expect(await postParagraphRestore("rad-1", 5, 5, BLOCK, api)).toEqual({ kind: "unavailable" });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
