// WEB-IP-LANAC (Codex on WEB#1334): the deployed host's own API proxy. On a standalone Vercel deployment the root
// /api/v1/* reaches app/api/v1/[...path] through vercel.json, and that route passes it on to the institution server
// with the signed client address. These tests import the mounted route itself, not only the helper behind it.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_REWRITE } from "./rewrites";

const VECTOR_KEY = "\u0001".repeat(32);
const VECTOR_SIG = "d11aSaAI0Qtup0kyjD7AoMmNDA1aNTVK8xJQXmc-S-0";
const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

type Seen = { url: string; headers: Headers };

describe("the host's API route (app/api/v1/[...path])", () => {
  const seen: Seen[] = [];

  beforeEach(() => {
    seen.length = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      seen.push({ url: String(input), headers: new Headers(init?.headers) });
      return Response.json({ ok: true });
    });
    vi.stubEnv("INSTITUTION_SERVER_URL", "http://srv.test");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_700_000_000_123);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is what vercel.json sends the root API path to", () => {
    const vercel = JSON.parse(readFileSync(join(import.meta.dirname, "../vercel.json"), "utf8")) as { rewrites?: unknown };
    expect(vercel.rewrites).toEqual([API_REWRITE]);
  });

  it("answers every method the API has", async () => {
    const route = await import("../app/api/v1/[...path]/route.ts");
    for (const method of METHODS) expect(typeof route[method]).toBe("function");
    expect(route.runtime).toBe("nodejs");
    expect(route.dynamic).toBe("force-dynamic");
  });

  it("signs the client address on Vercel with the key, for the server's path, and drops the client's own", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("DUCTURA_EDGE_IP_KEY", VECTOR_KEY);
    const { GET } = await import("../app/api/v1/[...path]/route.ts");
    const res = await GET(new Request("https://staging.test/aplikacija/api/v1/session", {
      headers: { "x-vercel-forwarded-for": "192.0.2.10", "x-ductura-client-ip": "203.0.113.66", "x-ductura-client-ip-sig": "forged" },
    }));
    expect(res.status).toBe(200);
    expect(seen.map((call) => call.url)).toEqual(["http://srv.test/api/v1/session"]);
    const headers = seen[0]?.headers;
    expect(headers?.get("x-ductura-client-ip")).toBe("192.0.2.10");
    expect(headers?.get("x-ductura-client-ip-ts")).toBe("1700000000");
    expect(headers?.get("x-ductura-client-ip-sig")).toBe(VECTOR_SIG);
  });

  it("off a standalone Vercel deployment answers 404 and never calls the server", async () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("DUCTURA_EDGE_IP_KEY", VECTOR_KEY);
    const route = await import("../app/api/v1/[...path]/route.ts");
    for (const method of METHODS) {
      const res = await route[method](new Request("https://app.test/aplikacija/api/v1/me", {
        method, headers: { "x-vercel-forwarded-for": "192.0.2.10" },
      }));
      expect(res.status).toBe(404);
    }
    expect(seen).toEqual([]);
  });

  it("without the key sends none of the headers, the client's own included", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("DUCTURA_EDGE_IP_KEY", "");
    const { POST } = await import("../app/api/v1/[...path]/route.ts");
    await POST(new Request("https://staging.test/aplikacija/api/v1/auth/logout", {
      method: "POST", headers: { "x-vercel-forwarded-for": "192.0.2.10", "x-ductura-client-ip": "203.0.113.66" },
    }));
    expect(seen.map((call) => call.url)).toEqual(["http://srv.test/api/v1/auth/logout"]);
    expect([...(seen[0]?.headers.keys() ?? [])].filter((name) => name.startsWith("x-ductura-client-ip"))).toEqual([]);
  });
});
