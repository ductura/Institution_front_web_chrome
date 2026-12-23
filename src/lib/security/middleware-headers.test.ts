import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { middleware } from "../../middleware";

function run(path = "/aplikacija") {
  return middleware(new NextRequest(new URL(path, "http://localhost:3000")));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("middleware headers (SIG-CSP-WEB)", () => {
  it("sends one enforced nonce policy and nothing report-only or reporting by default", () => {
    vi.stubEnv("DUCTURA_CSP_REPORT_PATH", "");
    vi.stubEnv("DUCTURA_CSP_REPORT_ONLY", "");
    const headers = run().headers;
    expect(headers.get("content-security-policy")).toMatch(/script-src [^;]*'nonce-[^']+'/);
    expect(headers.get("content-security-policy")).not.toMatch(/report-to|trusted-types/);
    expect(headers.get("content-security-policy-report-only")).toBeNull();
    expect(headers.get("reporting-endpoints")).toBeNull();
  });

  it("adds Trusted Types only as report-only, never to the enforced policy", () => {
    vi.stubEnv("DUCTURA_CSP_REPORT_PATH", "");
    vi.stubEnv("DUCTURA_CSP_REPORT_ONLY", "1");
    const headers = run().headers;
    expect(headers.get("content-security-policy-report-only")).toBe("require-trusted-types-for 'script'");
    expect(headers.get("content-security-policy")).not.toContain("trusted-types");
    expect(headers.get("reporting-endpoints")).toBeNull();
  });

  it("reports to a configured same-origin API path from the report-only policy only", () => {
    vi.stubEnv("DUCTURA_CSP_REPORT_PATH", "/api/v1/csp-report");
    vi.stubEnv("DUCTURA_CSP_REPORT_ONLY", "1");
    const headers = run().headers;
    expect(headers.get("reporting-endpoints")).toBe('csp="/api/v1/csp-report"');
    expect(headers.get("content-security-policy-report-only")).toBe("require-trusted-types-for 'script'; report-to csp");
    expect(headers.get("content-security-policy")).not.toContain("report-to");
  });

  it("sends no reporting at all while the report-only policy is off, even with a report path", () => {
    vi.stubEnv("DUCTURA_CSP_REPORT_PATH", "/api/v1/csp-report");
    vi.stubEnv("DUCTURA_CSP_REPORT_ONLY", "");
    const headers = run().headers;
    expect(headers.get("reporting-endpoints")).toBeNull();
    expect(headers.get("content-security-policy-report-only")).toBeNull();
    expect(headers.get("content-security-policy")).not.toContain("report-to");
  });

  it("ignores a report target that is not a same-origin API path", () => {
    vi.stubEnv("DUCTURA_CSP_REPORT_PATH", "https://elsewhere.example/r");
    vi.stubEnv("DUCTURA_CSP_REPORT_ONLY", "1");
    const headers = run().headers;
    expect(headers.get("reporting-endpoints")).toBeNull();
    expect(headers.get("content-security-policy-report-only")).toBe("require-trusted-types-for 'script'");
  });

  it("lets Office for the web frame the Word add-in pane and no other page (PROC-DODATAK-WORD)", () => {
    const pane = run("/aplikacija/dodatak-word").headers.get("content-security-policy") ?? "";
    expect(pane).toMatch(/frame-ancestors 'self' https:\/\/\*\.officeapps\.live\.com/);
    expect(pane).toMatch(/script-src [^;]*'nonce-[^']+'/);
    for (const path of ["/aplikacija", "/aplikacija/student/moji-zadaci", "/aplikacija/dodatak-word/drugo"]) {
      expect(run(path).headers.get("content-security-policy")).toMatch(/frame-ancestors 'none'$/);
    }
  });
});

describe("Studio 60 document boundaries", () => {
  it("only permits the opaque review document to be framed, without access to the API", () => {
    const headers = run("/aplikacija/studio60/review.html").headers;
    const csp = headers.get("content-security-policy") ?? "";
    expect(headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("connect-src 'none'");
    expect(csp).toContain("sandbox allow-scripts allow-downloads");
    expect(csp).not.toContain("allow-same-origin");
    for (const name of ["index", "draft"]) {
      const sample = run("/studio60/" + name + ".html").headers.get("content-security-policy");
      expect(sample).toContain("frame-ancestors 'none'");
      expect(sample).toContain("connect-src 'none'");
    }
    // The teacher Studio window is framed and sandboxed exactly like the review document: same header set, nothing relaxed.
    const policy = (path: string) => run(path).headers;
    for (const header of ["content-security-policy", "x-frame-options", "referrer-policy"]) {
      expect(policy("/aplikacija/studio60/studio.html").get(header)).toBe(policy("/aplikacija/studio60/review.html").get(header));
      expect(policy("/studio60/studio.html").get(header)).toBe(policy("/studio60/review.html").get(header));
    }
    expect(policy("/studio60/studio.html").get("content-security-policy")).not.toContain("allow-same-origin");
    // Only the exact path: neighbours and look-alikes keep the page policy (nonce, no sandbox).
    for (const name of ["/studio60/studio.html/more", "/studio60/studio.htm", "/studio60/studio60.html", "/teacher/studio60/studio.html", "/studio60/studio/studio.html"]) {
      const csp = run(name).headers.get("content-security-policy") ?? "";
      expect(csp).toContain("'strict-dynamic'");
      expect(csp).not.toContain("sandbox");
    }
    for (const name of ["/studio60/review.html/more", "/teacher/studio60/index.html", "/studio60/another.html"]) {
      expect(run(name).headers.get("content-security-policy")).toContain("'strict-dynamic'");
    }
  });
});
