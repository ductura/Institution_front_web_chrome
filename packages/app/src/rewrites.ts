// What this host passes on to the institution server. Behind the edge neither path
// reaches the app; on `next dev`, `next start` and Vercel the rules below apply.

import { BASE_PATH } from "./bases.ts";

export const DEFAULT_INSTITUTION_SERVER = "http://127.0.0.1:4000";

export interface Rewrite {
  source: string;
  destination: string;
  basePath: false;
}

/** The server URL from INSTITUTION_SERVER_URL, without a trailing slash. */
export function institutionServerUrl(value: string | undefined): string {
  const trimmed = value?.trim();
  return (trimmed === undefined || trimmed === "" ? DEFAULT_INSTITUTION_SERVER : trimmed).replace(/\/+$/, "");
}

/**
 * The API goes to the server. Outside production the fake server's role
 * switch does too: its login answers with a relative /__lazni/uloga, so without
 * this rule a local sign-in through the front ends on a 404. A production build
 * has no such route.
 *
 * WEB-IP-LANAC: on a standalone Vercel deployment the API does not go to the
 * server untouched. vercel.json (API_REWRITE) sends it to this app's own route
 * app/api/v1/[...path], which adds the signed client address; a rule here would
 * bypass that route, so there is none.
 */
export function institutionRewrites(server: string, nodeEnv: string | undefined, standalone = false): Rewrite[] {
  const rules: Rewrite[] = standalone ? [] : [{ source: "/api/v1/:path*", destination: `${server}/api/v1/:path*`, basePath: false }];
  if (nodeEnv !== "production")
    rules.push({ source: "/__lazni/:path*", destination: `${server}/__lazni/:path*`, basePath: false });
  return rules;
}

export interface Redirect {
  source: string;
  destination: string;
  basePath: false;
  permanent: false;
}

/**
 * Old callers of /api/auth/* (login, callback, logout, logout-all) are sent on to the
 * server's /api/v1/auth/*. A temporary redirect (307) keeps the method, so an old logout
 * form still posts. Only these paths: "/" and the rest of the origin are never touched, the
 * front lives under its basePath only (D-318, KA-07-WEB). After sign-out the server leads
 * the person back to "/" (the preloader; on a standalone Vercel deployment, the app).
 */
export function legacyAuthRedirects(): Redirect[] {
  return [{ source: "/api/auth/:path+", destination: "/api/v1/auth/:path+", basePath: false, permanent: false }];
}

/**
 * F4-STU-R01: the server's failed or refused sign-in returns to /prijava?greska=<code> at the root
 * (login_refused, login_failed, provider_unavailable), but the app has only /aplikacija/prijava.
 * This sends the root path there, and Next carries the whole query (greska, returnTo) over. Not
 * permanent: the answer depends on the code and must not be cached by the browser.
 *
 * WEB-KORIJEN-PREUSMJERI: a standalone Vercel deployment (staging) has no edge and no preloader,
 * so "/" had no page (404), yet sign-out ends there (OIDC_POST_LOGOUT_REDIRECT_URI = APP_ORIGIN
 * + "/"). Only there, and only the exact root, goes to the public landing at
 * "/aplikacija/naslovnica". Sending it to the protected app root would start AAI
 * sign-in again immediately after sign-out. Successful sign-in still returns to "/aplikacija/",
 * where the host chooses the role's workspace. Elsewhere "/" stays the preloader's (behind the
 * edge, and in e2e). Not permanent, so a later root page is not shadowed by a cached redirect.
 */
export function institutionRedirects(standalone = false): Redirect[] {
  const rules: Redirect[] = [{ source: "/prijava", destination: "/aplikacija/prijava", basePath: false, permanent: false }];
  if (standalone) rules.push({ source: "/", destination: `${BASE_PATH}/naslovnica`, basePath: false, permanent: false });
  return rules;
}

/** Vercel sets VERCEL=1 in its builds; there the app stands alone, without the edge (WEB-KORIJEN-PREUSMJERI). */
export function standaloneDeployment(vercel: string | undefined): boolean {
  return vercel === "1";
}

/**
 * WEB-IP-LANAC: the rule of vercel.json that sends the root API path of a standalone deployment to the app's own
 * route under the basePath (app/api/v1/[...path]/route.ts). Next refuses a rewrite with basePath false to a path of
 * its own (invalid-external-rewrite) and its proxy only sees paths under the basePath, so Vercel does it.
 */
export const API_REWRITE = { source: "/api/v1/:path*", destination: `${BASE_PATH}/api/v1/:path*` } as const;

/** RFC 9116 §3: the security contact lives at this exact path of the origin, outside the app's basePath. */
export const SECURITY_TXT_PATH = "/.well-known/security.txt";

/**
 * The file itself is public/.well-known/security.txt of this app, so Next serves it under the basePath, at
 * /aplikacija/.well-known/security.txt. The root path RFC 9116 asks for is sent there. A redirect, not a rewrite:
 * Next refuses a rewrite with basePath false to a path of its own ("invalid-external-rewrite"). Same origin, not
 * permanent. Only this one path: the rest of /.well-known and the root stay untouched. Behind the edge the root
 * never reaches the app, so there the edge (or the preloader) has to route this path here.
 */
export function securityTxtRedirect(): Redirect {
  return { source: SECURITY_TXT_PATH, destination: `${BASE_PATH}${SECURITY_TXT_PATH}`, basePath: false, permanent: false };
}
