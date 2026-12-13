import { describe, expect, it } from "vitest";

import { THEME_SCRIPT } from "@/components/shell/theme";

import {
  ADDIN_PANE_FRAME_ANCESTORS,
  API_CONTENT_SECURITY_POLICY,
  isAddinPanePath,
  issuerOriginOf,
  newNonce,
  REPORT_GROUP,
  reportingEndpoints,
  reportOnlyEnabled,
  reportPathOf,
  trustedTypesReportOnlyPolicy,
  pageContentSecurityPolicy,
  scriptHash,
  THEME_SCRIPT_HASH,
} from "./content-security-policy";

const NONCE = "AAAAAAAAAAAAAAAAAAAAAA==";
const HASH = "sha256-w5EUkO0mfeWuprqAVvvDQYH6baexqP0/rQ+LVq3kZ6I=";

// Ported unchanged from Ductus src/server/http/content-security-policy.test.ts
// at 0cdb0f1f (OSN-W4). THEME_SCRIPT is the copy in src/components/shell.
describe("page Content-Security-Policy (DAN-489)", () => {
  it("is exact on the build: no unsafe-inline, no unsafe-eval", () => {
    const policy = pageContentSecurityPolicy({ nonce: NONCE, development: false, issuerOrigin: "http://localhost:8090" });
    expect(policy).toBe(
      "default-src 'self'; " +
        `script-src 'self' 'nonce-${NONCE}' '${HASH}' 'strict-dynamic'; ` +
        "style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'; " +
        "object-src 'none'; base-uri 'none'; form-action 'self' http://localhost:8090; frame-ancestors 'none'",
    );
    expect(policy).not.toContain("unsafe");
  });

  it("lets a page start workers only from its own origin, never blob:, data: or any host (PERF-6)", () => {
    for (const development of [false, true]) {
      const policy = pageContentSecurityPolicy({ nonce: NONCE, development, issuerOrigin: "http://localhost:8090" });
      const worker = policy.split("; ").filter((part) => part.startsWith("worker-src"));
      expect(worker).toEqual(["worker-src 'self'"]);
    }
  });

  it("adds unsafe-eval for scripts and unsafe-inline for styles only under next dev", () => {
    const policy = pageContentSecurityPolicy({ nonce: NONCE, development: true, issuerOrigin: null });
    expect(policy).toContain(`script-src 'self' 'nonce-${NONCE}' '${HASH}' 'strict-dynamic' 'unsafe-eval';`);
    expect(policy).toContain("style-src 'self' 'unsafe-inline';");
    expect(policy).toContain("form-action 'self';");
  });

  it("keeps form-action at 'self' without an issuer origin (A6)", () => {
    const policy = pageContentSecurityPolicy({ nonce: NONCE, development: false, issuerOrigin: null });
    expect(policy).toContain("; form-action 'self'; ");
  });

  it.each([
    ["empty", ""],
    ["short", "AAAA"],
    ["129 bits", "AAAAAAAAAAAAAAAAAAAAAAA="],
    ["a source list break", `${NONCE.slice(0, 20)}'; script-src *`],
    ["a space", "AAAAAAAAAA AAAAAAAAAAA=="],
  ])("refuses a nonce that is %s", (_, nonce) => {
    expect(() => pageContentSecurityPolicy({ nonce, development: false, issuerOrigin: null })).toThrow(/nonce/);
  });

  it.each([
    ["without the sha256 prefix", HASH.slice("sha256-".length)],
    ["a sha384 source", `sha384-${"A".repeat(64)}`],
    ["one that breaks the list", `${HASH}' 'unsafe-inline`],
  ])("refuses a hash %s", (_, hash) => {
    expect(() => pageContentSecurityPolicy({ nonce: NONCE, development: false, issuerOrigin: null }, hash)).toThrow(/hash/);
  });

  it("allows THEME_SCRIPT by the hash of its actual text", async () => {
    expect(await scriptHash(THEME_SCRIPT)).toBe(THEME_SCRIPT_HASH);
    expect(THEME_SCRIPT_HASH).toBe(HASH);
  });
});

describe("issuer origin for form-action (A6)", () => {
  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["not a URL", "localhost:8090"],
    ["a javascript: URL", "javascript:alert(1)"],
    ["a data: URL", "data:text/html,x"],
    ["an ftp URL", "ftp://idp.example.test"],
  ])("is null when OIDC_ISSUER is %s", (_, issuer) => {
    expect(issuerOriginOf(issuer)).toBeNull();
  });

  it("is the origin only, without path, query or credentials", () => {
    expect(issuerOriginOf("https://user:secret@idp.example.test:8443/realms/x?y=1#z")).toBe("https://idp.example.test:8443");
    expect(issuerOriginOf("http://localhost:8090")).toBe("http://localhost:8090");
  });
});

describe("nonce (A7)", () => {
  it("has 128 bits and is new on every call", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i += 1) {
      const nonce = newNonce();
      expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
      expect(atob(nonce)).toHaveLength(16);
      seen.add(nonce);
    }
    expect(seen.size).toBe(1000);
  });
});

describe("API Content-Security-Policy", () => {
  it("lets nothing load and nothing frame an API response", () => {
    expect(API_CONTENT_SECURITY_POLICY).toBe("default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  });
});

describe("reporting and Trusted Types (SIG-CSP-WEB)", () => {
  const options = { nonce: NONCE, development: false, issuerOrigin: null };

  it("never reports from the enforced page policy", () => {
    for (const development of [false, true]) expect(pageContentSecurityPolicy({ ...options, development })).not.toMatch(/report-(to|uri)/);
  });

  it("accepts only a same-origin API path as the report target", () => {
    expect(reportPathOf(undefined)).toBeNull();
    expect(reportPathOf("")).toBeNull();
    for (const bad of ["https://evil.example/r", "//evil.example/api/r", "/api//r", "/api/r?x=1", "/api/r\"; x", "/prijava", "api/r", "/api/"])
      expect(reportPathOf(bad), bad).toBeNull();
    expect(reportPathOf("/api/v1/csp-report")).toBe("/api/v1/csp-report");
    expect(reportingEndpoints("/api/v1/csp-report")).toBe(`${REPORT_GROUP}="/api/v1/csp-report"`);
    expect(() => reportingEndpoints("https://evil.example/r")).toThrow();
  });

  it("keeps Trusted Types out of the enforced policy: it exists only as a report-only policy", () => {
    for (const development of [false, true]) expect(pageContentSecurityPolicy({ ...options, development })).not.toContain("trusted-types");
    expect(trustedTypesReportOnlyPolicy(false)).toBe("require-trusted-types-for 'script'");
    expect(trustedTypesReportOnlyPolicy(true)).toBe(`require-trusted-types-for 'script'; report-to ${REPORT_GROUP}`);
  });

  it("turns the report-only policy on only for the exact value 1", () => {
    expect(reportOnlyEnabled("1")).toBe(true);
    for (const value of [undefined, "", "0", "true", "yes", " 1"]) expect(reportOnlyEnabled(value), String(value)).toBe(false);
  });
});

describe("the Word add-in pane (PROC-DODATAK-WORD)", () => {
  it("lets only Office for the web and this origin frame the pane, everything else unchanged", () => {
    const plain = pageContentSecurityPolicy({ nonce: NONCE, development: false, issuerOrigin: null });
    const pane = pageContentSecurityPolicy({ nonce: NONCE, development: false, issuerOrigin: null, frameAncestors: ADDIN_PANE_FRAME_ANCESTORS });
    expect(pane.replace(/frame-ancestors [^;]*$/, "")).toBe(plain.replace(/frame-ancestors [^;]*$/, ""));
    expect(pane).toMatch(/frame-ancestors 'self' https:\/\/\*\.officeapps\.live\.com /);
    for (const source of ADDIN_PANE_FRAME_ANCESTORS) expect(source).toMatch(/^(?:'self'|https:\/\/\*\.[a-z0-9.-]+)$/);
    expect(ADDIN_PANE_FRAME_ANCESTORS).not.toContain("*");
    expect(pageContentSecurityPolicy({ nonce: NONCE, development: false, issuerOrigin: null, frameAncestors: [] })).toMatch(/frame-ancestors 'none'$/);
  });

  it("knows the pane's path only, with or without the base", () => {
    for (const path of ["/dodatak-word", "/dodatak-word/", "/aplikacija/dodatak-word", "/aplikacija/dodatak-word/"]) expect(isAddinPanePath(path), path).toBe(true);
    for (const path of ["/", "/aplikacija", "/dodatak-word/x", "/dodatak-wordx", "/student/dodatak-word", "/aplikacija/student/zadatak/a/dokument-iz-worda"]) {
      expect(isAddinPanePath(path), path).toBe(false);
    }
  });
});
