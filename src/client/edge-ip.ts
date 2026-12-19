// WEB-IP-LANAC (pair of SRV-IP-LANAC, Ductus#2063): the web's own server tells
// the institution server the address of the real client, signed, so the
// server's limits and records see the person and not the Next.js hop.
//
// Server only. Only server.ts imports this module, and server.ts imports
// next/headers, so Next refuses to build any client module that reaches it
// (server.test.ts checks the import graph). The key is read from
// process.env at call time and never leaves this module.
//
// Contract (the same in SRV-IP-LANAC):
//   x-ductura-client-ip      the client address, canonical IPv4 or IPv6
//   x-ductura-client-ip-ts   unix seconds, decimal
//   x-ductura-client-ip-sig  base64url(HMAC-SHA256(key, "v1|<ip>|<ts>|<METHOD>|<path>")), no padding
// The key is DUCTURA_EDGE_IP_KEY; with two keys separated by a comma (rotation)
// the first one signs. Without a key of at least 32 bytes nothing is sent.
//
// Where the address comes from: only from a header the platform at the edge
// writes itself and a client cannot set. On Vercel (VERCEL=1, set by the
// platform) that is x-vercel-forwarded-for: Vercel overwrites it with the
// address of the connecting client. X-Forwarded-For and X-Real-IP are not used:
// `next start` only fills X-Forwarded-For when it is absent (??=), so outside
// Vercel the client can write it.
//
// WEB-IP-CLOUDFLARE: production runs on Render behind the Cloudflare proxy
// (docs/DEPLOY.md). Cloudflare overwrites CF-Connecting-IP with the connecting
// client, but anyone who reaches the origin directly (<service>.onrender.com)
// can write it. So it is read only when the operator states that the origin
// answers Cloudflare alone: DUCTURA_ORIGIN_ONLY_CLOUDFLARE=1 (exactly "1", off
// by default). On Vercel (VERCEL=1) only Vercel's header counts, whatever this
// says: the Vercel staging is not behind Cloudflare. Anywhere else no source is
// trusted and nothing is sent, which is the behaviour before WEB-IP-LANAC.
import type { ClientIpStamp } from "./api";

export const CLIENT_IP_VERSION = "v1";
export const CLIENT_IP_HEADER = "x-ductura-client-ip";
export const CLIENT_IP_TS_HEADER = "x-ductura-client-ip-ts";
export const CLIENT_IP_SIG_HEADER = "x-ductura-client-ip-sig";
export const EDGE_IP_KEY_ENV = "DUCTURA_EDGE_IP_KEY";
/** The shortest key the server accepts (SRV-IP-LANAC). */
export const MIN_KEY_BYTES = 32;
/** The header Vercel writes with the connecting client's address. */
export const PLATFORM_CLIENT_IP_HEADER = "x-vercel-forwarded-for";
/** The header Cloudflare writes with the connecting client's address. */
export const CLOUDFLARE_CLIENT_IP_HEADER = "cf-connecting-ip";
/** "1" only when the origin is reachable through Cloudflare alone (see the top of this file). */
export const ORIGIN_ONLY_CLOUDFLARE_ENV = "DUCTURA_ORIGIN_ONLY_CLOUDFLARE";

type Env = Readonly<Record<string, string | undefined>>;

/**
 * The signing key: the first of DUCTURA_EDGE_IP_KEY's comma-separated keys, as the UTF-8 bytes of its text,
 * trimmed. Null when the variable is absent, empty or the key is shorter than MIN_KEY_BYTES.
 */
export function edgeIpKey(env: Env = process.env): Uint8Array<ArrayBuffer> | null {
  const first = env[EDGE_IP_KEY_ENV]?.split(",")[0]?.trim() ?? "";
  const key = new TextEncoder().encode(first);
  return key.byteLength >= MIN_KEY_BYTES ? key : null;
}

const IPV4 = /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6_CHARS = /^[0-9A-Fa-f:.]{2,45}$/;
const MAPPED_IPV4 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/;

/**
 * The canonical form of an IP address, or null for anything else. IPv4: dotted decimal without leading
 * zeros. IPv6: RFC 5952 (lower case, the longest run of zero groups compressed), as the URL parser writes it;
 * an IPv4-mapped address (::ffff:a.b.c.d) is its IPv4 address. Zones, ports, brackets and lists are refused.
 */
export function canonicalIp(value: string): string | null {
  if (IPV4.test(value)) return value;
  if (!IPV6_CHARS.test(value) || !value.includes(":")) return null;
  let host: string;
  try {
    host = new URL(`http://[${value}]/`).hostname;
  } catch {
    return null;
  }
  const ip = host.slice(1, -1);
  const mapped = MAPPED_IPV4.exec(ip);
  if (mapped === null) return ip;
  const high = Number.parseInt(mapped[1] ?? "", 16);
  const low = Number.parseInt(mapped[2] ?? "", 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

/** The client's address from the platform's own header (see the top of this file), or null. */
export function platformClientIp(incoming: Headers, env: Env = process.env): string | null {
  const header = env.VERCEL === "1" ? PLATFORM_CLIENT_IP_HEADER
    : env[ORIGIN_ONLY_CLOUDFLARE_ENV] === "1" ? CLOUDFLARE_CLIENT_IP_HEADER : null;
  if (header === null) return null;
  const value = incoming.get(header)?.trim();
  return value === undefined || value === "" ? null : canonicalIp(value);
}

/** The signed text: version, address, unix seconds, method and path, joined by "|". */
export function clientIpMessage(ip: string, ts: string, method: string, path: string): string {
  return [CLIENT_IP_VERSION, ip, ts, method, path].join("|");
}

function base64url(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** base64url (no padding) of HMAC-SHA256(key, message as UTF-8). */
export async function signClientIp(key: Uint8Array<ArrayBuffer>, message: string): Promise<string> {
  const hmac = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", hmac, new TextEncoder().encode(message))));
}

/** Where the incoming request's headers come from: the request itself, or a reader for the current one. */
export type IncomingHeaders = Headers | null | (() => Promise<Headers | null>);

/**
 * The stamp for one incoming request: with a key and a platform address, it sets the three headers for the
 * method and path of the outgoing call; otherwise it adds nothing. The key and the clock are read per call.
 */
export function clientIpStamp(incoming: IncomingHeaders, env: Env = process.env, now: () => number = Date.now): ClientIpStamp {
  return async (headers, method, path) => {
    const key = edgeIpKey(env);
    if (key === null) return;
    const source = typeof incoming === "function" ? await incoming() : incoming;
    const ip = source === null ? null : platformClientIp(source, env);
    if (ip === null) return;
    const ts = String(Math.floor(now() / 1000));
    const sig = await signClientIp(key, clientIpMessage(ip, ts, method, path));
    headers.set(CLIENT_IP_HEADER, ip);
    headers.set(CLIENT_IP_TS_HEADER, ts);
    headers.set(CLIENT_IP_SIG_HEADER, sig);
  };
}
