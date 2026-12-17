import { describe, expect, it } from "vitest";

import {
  API_REWRITE,
  DEFAULT_INSTITUTION_SERVER,
  institutionRedirects,
  institutionRewrites,
  institutionServerUrl,
  legacyAuthRedirects,
  SECURITY_TXT_PATH,
  securityTxtRedirect,
  standaloneDeployment,
} from "./rewrites";

const SERVER = "http://127.0.0.1:4010";

describe("institutionServerUrl", () => {
  it("falls back to the default server and drops trailing slashes", () => {
    expect(institutionServerUrl(undefined)).toBe(DEFAULT_INSTITUTION_SERVER);
    expect(institutionServerUrl("  ")).toBe(DEFAULT_INSTITUTION_SERVER);
    expect(institutionServerUrl("http://127.0.0.1:4010//")).toBe(SERVER);
  });
});

describe("institutionRewrites", () => {
  it("passes the API on to the server in every mode", () => {
    for (const env of ["development", "production", undefined]) {
      expect(institutionRewrites(SERVER, env)).toContainEqual({
        source: "/api/v1/:path*",
        destination: `${SERVER}/api/v1/:path*`,
        basePath: false,
      });
    }
  });

  it("passes the fake server's role switch on outside production, so a local sign-in completes", () => {
    for (const env of ["development", "test", undefined]) {
      expect(institutionRewrites(SERVER, env)).toContainEqual({
        source: "/__lazni/:path*",
        destination: `${SERVER}/__lazni/:path*`,
        basePath: false,
      });
    }
  });

  it("on a standalone Vercel deployment leaves the API to vercel.json and the app's signing route (WEB-IP-LANAC)", () => {
    for (const env of ["production", "development", undefined]) {
      expect(institutionRewrites(SERVER, env, true).map((rule) => rule.source)).not.toContain("/api/v1/:path*");
      expect(institutionRewrites(SERVER, env, true).some((rule) => rule.destination.includes("/api/v1/"))).toBe(false);
    }
    expect(API_REWRITE).toEqual({ source: "/api/v1/:path*", destination: "/aplikacija/api/v1/:path*" });
  });

  it("has no role switch route in a production build", () => {
    const sources = institutionRewrites(SERVER, "production").map((rule) => rule.source);
    expect(sources).toEqual(["/api/v1/:path*"]);
  });
});

describe("legacyAuthRedirects", () => {
  const [rule] = legacyAuthRedirects();
  const match = (path: string): string | null => {
    const m = new RegExp(`^${rule!.source.replace(":path+", "(.+)")}$`).exec(path);
    return m === null ? null : rule!.destination.replace(":path+", m[1]!);
  };

  it("sends old /api/auth/* calls on to /api/v1/auth/*, keeping the method (307)", () => {
    expect(rule).toMatchObject({ basePath: false, permanent: false });
    for (const name of ["login", "callback", "logout", "logout-all"])
      expect(match(`/api/auth/${name}`)).toBe(`/api/v1/auth/${name}`);
  });

  it("leaves / and the rest of the origin alone", () => {
    for (const path of ["/", "/aplikacija", "/api/auth", "/api/v1/auth/logout", "/api/authx/login", "/prijava"])
      expect(match(path)).toBeNull();
    expect(institutionRewrites(SERVER, "development").some((r) => r.source === "/" || r.source === "/:path*")).toBe(false);
  });
});

describe("institutionRedirects (F4-STU-R01)", () => {
  it("sends the root /prijava of the server's failed sign-in to the app's own /prijava, not permanently", () => {
    expect(institutionRedirects()).toEqual([
      { source: "/prijava", destination: "/aplikacija/prijava", basePath: false, permanent: false },
    ]);
  });

  it("leaves the root to the preloader unless the app stands alone (WEB-KORIJEN-PREUSMJERI)", () => {
    expect(institutionRedirects().some((r) => r.source === "/")).toBe(false);
    expect(institutionRedirects(false).some((r) => r.source === "/")).toBe(false);
  });

  it("on a standalone deployment sends the logout return at the root to the public landing, not back into sign-in", () => {
    const rules = institutionRedirects(true);
    expect(rules).toContainEqual({ source: "/", destination: "/aplikacija/naslovnica", basePath: false, permanent: false });
    expect(rules.some((r) => /[:*(]/.test(r.source))).toBe(false);
    expect(rules.every((r) => r.permanent === false && r.basePath === false)).toBe(true);
    // Successful AAI sign-in returns under /aplikacija/, whose host still chooses the role's own workspace.
    expect(rules.some((r) => r.source === "/aplikacija" || r.source === "/aplikacija/")).toBe(false);
  });
});

describe("standaloneDeployment (WEB-KORIJEN-PREUSMJERI)", () => {
  it("is true only for Vercel's VERCEL=1", () => {
    expect(standaloneDeployment("1")).toBe(true);
    for (const v of [undefined, "", "0", "true"]) expect(standaloneDeployment(v)).toBe(false);
  });
});

describe("securityTxtRedirect (RFC 9116)", () => {
  it("sends exactly /.well-known/security.txt at the root to the app's own public file, not permanently", () => {
    expect(SECURITY_TXT_PATH).toBe("/.well-known/security.txt");
    expect(securityTxtRedirect()).toEqual({
      source: "/.well-known/security.txt",
      destination: "/aplikacija/.well-known/security.txt",
      basePath: false,
      permanent: false,
    });
  });

  it("takes no other path of /.well-known or the root", () => {
    expect(securityTxtRedirect().source).not.toMatch(/[:*(]/);
  });
});
