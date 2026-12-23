import { NextResponse, type NextRequest } from "next/server";

import {
  ADDIN_PANE_FRAME_ANCESTORS,
  isAddinPanePath,
  issuerOriginOf,
  newNonce,
  pageContentSecurityPolicy,
  reportingEndpoints,
  reportOnlyEnabled,
  reportPathOf,
  trustedTypesReportOnlyPolicy,
} from "@/lib/security/content-security-policy";

import { EDITOR_LOOK_HEADER, isEditorLookPath } from "../packages/app/src/host/editor/shell/editor-look-path";

// DAN-489 (M1.6b), ported from Ductus middleware.ts at 0cdb0f1f (OSN-W4): a
// new nonce and Content-Security-Policy for every page request. Next.js reads
// the nonce from the request header and puts it on its own scripts; the
// browser enforces the response header.
//
// SIG-CSP-WEB: Trusted Types and reporting live only in a report-only policy, which never blocks
// anything, and are off by default. DUCTURA_CSP_REPORT_ONLY="1" sends that policy;
// DUCTURA_CSP_REPORT_PATH (a same-origin API path) adds its report-to and Reporting-Endpoints.
export function middleware(request: NextRequest) {
  // These static documents contain only local scripts and styles. Review runs
  // with an opaque origin, cannot persist data and accepts no network connections.
  const path = request.nextUrl.pathname.replace(/^\/aplikacija\//, "/");
  // studio.html is the teacher Studio window (STUDIO-NASTAVNIK-IZGLED-WEB): the exact same policy as review.html, listed by its exact path.
  const review = path === "/studio60/review.html" || path === "/studio60/studio.html";
  if (review || path === "/studio60/index.html" || path === "/studio60/draft.html") {
    const response = NextResponse.next();
    response.headers.set("Content-Security-Policy", [
      "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:", "font-src 'self'", "media-src data:", "base-uri 'none'",
      "form-action 'none'", "connect-src 'none'", "object-src 'none'",
      ...(review ? ["frame-ancestors 'self'", "sandbox allow-scripts allow-downloads"] : ["frame-ancestors 'none'"]),
    ].join("; "));
    if (review) response.headers.set("X-Frame-Options", "SAMEORIGIN");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  const reportPath = reportPathOf(process.env.DUCTURA_CSP_REPORT_PATH);
  const policy = pageContentSecurityPolicy({
    nonce: newNonce(),
    development: process.env.NODE_ENV === "development",
    issuerOrigin: issuerOriginOf(process.env.OIDC_ISSUER),
    // PROC-DODATAK-WORD: only the Word add-in pane may be framed, and only by Office for the web.
    ...(isAddinPanePath(request.nextUrl.pathname) ? { frameAncestors: ADDIN_PANE_FRAME_ANCESTORS } : {}),
  });
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  // ED-OGL-OSNOVA: the root layout puts data-editor-look on <html> from this header, so the editor look is in the first HTML.
  headers.delete(EDITOR_LOOK_HEADER);
  if (isEditorLookPath(request.nextUrl.pathname)) headers.set(EDITOR_LOOK_HEADER, "1");
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", policy);
  if (reportOnlyEnabled(process.env.DUCTURA_CSP_REPORT_ONLY)) {
    response.headers.set("content-security-policy-report-only", trustedTypesReportOnlyPolicy(reportPath !== null));
    if (reportPath !== null) response.headers.set("reporting-endpoints", reportingEndpoints(reportPath));
  }
  return response;
}

export const config = {
  // /api/* stays out: the middleware would buffer request bodies, and API
  // responses get their own static policy from next.config.ts. Hashed static
  // files and the icon run no markup. /_next/image stays in: its own error
  // answers keep the page policy, the optimizer puts its own sandbox policy on
  // images, and any path below it is an HTML 404 that needs the nonce.
  // /code-run/* stays out (F4-V18-22-R04-MW): the sandboxed code-run frame is
  // embedded by the app itself and carries its own policy (worker-src blob:,
  // frame-ancestors 'self') from packages/app/next.config.ts; the page policy
  // here (worker-src 'self' only, frame-ancestors 'none') would block the frame.
  // "/" is the bare base (/aplikacija under basePath). The pattern above needs a "/" after the
  // base, so the bare base has its own entry and gets the same nonce policy (SIG-CSP-WEB).
  matcher: ["/((?!api/|code-run/|_next/static/|favicon\\.ico$).*)", "/"],
};
