import { describe, expect, it } from "vitest";

import { createApi } from "./api";

/**
 * "Prijavi problem" and the list for the administrator: both routes are in the
 * published contract, so the generated client sends them instead of refusing
 * them before any request (status 0, client_rejected).
 */
const REPORT = {
  appVersion: "0.1.0",
  browser: { family: "chromium", major: 120 },
  category: "technical",
  description: "Ogledni opis problema.",
  route: "/student",
  syncState: null,
} as const;

function apiAnswering(status: number, body: unknown, seen: { method: string; url: string; body: string | null }[]) {
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    seen.push({ method: init?.method ?? "GET", url: String(url), body: typeof init?.body === "string" ? init.body : null });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return createApi({ baseUrl: "http://example.test", fetchImpl });
}

describe("problem report wire", () => {
  it("sends support.problem-report.post with only the closed list of fields", async () => {
    const seen: { method: string; url: string; body: string | null }[] = [];
    const answer = await apiAnswering(201, { reference: "PR-0123456789" }, seen)("support.problem-report.post", { body: REPORT } as never);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.method).toBe("POST");
    expect(seen[0]?.url).toBe("http://example.test/api/v1/support/problem-report");
    expect(Object.keys(JSON.parse(seen[0]?.body ?? "{}")).sort()).toEqual(["appVersion", "browser", "category", "description", "route", "syncState"]);
    expect(answer).toMatchObject({ ok: true, status: 201 });
  });

  it("takes the requestKey of a repeated report, and nothing that is not a key", async () => {
    const seen: { method: string; url: string; body: string | null }[] = [];
    const call = apiAnswering(201, { reference: "PR-0123456789" }, seen);
    const requestKey = "00000000-0000-4000-8000-0000000000a1";
    expect(await call("support.problem-report.post", { body: { ...REPORT, requestKey } } as never)).toMatchObject({ ok: true });
    expect(JSON.parse(seen[0]!.body!)).toEqual({ ...REPORT, requestKey });
    expect(await call("support.problem-report.post", { body: { ...REPORT, requestKey: "tekst rada" } } as never)).toMatchObject({ ok: false, status: 0 });
    expect(seen).toHaveLength(1);
  });

  it("refuses an extra field before any request (no work content can leave)", async () => {
    const seen: { method: string; url: string; body: string | null }[] = [];
    const answer = await apiAnswering(201, { reference: "PR-0123456789" }, seen)(
      "support.problem-report.post",
      { body: { ...REPORT, workText: "tekst rada" } } as never,
    );
    expect(seen).toHaveLength(0);
    expect(answer).toMatchObject({ ok: false, status: 0 });
  });

  it("reads support.problem-reports.get for the administrator and refuses nothing", async () => {
    const seen: { method: string; url: string; body: string | null }[] = [];
    const answer = await apiAnswering(200, { reports: [], truncated: false }, seen)("support.problem-reports.get", {} as never);
    expect(seen[0]?.method).toBe("GET");
    expect(seen[0]?.url).toBe("http://example.test/api/v1/problem-reports");
    expect(answer).toMatchObject({ ok: true, status: 200 });
  });
});
