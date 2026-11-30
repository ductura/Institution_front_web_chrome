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
  return (
    trimmed === undefined || trimmed === ""
      ? DEFAULT_INSTITUTION_SERVER
      : trimmed
  ).replace(/\/+$/, "");
}

/**
 * The API always goes to the server. Outside production the fake server's role
 * switch does too: its login answers with a relative /__lazni/uloga, so without
 * this rule a local sign-in through the front ends on a 404. A production build
 * has no such route.
 */
export function institutionRewrites(
  server: string,
  nodeEnv: string | undefined,
): Rewrite[] {
  const rules: Rewrite[] = [
    {
      source: "/api/v1/:path*",
      destination: `${server}/api/v1/:path*`,
      basePath: false,
    },
  ];
  if (nodeEnv !== "production")
    rules.push({
      source: "/__lazni/:path*",
      destination: `${server}/__lazni/:path*`,
      basePath: false,
    });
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
  return [
    {
      source: "/api/auth/:path+",
      destination: "/api/v1/auth/:path+",
      basePath: false,
      permanent: false,
    },
  ];
}

/**
 * F4-STU-R01: the server's failed or refused sign-in returns to /prijava?greska=<code> at the root
 * (login_refused, login_failed, provider_unavailable), but the app has only /aplikacija/prijava.
 * This sends the root path there, and Next carries the whole query (greska, returnTo) over. Not
 * permanent: the answer depends on the code and must not be cached by the browser.
 *
 * WEB-KORIJEN-PREUSMJERI: a standalone Vercel deployment (staging) has no edge and no preloader,
 * so "/" had no page (404), yet sign-out ends there (OIDC_POST_LOGOUT_REDIRECT_URI = APP_ORIGIN
 * + "/"). Only there, and only the exact root, goes to "/aplikacija". Elsewhere "/" stays the
 * preloader's (behind the edge, and in e2e, where sign-out must leave for it). Not permanent, so
 * a later root page is not shadowed by a cached redirect.
 */
export function institutionRedirects(standalone = false): Redirect[] {
  const rules: Redirect[] = [
    {
      source: "/prijava",
      destination: "/aplikacija/prijava",
      basePath: false,
      permanent: false,
    },
  ];
  if (standalone)
    rules.push({
      source: "/",
      destination: "/aplikacija",
      basePath: false,
      permanent: false,
    });
  return rules;
}

/** Vercel sets VERCEL=1 in its builds; there the app stands alone, without the edge (WEB-KORIJEN-PREUSMJERI). */
export function standaloneDeployment(vercel: string | undefined): boolean {
  return vercel === "1";
}

/** RFC 9116 §3: the security contact lives at this exact path of the origin, outside the app's basePath. */
export const SECURITY_TXT_PATH = "/.well-known/security.txt";

/**
 * The file itself is public/.well-known/security.txt of this app, so Next serves it under the basePath.
 * This rule answers the root path RFC 9116 asks for with that file. Only this one path: the rest of
 * /.well-known and the root stay untouched. Behind the edge the root never reaches the app, so there the
 * edge (or the preloader) has to route this path here.
 */
export function securityTxtRewrite(): Rewrite {
  return {
    source: SECURITY_TXT_PATH,
    destination: `${BASE_PATH}${SECURITY_TXT_PATH}`,
    basePath: false,
  };
}
