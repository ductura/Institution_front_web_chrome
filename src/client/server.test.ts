// WEB-02: the /api/v1 bridge of the Next.js app, over a fake transport.
// WEB-IP-LANAC: the signed client address (edge-ip.ts) on both ways to the server.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { cookieTransport, forwardToServer, isClientIpHeader, wireMethod } from "./api";
import {
  canonicalIp, CLIENT_IP_HEADER, CLIENT_IP_SIG_HEADER, CLIENT_IP_TS_HEADER, clientIpMessage, clientIpStamp, edgeIpKey,
  platformClientIp, signClientIp,
} from "./edge-ip";
import { currentRequestHeaders, DEFAULT_SERVER_URL, hostForwarder, institutionServerUrl, serverTransport } from "./server";

type Seen = { url: string; init: RequestInit };

function fakeServer(response: () => Response) {
  const seen: Seen[] = [];
  const transport: typeof fetch = async (input, init) => {
    seen.push({ url: String(input), init: init ?? {} });
    return response();
  };
  return { seen, transport };
}

describe("institutionServerUrl", () => {
  it("is the local server without INSTITUTION_SERVER_URL or with an empty one", () => {
    expect(institutionServerUrl({})).toBe(DEFAULT_SERVER_URL);
    expect(institutionServerUrl({ INSTITUTION_SERVER_URL: "  " })).toBe(DEFAULT_SERVER_URL);
  });

  it("takes the variable without trailing slashes", () => {
    expect(institutionServerUrl({ INSTITUTION_SERVER_URL: "http://srv.test:4000//" })).toBe("http://srv.test:4000");
  });
});

describe("forwardToServer", () => {
  it("passes method, path, query, body and cookie on, without hop-by-hop headers", async () => {
    const { seen, transport } = fakeServer(() => Response.json({ ok: true }));
    const request = new Request("http://web.test:3000/api/v1/institution/enrollments?x=1", {
      method: "POST",
      headers: { cookie: "s=abc", "content-type": "application/json", connection: "keep-alive", origin: "http://web.test:3000" },
      body: JSON.stringify({ code: "UPIS2026DEMO" }),
    });
    const res = await forwardToServer(request, "http://srv.test:4000", transport);
    expect(res.status).toBe(200);
    expect(seen).toHaveLength(1);
    const [call] = seen;
    expect(call?.url).toBe("http://srv.test:4000/api/v1/institution/enrollments?x=1");
    expect(call?.init.method).toBe("POST");
    expect(call?.init.redirect).toBe("manual");
    const headers = new Headers(call?.init.headers);
    expect(headers.get("cookie")).toBe("s=abc");
    expect(headers.get("origin")).toBe("http://web.test:3000");
    expect(headers.get("connection")).toBeNull();
    expect(headers.get("x-forwarded-host")).toBe("web.test:3000");
    expect(headers.get("x-forwarded-proto")).toBe("http");
    expect(new TextDecoder().decode(call?.init.body as ArrayBuffer)).toBe('{"code":"UPIS2026DEMO"}');
  });

  it("returns a redirect as it is, with every Set-Cookie", async () => {
    const { transport } = fakeServer(() => {
      const headers = new Headers({ location: "/" });
      headers.append("set-cookie", "s=; Max-Age=0; Path=/; HttpOnly");
      headers.append("set-cookie", "t=1; Path=/");
      return new Response(null, { status: 303, headers });
    });
    const res = await forwardToServer(new Request("http://web.test/api/v1/auth/logout", { method: "POST" }), "http://srv.test", transport);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.getSetCookie()).toEqual(["s=; Max-Age=0; Path=/; HttpOnly", "t=1; Path=/"]);
  });

  it("sends no body for GET and drops the encoding the transport already undid", async () => {
    const { seen, transport } = fakeServer(() => new Response("{}", { headers: { "content-encoding": "gzip", "content-type": "application/json" } }));
    const res = await forwardToServer(new Request("http://web.test/api/v1/me"), "http://srv.test", transport);
    expect(seen[0]?.init.body).toBeUndefined();
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(await res.text()).toBe("{}");
  });

  it("does not pass on a path outside /api/v1/", async () => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    for (const path of ["/api/v10/me", "/api/v1", "/api/other", "/"]) {
      const res = await forwardToServer(new Request(`http://web.test${path}`), "http://srv.test", transport);
      expect(res.status).toBe(404);
    }
    expect(seen).toEqual([]);
  });

  it.each([
    "//other.test/api/v1/me", "///other.test/api/v1/me", "/\\other.test/api/v1/me", "\\\\other.test\\api\\v1\\me",
    "/api/v1/../admin", "/api/v1/%2e%2e/admin", "/api/v1/%2E%2E/%2e%2e/admin", "/api/v1/.%2e/admin", "/api/v1/..\\admin", "/api/v1/a/../../admin",
  ])("does not pass on %s", async (path) => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    const res = await forwardToServer(new Request(`http://web.test${path}`), "http://srv.test", transport);
    expect([res.status, await res.json()]).toEqual([404, { error: "not_found" }]);
    expect(seen).toEqual([]);
  });

  // An address no URL parser has tidied yet: only the check of the composed one stops it.
  it.each(["/api/v1/../admin", "/api/v1/%2e%2e/admin", "/api/v1/..\\admin", "/api/v1/../../..//other.test/me"])("does not pass on an untidied %s", async (pathname) => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    const url = { pathname, search: "", host: "web.test", protocol: "http:" } as URL;
    const res = await forwardToServer(new Request("http://web.test/api/v1/me"), "http://srv.test", transport, undefined, { url, body: undefined });
    expect([res.status, seen]).toEqual([404, []]);
  });

  it.each([
    ["/api/v1/me"], ["/api/v1/works/a%20b%2Fc?x=1&y=%C4%8D"], ["/api/v1/me?"],
    ["/api/v1/me?next=https://other.test/api/v1/me"], ["/api/v1/me?next=//other.test/../x"],
    ["/api/v1//other.test/me"], ["/api/v1/https://other.test/me"], ["/api/v1/a@other.test:81/me"], ["/api/v1/a/../me", "/api/v1/me"],
  ])("passes %s on to the server alone", async (path, sent = path) => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    const res = await forwardToServer(new Request(`http://web.test${path}`), "http://srv.test:4000", transport);
    expect(res.status).toBe(200);
    expect(seen.map((call) => call.url)).toEqual([`http://srv.test:4000${sent.replace(/\?$/u, "")}`]);
  });

  it("is 502 when the server cannot be reached", async () => {
    const transport: typeof fetch = async () => {
      throw new TypeError("fetch failed");
    };
    const res = await forwardToServer(new Request("http://web.test/api/v1/me"), "http://srv.test", transport);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "server_unavailable" });
  });
});

describe("cookieTransport", () => {
  it("adds the request's cookie and keeps the other headers", async () => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    await cookieTransport("s=abc", transport)("http://srv.test/api/v1/me", { headers: { accept: "application/json" } });
    const headers = new Headers(seen[0]?.init.headers);
    expect(headers.get("cookie")).toBe("s=abc");
    expect(headers.get("accept")).toBe("application/json");
  });

  it("sends no cookie header when there is none", async () => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    await cookieTransport("", transport)("http://srv.test/api/v1/me");
    expect(new Headers(seen[0]?.init.headers).has("cookie")).toBe(false);
  });
});

// The shared vector of SRV-IP-LANAC and WEB-IP-LANAC (Ductus#2063): key 32 bytes of 0x01, this exact message.
const VECTOR_KEY = "\u0001".repeat(32);
const VECTOR_MESSAGE = "v1|192.0.2.10|1700000000|GET|/api/v1/session";
const VECTOR_SIG = "d11aSaAI0Qtup0kyjD7AoMmNDA1aNTVK8xJQXmc-S-0";
const ON_VERCEL = { VERCEL: "1", DUCTURA_EDGE_IP_KEY: VECTOR_KEY };
const AT_VECTOR_TIME = () => 1_700_000_000_123;
const FORGED = { "x-ductura-client-ip": "203.0.113.66", "x-ductura-client-ip-ts": "1700000000", "X-Ductura-Client-IP-Sig": "forged", "x-ductura-client-ip-extra": "1" };

function clientIpOf(init: RequestInit | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  new Headers(init?.headers).forEach((value, name) => {
    if (isClientIpHeader(name)) out[name] = value;
  });
  return out;
}

describe("edge-ip: the signature", () => {
  it("matches the fixed vector of the contract", async () => {
    const key = edgeIpKey({ DUCTURA_EDGE_IP_KEY: VECTOR_KEY });
    expect(key).toEqual(new Uint8Array(32).fill(1));
    expect(clientIpMessage("192.0.2.10", "1700000000", "GET", "/api/v1/session")).toBe(VECTOR_MESSAGE);
    expect(await signClientIp(key as Uint8Array<ArrayBuffer>, VECTOR_MESSAGE)).toBe(VECTOR_SIG);
  });

  it("changes with every part of the message", async () => {
    const key = new Uint8Array(32).fill(1);
    for (const message of ["v1|192.0.2.11|1700000000|GET|/api/v1/session", "v1|192.0.2.10|1700000001|GET|/api/v1/session",
      "v1|192.0.2.10|1700000000|POST|/api/v1/session", "v1|192.0.2.10|1700000000|GET|/api/v1/me", "v2|192.0.2.10|1700000000|GET|/api/v1/session"]) {
      expect(await signClientIp(key, message)).not.toBe(VECTOR_SIG);
    }
  });

  it("signs with the first of two keys (rotation) and refuses a key under 32 bytes", () => {
    const second = "b".repeat(40);
    expect(edgeIpKey({ DUCTURA_EDGE_IP_KEY: ` ${"a".repeat(32)} , ${second}` })).toEqual(new TextEncoder().encode("a".repeat(32)));
    for (const value of [undefined, "", "  ", "a".repeat(31), `,${second}`, `${"a".repeat(31)},${second}`]) {
      expect(edgeIpKey({ DUCTURA_EDGE_IP_KEY: value })).toBeNull();
    }
  });
});

describe("edge-ip: the address", () => {
  it("writes IPv4 and IPv6 canonically", () => {
    expect(canonicalIp("192.0.2.10")).toBe("192.0.2.10");
    expect(canonicalIp("2001:DB8:0:0:0:0:0:1")).toBe("2001:db8::1");
    expect(canonicalIp("2001:db8:0:1:1:1:1:1")).toBe("2001:db8:0:1:1:1:1:1");
    expect(canonicalIp("::1")).toBe("::1");
    expect(canonicalIp("::ffff:192.0.2.10")).toBe("192.0.2.10");
  });

  it("refuses anything that is not one address", () => {
    for (const value of ["", "192.0.2", "192.0.2.256", "192.000.002.010", "01.2.3.4", "192.0.2.10:443", "[2001:db8::1]",
      "fe80::1%eth0", "2001:db8::1::2", "1.2.3.4, 5.6.7.8", "localhost", "192.0.2.10 ", "2001:db8:::1", "::g"]) {
      expect(canonicalIp(value), value).toBeNull();
    }
  });

  it("is taken only from the platform's own header, and only on Vercel", () => {
    const incoming = new Headers({ "x-vercel-forwarded-for": "192.0.2.10", "x-forwarded-for": "203.0.113.1", "x-real-ip": "203.0.113.2" });
    expect(platformClientIp(incoming, { VERCEL: "1" })).toBe("192.0.2.10");
    expect(platformClientIp(incoming, {})).toBeNull();
    expect(platformClientIp(incoming, { VERCEL: "0" })).toBeNull();
    expect(platformClientIp(new Headers({ "x-forwarded-for": "203.0.113.1", "x-real-ip": "203.0.113.2" }), { VERCEL: "1" })).toBeNull();
    expect(platformClientIp(new Headers({ "x-vercel-forwarded-for": "192.0.2.10, 203.0.113.1" }), { VERCEL: "1" })).toBeNull();
  });

  it("takes CF-Connecting-IP only when the origin is declared Cloudflare-only", () => {
    const behindCloudflare = { DUCTURA_ORIGIN_ONLY_CLOUDFLARE: "1" };
    const incoming = new Headers({ "cf-connecting-ip": "192.0.2.20", "x-forwarded-for": "203.0.113.1", "x-real-ip": "203.0.113.2" });
    expect(platformClientIp(incoming, behindCloudflare)).toBe("192.0.2.20");
    expect(platformClientIp(new Headers({ "cf-connecting-ip": "::ffff:192.0.2.20" }), behindCloudflare)).toBe("192.0.2.20");
    // Off by default, and only the exact value "1" turns it on: a forged header reaching the origin directly is ignored.
    for (const env of [{}, { DUCTURA_ORIGIN_ONLY_CLOUDFLARE: "0" }, { DUCTURA_ORIGIN_ONLY_CLOUDFLARE: "true" },
      { DUCTURA_ORIGIN_ONLY_CLOUDFLARE: " 1" }, { DUCTURA_ORIGIN_ONLY_CLOUDFLARE: "" }]) {
      expect(platformClientIp(incoming, env), JSON.stringify(env)).toBeNull();
    }
    // Neither other header stands in for it, and a list or a malformed value is refused.
    expect(platformClientIp(new Headers({ "x-forwarded-for": "203.0.113.1", "x-real-ip": "203.0.113.2" }), behindCloudflare)).toBeNull();
    expect(platformClientIp(new Headers({ "x-vercel-forwarded-for": "192.0.2.10" }), behindCloudflare)).toBeNull();
    expect(platformClientIp(new Headers({ "cf-connecting-ip": "192.0.2.20, 203.0.113.1" }), behindCloudflare)).toBeNull();
    expect(platformClientIp(new Headers({ "cf-connecting-ip": "192.0.2.20:1" }), behindCloudflare)).toBeNull();
    // On Vercel only Vercel's header counts, even with the switch on: a client-written CF-Connecting-IP is ignored.
    const both = new Headers({ "cf-connecting-ip": "203.0.113.9", "x-vercel-forwarded-for": "192.0.2.10" });
    expect(platformClientIp(both, { VERCEL: "1", ...behindCloudflare })).toBe("192.0.2.10");
    expect(platformClientIp(new Headers({ "cf-connecting-ip": "203.0.113.9" }), { VERCEL: "1", ...behindCloudflare })).toBeNull();
  });

  it("signs the Cloudflare address for the server, and nothing without the switch", async () => {
    const env = { DUCTURA_EDGE_IP_KEY: VECTOR_KEY, DUCTURA_ORIGIN_ONLY_CLOUDFLARE: "1" };
    const stamped = new Headers();
    await clientIpStamp(new Headers({ "cf-connecting-ip": "192.0.2.20" }), env, AT_VECTOR_TIME)(stamped, "GET", "/api/v1/me");
    expect(stamped.get("x-ductura-client-ip")).toBe("192.0.2.20");
    expect(stamped.get("x-ductura-client-ip-sig")).toBe(
      await signClientIp(edgeIpKey(env)!, clientIpMessage("192.0.2.20", stamped.get("x-ductura-client-ip-ts")!, "GET", "/api/v1/me")));
    const forged = new Headers();
    await clientIpStamp(new Headers({ "cf-connecting-ip": "192.0.2.20" }), { DUCTURA_EDGE_IP_KEY: VECTOR_KEY }, AT_VECTOR_TIME)(forged, "GET", "/api/v1/me");
    expect([...forged.keys()]).toEqual([]);
  });
});

describe("forwardToServer with the client address", () => {
  it("sends the signed address for the path and method the server sees", async () => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    const request = new Request("http://web.test/api/v1/session?x=1", { headers: { "x-vercel-forwarded-for": "192.0.2.10" } });
    await forwardToServer(request, "http://srv.test", transport, clientIpStamp(request.headers, ON_VERCEL, AT_VECTOR_TIME));
    expect(clientIpOf(seen[0]?.init)).toEqual({
      [CLIENT_IP_HEADER]: "192.0.2.10", [CLIENT_IP_TS_HEADER]: "1700000000", [CLIENT_IP_SIG_HEADER]: VECTOR_SIG,
    });
  });

  it("drops the client's own x-ductura-client-ip* headers, with and without a key", async () => {
    for (const env of [{}, ON_VERCEL, { VERCEL: "1" }]) {
      const { seen, transport } = fakeServer(() => Response.json({}));
      const request = new Request("http://web.test/api/v1/session", { headers: FORGED });
      await forwardToServer(request, "http://srv.test", transport, clientIpStamp(request.headers, env, AT_VECTOR_TIME));
      expect(clientIpOf(seen[0]?.init)).toEqual({});
    }
    const { seen, transport } = fakeServer(() => Response.json({}));
    const request = new Request("http://web.test/api/v1/session", { headers: { ...FORGED, "x-vercel-forwarded-for": "192.0.2.10" } });
    await forwardToServer(request, "http://srv.test", transport, clientIpStamp(request.headers, ON_VERCEL, AT_VECTOR_TIME));
    expect(clientIpOf(seen[0]?.init)).toEqual({
      [CLIENT_IP_HEADER]: "192.0.2.10", [CLIENT_IP_TS_HEADER]: "1700000000", [CLIENT_IP_SIG_HEADER]: VECTOR_SIG,
    });
  });

  it("drops them also without any stamp (the call as before WEB-IP-LANAC)", async () => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    await forwardToServer(new Request("http://web.test/api/v1/me", { headers: FORGED }), "http://srv.test", transport);
    expect(clientIpOf(seen[0]?.init)).toEqual({});
  });

  it("sends nothing without a key, off Vercel, or with an address that is not canonical", async () => {
    for (const [env, address] of [[{ VERCEL: "1" }, "192.0.2.10"], [{ DUCTURA_EDGE_IP_KEY: VECTOR_KEY }, "192.0.2.10"],
      [ON_VERCEL, "192.0.2.10:1"], [ON_VERCEL, ""]] as const) {
      const { seen, transport } = fakeServer(() => Response.json({}));
      const request = new Request("http://web.test/api/v1/session", { headers: { "x-vercel-forwarded-for": address } });
      await forwardToServer(request, "http://srv.test", transport, clientIpStamp(request.headers, env, AT_VECTOR_TIME));
      expect(seen).toHaveLength(1);
      expect(clientIpOf(seen[0]?.init)).toEqual({});
    }
  });

  it("goes on without the headers when the stamp fails", async () => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    const res = await forwardToServer(new Request("http://web.test/api/v1/me"), "http://srv.test", transport, async (headers) => {
      headers.set(CLIENT_IP_HEADER, "192.0.2.10");
      throw new Error("no clock");
    });
    expect(res.status).toBe(200);
    expect(clientIpOf(seen[0]?.init)).toEqual({});
  });
});

// Codex on WEB#1334: the deployed host (packages/app, basePath /aplikacija) proxies the root /api/v1/* through its own
// route (vercel.json rewrites it to /aplikacija/api/v1/*); that route must sign the client address.
describe("hostForwarder (the deployed host's API route) with the client address", () => {
  const HOST_ENV = { ...ON_VERCEL, INSTITUTION_SERVER_URL: "http://srv.test/" };

  it("passes the rewritten path on without the basePath, signed for the path and method the server sees", async () => {
    for (const path of ["/aplikacija/api/v1/session?x=1", "/api/v1/session?x=1"]) {
      const { seen, transport } = fakeServer(() => Response.json({ ok: true }));
      const forward = hostForwarder("/aplikacija", transport, HOST_ENV, AT_VECTOR_TIME);
      const res = await forward(new Request(`http://web.test${path}`, { headers: { ...FORGED, "x-vercel-forwarded-for": "192.0.2.10", cookie: "s=abc" } }));
      expect(res.status).toBe(200);
      expect(seen.map((call) => call.url)).toEqual(["http://srv.test/api/v1/session?x=1"]);
      expect(clientIpOf(seen[0]?.init)).toEqual({
        [CLIENT_IP_HEADER]: "192.0.2.10", [CLIENT_IP_TS_HEADER]: "1700000000", [CLIENT_IP_SIG_HEADER]: VECTOR_SIG,
      });
      expect(new Headers(seen[0]?.init.headers).get("cookie")).toBe("s=abc");
    }
  });

  it("keeps the method and the body, and signs that method", async () => {
    const { seen, transport } = fakeServer(() => new Response(null, { status: 204 }));
    const forward = hostForwarder("/aplikacija", transport, HOST_ENV, AT_VECTOR_TIME);
    const body = JSON.stringify({ title: "Ogledni naslov" });
    const res = await forward(new Request("http://web.test/aplikacija/api/v1/session", {
      method: "POST", body, headers: { "content-type": "application/json", "x-vercel-forwarded-for": "192.0.2.10" },
    }));
    expect(res.status).toBe(204);
    expect(seen[0]?.init.method).toBe("POST");
    expect(new TextDecoder().decode(seen[0]?.init.body as ArrayBuffer)).toBe(body);
    const key = new Uint8Array(32).fill(1);
    expect(clientIpOf(seen[0]?.init)[CLIENT_IP_SIG_HEADER]).toBe(await signClientIp(key, "v1|192.0.2.10|1700000000|POST|/api/v1/session"));
  });

  it("forwards the single buffer read from a rewritten binary request with its headers", async () => {
    const { seen, transport } = fakeServer(() => new Response(null, { status: 204 }));
    const bytes = new Uint8Array([0, 255, 128, 13, 10]);
    const request = new Request("https://web.test/aplikacija/api/v1/files?name=a%2Bb", {
      method: "PUT", body: bytes,
      headers: { "content-type": "application/octet-stream", cookie: "s=abc", connection: "keep-alive" },
    });
    const read = vi.spyOn(request, "arrayBuffer");
    await hostForwarder("/aplikacija", transport, HOST_ENV, AT_VECTOR_TIME)(request);
    expect(read).toHaveBeenCalledTimes(1);
    expect(seen.map((call) => call.url)).toEqual(["http://srv.test/api/v1/files?name=a%2Bb"]);
    const init = seen[0]?.init;
    expect(init?.method).toBe("PUT");
    expect(init?.body).toBe(await read.mock.results[0]?.value);
    expect(new Uint8Array(init?.body as ArrayBuffer)).toEqual(bytes);
    const headers = new Headers(init?.headers);
    expect(headers.get("content-type")).toBe("application/octet-stream");
    expect(headers.get("cookie")).toBe("s=abc");
    expect(headers.get("connection")).toBeNull();
    expect(headers.get("x-forwarded-host")).toBe("web.test");
    expect(headers.get("x-forwarded-proto")).toBe("https");
  });

  it("drops the client's own headers and adds nothing without a key", async () => {
    for (const env of [{ VERCEL: "1", INSTITUTION_SERVER_URL: "http://srv.test" },
      { VERCEL: "1", DUCTURA_EDGE_IP_KEY: "too short", INSTITUTION_SERVER_URL: "http://srv.test" }]) {
      const { seen, transport } = fakeServer(() => Response.json({}));
      await hostForwarder("/aplikacija", transport, env, AT_VECTOR_TIME)(new Request("http://web.test/aplikacija/api/v1/me", {
        headers: { ...FORGED, "x-vercel-forwarded-for": "192.0.2.10" },
      }));
      expect(seen.map((call) => call.url)).toEqual(["http://srv.test/api/v1/me"]);
      expect(clientIpOf(seen[0]?.init)).toEqual({});
    }
  });

  it("off a standalone Vercel deployment answers 404 and never calls the server, key or not", async () => {
    for (const env of [{ INSTITUTION_SERVER_URL: "http://srv.test" }, { ...HOST_ENV, VERCEL: "0" },
      { DUCTURA_EDGE_IP_KEY: VECTOR_KEY, INSTITUTION_SERVER_URL: "http://srv.test" }, { ...HOST_ENV, VERCEL: "true" }]) {
      for (const [path, method] of [["/aplikacija/api/v1/me", "GET"], ["/api/v1/me", "GET"], ["/aplikacija/api/v1/auth/logout", "POST"]]) {
        const { seen, transport } = fakeServer(() => Response.json({}));
        const res = await hostForwarder("/aplikacija", transport, env, AT_VECTOR_TIME)(new Request(`http://web.test${path}`, {
          method, headers: { "x-vercel-forwarded-for": "192.0.2.10" },
        }));
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: "not_found" });
        expect(seen).toEqual([]);
      }
    }
  });

  it("answers 404 for a path outside the API, without calling the server", async () => {
    for (const path of ["/aplikacija/api/v1", "/aplikacija/student/moji-zadaci", "/aplikacija/api/v2/me", "/aplikacijaapi/v1/me", "/other/api/v1/me"]) {
      const { seen, transport } = fakeServer(() => Response.json({}));
      const res = await hostForwarder("/aplikacija", transport, HOST_ENV, AT_VECTOR_TIME)(new Request(`http://web.test${path}`));
      expect(res.status).toBe(404);
      expect(seen).toEqual([]);
    }
  });
});

describe("serverTransport (server-side reads) with the client address", () => {
  it("signs the call's own method and path, from the request being rendered", async () => {
    const { seen, transport } = fakeServer(() => Response.json({}));
    const incoming = async () => new Headers({ "x-vercel-forwarded-for": "192.0.2.10", cookie: "s=abc" });
    const stamp = clientIpStamp(incoming, ON_VERCEL, AT_VECTOR_TIME);
    await cookieTransport("s=abc", transport, stamp)("http://srv.test/api/v1/session?y=2", { headers: { "x-ductura-client-ip": "203.0.113.66" } });
    await cookieTransport("s=abc", transport, stamp)(new Request("http://srv.test/api/v1/session", { method: "post" }));
    expect(clientIpOf(seen[0]?.init)).toEqual({
      [CLIENT_IP_HEADER]: "192.0.2.10", [CLIENT_IP_TS_HEADER]: "1700000000", [CLIENT_IP_SIG_HEADER]: VECTOR_SIG,
    });
    expect(new Headers(seen[0]?.init.headers).get("cookie")).toBe("s=abc");
    const key = new Uint8Array(32).fill(1);
    expect(clientIpOf(seen[1]?.init)[CLIENT_IP_SIG_HEADER]).toBe(await signClientIp(key, "v1|192.0.2.10|1700000000|POST|/api/v1/session"));
  });

  it("adds nothing outside a request (no next/headers scope) or without a key", async () => {
    expect(await currentRequestHeaders()).toBeNull();
    const { seen, transport } = fakeServer(() => Response.json({}));
    await serverTransport("s=abc", transport)("http://srv.test/api/v1/me", { headers: FORGED });
    await serverTransport("s=abc", transport, new Headers({ "x-vercel-forwarded-for": "192.0.2.10" }))("http://srv.test/api/v1/me");
    expect(seen).toHaveLength(2);
    for (const call of seen) {
      expect(clientIpOf(call.init)).toEqual({});
      expect(new Headers(call.init.headers).get("cookie")).toBe("s=abc");
    }
  });

  it("puts Fetch's method spelling on the wire", () => {
    expect(wireMethod(undefined)).toBe("GET");
    expect(wireMethod("post")).toBe("POST");
    expect(wireMethod("patch")).toBe("patch");
    expect(wireMethod("PATCH")).toBe("PATCH");
  });
});

// The key and the signing stay on the server: edge-ip.ts is imported by server.ts only, server.ts imports
// next/headers (Next refuses it in a client module), and no module a "use client" file reaches imports either.
describe("edge-ip stays out of the browser bundle", () => {
  const ROOT = resolve(import.meta.dirname, "../..");
  const SOURCE = /\.(?:ts|tsx|mts|js|jsx|mjs)$/;
  const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
  const SKIP = new Set(["node_modules", ".git", ".next", "dist", "e2e", "test-results", "playwright-report"]);

  function walk(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path, out);
      else if (SOURCE.test(entry.name) && !TEST.test(entry.name)) out.push(path);
    }
    return out;
  }

  const files = ["src", "packages/app"].flatMap((dir) => walk(join(ROOT, dir)));
  const known = new Set(files);
  const text = new Map(files.map((file) => [file, readFileSync(file, "utf8")]));

  function resolveImport(from: string, spec: string): string | null {
    const base = spec.startsWith("@/") ? join(ROOT, "src", spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
    if (base === null) return null;
    for (const candidate of [base, ...[".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx"].map((ext) => base + ext)]) {
      if (known.has(candidate)) return candidate;
    }
    return null;
  }

  function imports(file: string): string[] {
    const found = [...(text.get(file) ?? "").matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'`]([^"'`]+)["'`]/g)];
    return found.map((m) => resolveImport(file, m[1] ?? "")).filter((path): path is string => path !== null);
  }

  // Leading comments are skipped one by one: a single pattern over them backtracks exponentially.
  const opensWithUseClient = (source: string): boolean => {
    let rest = source.trimStart();
    while (rest.startsWith("//") || rest.startsWith("/*")) {
      const closer = rest.startsWith("//") ? "\n" : "*/";
      const end = rest.indexOf(closer, 2);
      if (end < 0) return false;
      rest = rest.slice(end + closer.length).trimStart();
    }
    return /^["']use client["']/.test(rest);
  };
  const edgeIp = join(ROOT, "src/client/edge-ip.ts");
  const server = join(ROOT, "src/client/server.ts");

  it("edge-ip.ts is imported by server.ts only, and server.ts imports next/headers", () => {
    const importers = files.filter((file) => imports(file).includes(edgeIp)).map((file) => relative(ROOT, file));
    expect(importers).toEqual(["src/client/server.ts"]);
    expect(text.get(server)).toMatch(/from "next\/headers"/);
    expect(imports(join(ROOT, "src/client/api.ts"))).not.toContain(edgeIp);
  });

  it("no module a client component reaches imports server.ts or edge-ip.ts", () => {
    const clientEntries = files.filter((file) => opensWithUseClient(text.get(file) ?? ""));
    expect(clientEntries.length).toBeGreaterThan(0);
    const reached = new Set<string>();
    const queue = [...clientEntries];
    while (queue.length > 0) {
      const file = queue.pop() as string;
      if (reached.has(file)) continue;
      reached.add(file);
      queue.push(...imports(file));
    }
    expect([...reached].filter((file) => file === server || file === edgeIp).map((file) => relative(ROOT, file))).toEqual([]);
    expect(reached.has(join(ROOT, "src/client/api.ts"))).toBe(true);
  });
});
