/**
 * The Content-Security-Policy of every page (DAN-489, M1.6b), ported from
 * Ductus src/server/http/content-security-policy.ts at 0cdb0f1f (OSN-W4). The
 * target and the inventory it rests on are in Ductus
 * docs/engineering/sigurnosna-zaglavlja.md.
 *
 * src/middleware.ts builds a new policy for each page request: Next.js reads the
 * nonce from the request header and puts it on its own scripts. Our only
 * inline script is THEME_SCRIPT, allowed by its hash, so the policy needs no
 * 'unsafe-inline' and no 'unsafe-eval' on the build. Only `next dev` adds
 * them, for fast refresh and the error overlay.
 *
 * The module runs in the middleware (edge) runtime: Web Crypto only.
 */

/**
 * sha256 of THEME_SCRIPT (src/components/shell/theme.ts), base64. A constant,
 * because the middleware must not hash on every request; the unit test
 * recomputes it from the script, so a change to the script fails the test.
 */
export const THEME_SCRIPT_HASH = "sha256-w5EUkO0mfeWuprqAVvvDQYH6baexqP0/rQ+LVq3kZ6I=";

/** API responses carry no markup to run; nothing may load from them. */
export const API_CONTENT_SECURITY_POLICY = "default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/**
 * Static files skip the middleware (src/middleware.ts), so their responses get no
 * page policy. Next.js still answers some GETs there with a rendered HTML
 * error, e.g. 416 for a Range past the end of a chunk; this policy lets such
 * a page load and run nothing. Browsers ignore it on a script or a stylesheet.
 */
export const STATIC_CONTENT_SECURITY_POLICY = API_CONTENT_SECURITY_POLICY;

const NONCE_BYTES = 16; // 128 bits
const NONCE = /^[A-Za-z0-9+/]{22}==$/;
const HASH = /^sha256-[A-Za-z0-9+/]{43}=$/;

export type PolicyOptions = {
  nonce: string;
  /** `next dev`: adds 'unsafe-eval' to scripts and 'unsafe-inline' to styles. */
  development: boolean;
  /** Origin of the identity provider; null keeps form-action at 'self'. */
  issuerOrigin: string | null;
  /** Who may frame the page; 'none' unless given (only the Word add-in pane, ADDIN_PANE_FRAME_ANCESTORS). */
  frameAncestors?: readonly string[];
};

/**
 * PROC-DODATAK-WORD: the task pane of the Word add-in (packages/dodatak-word) is a page of this app,
 * /aplikacija/dodatak-word. Word for the web shows it in a frame of Microsoft's Office pages, so that page,
 * and no other, may be framed by them. Word for Windows and Mac show it in their own web view, unframed.
 * Its scripts stay under the same nonce policy; Office.js is the page's one script from elsewhere, allowed
 * by the nonce like Next's own.
 */
export const ADDIN_PANE_FRAME_ANCESTORS: readonly string[] = Object.freeze([
  "'self'",
  "https://*.officeapps.live.com",
  "https://*.office.com",
  "https://*.office365.com",
  "https://*.microsoft365.com",
  "https://*.cloud.microsoft",
  "https://*.sharepoint.com",
  "https://*.live.com",
]);

/** Whether a request path is the add-in pane page, with or without the base and a trailing slash. */
export function isAddinPanePath(pathname: string): boolean {
  return /^(?:\/aplikacija)?\/dodatak-word\/?$/.test(pathname);
}

/** The Reporting-Endpoints group the report-only policy reports to (SIG-CSP-WEB). */
export const REPORT_GROUP = "csp";

/** A same-origin API path: the only kind of report target accepted. */
const REPORT_PATH = /^\/api\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;

/**
 * The path reports are sent to, from DUCTURA_CSP_REPORT_PATH, or null when it is missing or not a
 * same-origin API path. Until the institution server has its report route it stays unset and
 * nothing reports; a bad value turns reporting off, it never points it elsewhere.
 */
export function reportPathOf(value: string | undefined): string | null {
  if (!value || !REPORT_PATH.test(value)) return null;
  return value;
}

/** The Reporting-Endpoints header value for a path accepted by reportPathOf. */
export function reportingEndpoints(path: string): string {
  if (reportPathOf(path) === null) throw new Error("CSP report path must be a same-origin API path");
  return `${REPORT_GROUP}="${path}"`;
}

/**
 * Trusted Types and reporting, observed first (SIG-CSP-WEB): sent only as
 * Content-Security-Policy-Report-Only, so a page that would break under it keeps working and only
 * reports. The enforced page policy never reports. Off unless DUCTURA_CSP_REPORT_ONLY is "1"
 * (reportOnlyEnabled); report-to only with a report path (reportPathOf).
 */
export function trustedTypesReportOnlyPolicy(report: boolean): string {
  const parts = ["require-trusted-types-for 'script'"];
  if (report) parts.push(`report-to ${REPORT_GROUP}`);
  return parts.join("; ");
}

/** The report-only policy is on only for the exact value "1"; anything else leaves it off. */
export function reportOnlyEnabled(value: string | undefined): boolean {
  return value === "1";
}

/** A fresh nonce: 128 random bits, base64. */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  return btoa(String.fromCharCode(...bytes));
}

/** The CSP source of a script's text, `sha256-<base64>`. */
export async function scriptHash(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return `sha256-${btoa(String.fromCharCode(...digest))}`;
}

/**
 * The origin of OIDC_ISSUER, or null when it is missing or not an http(s)
 * URL. Sign-out is a form POST whose 303 leads to the provider's
 * end_session, and form-action applies to that redirect. A bad value narrows
 * the policy to 'self'; it never widens it.
 */
export function issuerOriginOf(issuer: string | undefined): string | null {
  if (!issuer) return null;
  let url: URL;
  try {
    url = new URL(issuer);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return url.origin;
}

/** The page policy for one request. Throws on a malformed nonce or hash. */
export function pageContentSecurityPolicy({ nonce, development, issuerOrigin, frameAncestors }: PolicyOptions, hash: string = THEME_SCRIPT_HASH): string {
  if (!NONCE.test(nonce)) throw new Error("CSP nonce must be 128 bits in base64");
  if (!HASH.test(hash)) throw new Error("CSP script hash must be a sha256 source");
  const script = ["'self'", `'nonce-${nonce}'`, `'${hash}'`, "'strict-dynamic'"];
  const style = ["'self'"];
  if (development) {
    script.push("'unsafe-eval'");
    style.push("'unsafe-inline'");
  }
  const formSources = issuerOrigin === null ? "'self'" : `'self' ${issuerOrigin}`;
  return [
    "default-src 'self'",
    `script-src ${script.join(" ")}`,
    `style-src ${style.join(" ")}`,
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    `form-action ${formSources}`,
    `frame-ancestors ${frameAncestors === undefined || frameAncestors.length === 0 ? "'none'" : frameAncestors.join(" ")}`,
  ].join("; ");
}
