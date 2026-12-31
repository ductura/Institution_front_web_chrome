import path from "node:path";

import type { NextConfig } from "next";

import { BASE_PATH } from "./src/bases.ts";
import { addressRedirects } from "./src/host/addresses.ts";
import {
  institutionRedirects,
  institutionRewrites,
  institutionServerUrl,
  legacyAuthRedirects,
  securityTxtRedirect,
  standaloneDeployment,
} from "./src/rewrites.ts";

// The institution front under /aplikacija/ (D-318, DAN-1574): basePath
// "/aplikacija", the pages in the route group app/(host)/. The edge routes
// only that prefix here, so the build's own files are asked for under
// /aplikacija/_next/ and Next serves them from there.
const root = path.join(import.meta.dirname, "../..");

// Turbopack's build cache does not see a change inside a loader file, so an old answer of the loader would stay in the
// build (.next/cache, also restored in CI). The SHA-256 of the file is part of the rule, and a changed rule runs again.
// next-config.test.ts fails with the new value when a loader changed and its line here did not.
const LOADER_REVISIONS = {
  "contract-data.cjs": "d05246a5a1d9dcb02e488a208364b548b458f26488ac45c9ee9ede050a82e752",
  "contract-import.cjs": "663c31c93fcdf12e7d29351136a98160a1c7b646a775943cae1feeffdc38a9b9",
} as const;
const loader = (file: keyof typeof LOADER_REVISIONS) => ({ loader: `./loaders/${file}`, options: { revision: LOADER_REVISIONS[file] } });

// The API path belongs to the institution server. Behind the edge it never reaches
// this app; on `next dev` and `next start` it is passed on to
// INSTITUTION_SERVER_URL, read when the app is built (src/rewrites.ts). On Vercel
// vercel.json sends it to this app's own API route (API_REWRITE), which signs the client address
// (WEB-IP-LANAC) and passes it on to INSTITUTION_SERVER_URL at run time.
const institutionServer = institutionServerUrl(process.env.INSTITUTION_SERVER_URL);

// PL-CSP-OKVIR (V21-14): the sandboxed code-run frame (public/code-run/) refuses to run code unless its own
// page carries this policy (frame.js "fails closed"). No script from elsewhere, no network (no connect-src), a
// Worker only from blob:, and only this origin may embed it. Source paths are relative to basePath "/aplikacija".
export const CODE_RUN_FRAME_CSP = "default-src 'none'; script-src 'self'; worker-src blob:; frame-ancestors 'self'";

// ZAGLAVLJA-OTVRDNI: the floor of every answer under /aplikacija (pages, the build's files, 404s), values as in
// Ductus src/server/http/security-headers.ts and docs/engineering/sigurnosna-zaglavlja.md §6.2. HSTS is ignored over
// plain http (RFC 6797 §8.1), so it acts only behind TLS. The microphone stays allowed for this origin only: the
// student toolbar's dictation (SpeechControls) needs it; the clipboard write for the copy buttons.
export const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: permissionsPolicy() },
] as const;

/** Each feature with the origins it is allowed for: an empty list turns it off; "self" is this origin only. */
export function permissionsPolicy(): string {
  const own = ["self"];
  const features: [string, string[]][] = [
    ["camera", []],
    ["microphone", own],
    ["geolocation", []],
    ["payment", []],
    ["usb", []],
    ["serial", []],
    ["bluetooth", []],
    ["hid", []],
    ["display-capture", []],
    ["clipboard-write", own],
  ];
  return features.map(([feature, origins]) => `${feature}=(${origins.join(" ")})`).join(", ");
}

// The policy of what the page middleware (src/middleware.ts with its nonce policy) leaves out: the build's own files
// and favicon.ico. Their HTML errors (e.g. a 416 on a chunk) may then load and run nothing; browsers
// ignore it on a script or a stylesheet. As Ductus STATIC_CONTENT_SECURITY_POLICY.
export const FLOOR_CSP = "default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
export const FLOOR_CSP_SOURCES = ["/_next/static/:path*", "/favicon.ico"] as const;

// PERF-6: a worker runs under the CSP of its own script, not the page's. The evidence worker's loader is a build
// file, so the floor would stop the chunks it loads. Its loader may load scripts of this origin and nothing else: no
// connect, no string code, no blob:. It comes after the floor, so it wins there.
export const WORKER_LOADER_CSP = "default-src 'none'; script-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
export const WORKER_LOADER_SOURCE = "/_next/static/chunks/turbopack-worker-:file";

// NF-S-OFFLINE-WEB-1: the shell service worker (public/sw.js, registered by src/client/shell-cache.ts). Its script is
// always revalidated, so a changed worker reaches the browser; Service-Worker-Allowed lets its scope be the bare base
// "/aplikacija" (one level above the script's own "/aplikacija/"), never wider. Its policy stays the page middleware's.
export const SHELL_WORKER_SOURCE = "/sw.js";
export const SHELL_WORKER_HEADERS = [
  { key: "Cache-Control", value: "no-cache" },
  { key: "Service-Worker-Allowed", value: BASE_PATH },
] as const;

const nextConfig: NextConfig = {
  basePath: BASE_PATH,
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
  // The build checks the types of what it ships; the tests are left to `pnpm typecheck`. The reason is in that file.
  typescript: { tsconfigPath: "tsconfig.build.json" },
  agentRules: false,
  // The comparison with the prototype (scripts/css-uzora/aplikacija.mjs) builds beside the build and `next dev` in use.
  distDir: process.env.DUCTURA_NEXT_DIST_DIR || ".next",
  // No skipTrailingSlashRedirect: with it Next answers "/aplikacija/" with an empty
  // page (no route for the bare base with a slash); "/aplikacija/" now leads to "/aplikacija".
  // LOK-WEB-6: `next dev` serves its own scripts and HMR only to localhost, so a
  // page opened on 127.0.0.1 hung on "Učitavanje". Development only; a build
  // ignores it.
  allowedDevOrigins: ["127.0.0.1"],
  // Only for scripts/pocetni-js, which reads which modules a chunk is made of.
  productionBrowserSourceMaps: process.env.DUCTURA_INITIAL_JS === "1",
  // The screens, locales and the client are imported from the workspace root.
  turbopack: {
    root,
    // The contracts the API client reads, written without their repeated parts (loaders/contract-data.cjs).
    rules: {
      // An import with { type: "json" } would skip the two rules below (loaders/contract-import.cjs).
      "*.{ts,tsx}": {
        condition: { content: /(?:migration-contracts\.generated|@ductura\/contracts\/openapi\/v1)\.json["']\s+with\b/ },
        loaders: [loader("contract-import.cjs")],
      },
      "**/src/client/migration-contracts.generated.json": { loaders: [loader("contract-data.cjs")], as: "*.js" },
      "**/@ductura/contracts/openapi/v1.json": { loaders: [loader("contract-data.cjs")], as: "*.js" },
    },
  },
  transpilePackages: ["@ductura/device-platform"],
  outputFileTracingRoot: root,
  async redirects() {
    return [
      ...institutionRedirects(standaloneDeployment(process.env.VERCEL)),
      ...legacyAuthRedirects(),
      securityTxtRedirect(),
      // NAZ-ULOGE-ADRESE: every old address of one role's page, permanently (308) to its new one under the basePath.
      ...addressRedirects(),
    ];
  },
  async headers() {
    // Next lets the last matching rule win for the same key, so the code-run frame keeps exactly its own policy and
    // may still be framed by this origin (X-Frame-Options would else refuse what frame-ancestors 'self' allows).
    // basePath stays on: the server's API path and the root belong to the institution server and the preloader.
    return [
      { source: "/:path*", headers: [...SECURITY_HEADERS] },
      { source: "/studio60/fonts/:font", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
      { source: "/studio60/studio/sources.js", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
      ...FLOOR_CSP_SOURCES.map((source) => ({ source, headers: [{ key: "Content-Security-Policy", value: FLOOR_CSP }] })),
      { source: WORKER_LOADER_SOURCE, headers: [{ key: "Content-Security-Policy", value: WORKER_LOADER_CSP }] },
      { source: SHELL_WORKER_SOURCE, headers: [...SHELL_WORKER_HEADERS] },
      {
        source: "/code-run/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CODE_RUN_FRAME_CSP },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
  async rewrites() {
    return institutionRewrites(institutionServer, process.env.NODE_ENV, standaloneDeployment(process.env.VERCEL));
  },
};

export default nextConfig;
