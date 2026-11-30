// WEB-02 (Ductus#2028 c.7008147932): reads on the server side of the Next.js
// app. A page passes its request's Cookie header (from next/headers) and calls
// the same createApi as the browser, against INSTITUTION_SERVER_URL.
//
// WEB-IP-LANAC: every call to the institution server from here also carries the
// signed client address of edge-ip.ts, when DUCTURA_EDGE_IP_KEY is set. This
// module imports next/headers, so it (and edge-ip.ts behind it) stays on the
// server: Next refuses to build a client module that imports it.
import { headers as requestHeaders } from "next/headers";

import { cookieTransport, createApi, forwardToServer, SERVER_PREFIX, type ApiOptions } from "./api";
import { clientIpStamp, type IncomingHeaders } from "./edge-ip";

/** The institution server of the local stack (Institution_server `pnpm lokalno`), as dev-server.mjs has it. */
export const DEFAULT_SERVER_URL = "http://127.0.0.1:4000";

/** The institution server's origin: INSTITUTION_SERVER_URL, or the local one; no trailing slash. */
type Env = Readonly<Record<string, string | undefined>>;

export function institutionServerUrl(env: Env = process.env): string {
  const value = env.INSTITUTION_SERVER_URL?.trim();
  return (value === undefined || value === "" ? DEFAULT_SERVER_URL : value).replace(/\/+$/, "");
}

/** The headers of the request being rendered, or null outside one (next/headers throws there). */
export async function currentRequestHeaders(): Promise<Headers | null> {
  try {
    return new Headers(await requestHeaders());
  } catch {
    return null;
  }
}

type Transport = Parameters<typeof cookieTransport>[1];

/** The transport of a server-side read: the request's cookie and the signed client address of the request. */
export function serverTransport(cookie: string, transport?: Transport, incoming: IncomingHeaders = currentRequestHeaders) {
  return cookieTransport(cookie, transport, clientIpStamp(incoming));
}

/** createApi for a server-side page: the institution server, with the request's cookie. */
export function serverApi(cookie: string, options: Omit<ApiOptions, "baseUrl" | "fetchImpl"> = {}) {
  return createApi({ ...options, baseUrl: institutionServerUrl(), fetchImpl: serverTransport(cookie) });
}

/**
 * The route handler under SERVER_PREFIX (src/client/api.ts): the request, passed on to the institution server.
 * One parameter only: Next passes the route context second.
 */
export function forwardRequest(request: Request): Promise<Response> {
  return forwardToServer(request, institutionServerUrl(), undefined, clientIpStamp(request.headers));
}

/**
 * The API route of the deployed host (packages/app, basePath "/aplikacija"). Next serves nothing outside its
 * basePath, so on a standalone Vercel deployment the root SERVER_PREFIX comes here through the rewrite of
 * packages/app/vercel.json (API_REWRITE of packages/app/src/rewrites.ts) to the same path under the basePath,
 * instead of going to the server untouched (Codex on WEB#1334).
 * The path the server sees is the one without the basePath; the client's own x-ductura-client-ip* headers are
 * dropped and, with DUCTURA_EDGE_IP_KEY, the signed address is added, as in forwardRequest. Whichever path Vercel
 * hands over (the root one or the rewritten one) leads to the same server path.
 *
 * Only on a standalone Vercel deployment (VERCEL=1). Anywhere else (behind the edge, `next dev`, `next start`)
 * the API has its own way to the server, so this route answers 404 and never calls the server (review on #1331).
 */
export function hostForwarder(
  basePath: string, transport?: Transport, env: Env = process.env, now: () => number = Date.now,
): (request: Request) => Promise<Response> {
  return async (request) => {
    if (env.VERCEL !== "1") return Response.json({ error: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
    const url = new URL(request.url);
    const underBase = basePath !== "" && url.pathname.startsWith(basePath + SERVER_PREFIX);
    if (underBase) url.pathname = url.pathname.slice(basePath.length);
    const withBody = request.method !== "GET" && request.method !== "HEAD";
    const own = !underBase ? request : new Request(url, {
      method: request.method,
      headers: request.headers,
      body: withBody ? await request.arrayBuffer() : undefined,
    });
    return forwardToServer(own, institutionServerUrl(env), transport, clientIpStamp(request.headers, env, now));
  };
}
