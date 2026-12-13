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
