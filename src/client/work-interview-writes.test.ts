import { describe, expect, it, vi } from "vitest";

import * as interview from "./work-interview";

const DOC = "3f0c6a52-6a0b-4b53-9d5e-0f7f1c2d3e4f";
const at = (status: number, code: string) => ({
  baseUrl: "http://localhost",
  fetchImpl: vi.fn(async () => new Response(JSON.stringify({ code }), { status, headers: { "content-type": "application/json" } })),
});

describe("interview writes", () => {
  it.each([[403, "forbidden"], [429, "rate_limited"]])("says a %s was refused, so nothing was written", async (status, code) => {
    expect((await interview.inviteToInterview(DOC, at(status, code))).kind).toBe("rejected");
  });

  it("keeps a server error apart from a refusal: it may have been written", async () => {
    expect((await interview.inviteToInterview(DOC, at(503, "unavailable"))).kind).toBe("unavailable");
  });
});
