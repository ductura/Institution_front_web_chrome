import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import nextConfig, {
  CODE_RUN_FRAME_CSP, FLOOR_CSP, FLOOR_CSP_SOURCES, SECURITY_HEADERS, SHELL_WORKER_HEADERS, SHELL_WORKER_SOURCE, WORKER_LOADER_CSP,
  WORKER_LOADER_SOURCE,
} from "../next.config";

describe("next.config (LOK-WEB-6)", () => {
  it("binds every Turbopack loader to the content of its file, so the build cache never keeps an old answer", () => {
    type Loader = { loader: string; options?: { revision?: string } };
    const loaders = Object.values(nextConfig.turbopack?.rules ?? {}).flatMap((rule) => (rule as { loaders: Loader[] }).loaders);
    expect(loaders).toHaveLength(3);
    for (const { loader, options } of loaders) {
      const file = readFileSync(join(import.meta.dirname, "..", loader));
      expect(options?.revision, loader).toBe(createHash("sha256").update(file).digest("hex"));
    }
  });

  it("sends the root security.txt RFC 9116 asks for to the app's public file, and rewrites nothing outside the basePath to itself", async () => {
    expect(await nextConfig.redirects?.()).toContainEqual({
      source: "/.well-known/security.txt",
      destination: "/aplikacija/.well-known/security.txt",
      basePath: false,
      permanent: false,
    });
    // next build refuses a basePath-false rewrite to a path of its own (invalid-external-rewrite).
    const rewrites = await nextConfig.rewrites?.();
    for (const rule of Array.isArray(rewrites) ? rewrites : [])
      if (rule.basePath === false) expect(rule.destination).toMatch(/^https?:\/\//);
    const text = readFileSync(join(import.meta.dirname, "../public/.well-known/security.txt"), "utf8");
    expect(text).toMatch(/^Contact: mailto:kontakt@ductura\.org$/m);
    expect(text).toMatch(/^Expires: \d{4}-\d{2}-\d{2}T/m);
    expect(text).toMatch(/^Canonical: https:\/\/ductura\.org\/\.well-known\/security\.txt$/m);
  });

  it("lets next dev serve its scripts and HMR to a page opened on 127.0.0.1", () => {
    expect(nextConfig.allowedDevOrigins).toContain("127.0.0.1");
  });

  it("draws no dev tools button over the shell and sends no X-Powered-By", () => {
    expect(nextConfig.devIndicators).toBe(false);
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("keeps the host under /aplikacija/", () => {
    expect(nextConfig.basePath).toBe("/aplikacija");
    // The build's own files go under the basePath too (/aplikacija/_next/); no second prefix (D-318).
    expect(nextConfig.assetPrefix).toBeUndefined();
  });

  it("redirects the root /prijava to the app's, so the server's greska codes land on E-1 (F4-STU-R01)", async () => {
    expect(await nextConfig.redirects?.()).toContainEqual(
      expect.objectContaining({ source: "/prijava", destination: "/aplikacija/prijava", basePath: false }),
    );
  });

  it("leaves the bare root to the preloader outside Vercel (WEB-KORIJEN-PREUSMJERI)", async () => {
    if (process.env.VERCEL === "1") return;
    expect((await nextConfig.redirects?.())?.some((r) => r.source === "/")).toBe(false);
  });

  it("sends the frame's CSP on every code-run page, after the page floor so it wins there (PL-CSP-OKVIR)", async () => {
    const rules = await nextConfig.headers!();
    const frame = rules.filter((rule) => rule.headers.some((h) => h.value === CODE_RUN_FRAME_CSP));
    expect(frame).toEqual([
      {
        source: "/code-run/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CODE_RUN_FRAME_CSP },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ]);
    // Next lets the last matching rule win for one key: the frame rule must come after the floor.
    expect(rules.indexOf(frame[0]!)).toBe(rules.length - 1);
    for (const part of ["default-src 'none'", "script-src 'self'", "worker-src blob:", "frame-ancestors 'self'"])
      expect(CODE_RUN_FRAME_CSP).toContain(part);
    expect(CODE_RUN_FRAME_CSP).not.toMatch(/connect-src|unsafe-eval|unsafe-inline/);
  });

  it("puts the hardening floor on every answer under /aplikacija and nowhere else (ZAGLAVLJA-OTVRDNI)", async () => {
    const rules = await nextConfig.headers!();
    expect(rules[0]).toEqual({ source: "/:path*", headers: [...SECURITY_HEADERS] });
    // basePath stays on everywhere: /api/v1 (rewritten to the server) and the root keep their own headers.
    expect(rules.some((rule) => (rule as { basePath?: unknown }).basePath === false)).toBe(false);
    const floor = new Map(SECURITY_HEADERS.map((h) => [h.key, h.value as string]));
    expect(floor.get("X-Frame-Options")).toBe("DENY");
    expect(floor.get("X-Content-Type-Options")).toBe("nosniff");
    expect(floor.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(floor.get("Strict-Transport-Security")).toMatch(/^max-age=(\d+); includeSubDomains$/);
    expect(Number(/max-age=(\d+)/.exec(floor.get("Strict-Transport-Security")!)![1])).toBeGreaterThanOrEqual(31536000);
    expect(floor.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(floor.size).toBe(SECURITY_HEADERS.length);
  });

  it("allows only the features the app uses, and those only for its own origin", () => {
    const policy = SECURITY_HEADERS.find((h) => h.key === "Permissions-Policy")!.value;
    const allowed = Object.fromEntries(policy.split(", ").map((entry) => entry.split("=") as [string, string]));
    for (const off of ["camera", "geolocation", "payment", "usb", "serial", "bluetooth", "hid", "display-capture"])
      expect(allowed[off]).toBe("()");
    // Dictation (SpeechControls in the student toolbar) and the copy buttons; never `*`.
    expect(allowed["microphone"]).toBe("(self)");
    expect(allowed["clipboard-write"]).toBe("(self)");
    expect(policy).not.toContain("*");
  });

  it("lets nothing load or run on what the page middleware skips, and only there", async () => {
    expect(FLOOR_CSP.split("; ")).toEqual(["default-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"]);
    const rules = await nextConfig.headers!();
    const strict = rules.filter((rule) => rule.headers.some((h) => h.value === FLOOR_CSP)).map((rule) => rule.source);
    expect(strict).toEqual([...FLOOR_CSP_SOURCES]);
    // A page (middleware matcher or the bare base) must never get it: it would stop Next's scripts.
    expect(strict.some((source) => source === "/" || source === "/:path*")).toBe(false);
  });

  it("lets the worker loader load scripts of this origin and nothing else, after the floor so it wins (PERF-6)", async () => {
    expect(WORKER_LOADER_CSP.split("; ")).toEqual([
      "default-src 'none'", "script-src 'self'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
    ]);
    expect(WORKER_LOADER_CSP).not.toMatch(/blob:|data:|\*|unsafe-|connect-src|worker-src/);
    const rules = await nextConfig.headers!();
    const loader = rules.filter((rule) => rule.headers.some((h) => h.value === WORKER_LOADER_CSP));
    expect(loader).toEqual([{ source: WORKER_LOADER_SOURCE, headers: [{ key: "Content-Security-Policy", value: WORKER_LOADER_CSP }] }]);
    expect(WORKER_LOADER_SOURCE.startsWith("/_next/static/chunks/")).toBe(true);
    const floor = rules.findIndex((rule) => rule.source === "/_next/static/:path*");
    expect(rules.indexOf(loader[0]!)).toBeGreaterThan(floor);
  });

  it("revalidates the shell worker's script and lets its scope reach the bare base only, keeping the page policy (NF-S-OFFLINE-WEB-1)", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const worker = rules.filter((rule) => rule.source === SHELL_WORKER_SOURCE);
    expect(worker).toEqual([{ source: "/sw.js", headers: [...SHELL_WORKER_HEADERS] }]);
    expect(Object.fromEntries(SHELL_WORKER_HEADERS.map((h) => [h.key, h.value]))).toEqual({
      "Cache-Control": "no-cache",
      "Service-Worker-Allowed": "/aplikacija",
    });
    // No policy of its own: the script keeps the page middleware's (connect-src and worker-src 'self').
    expect(worker.flatMap((rule) => rule.headers).some((h) => h.key.toLowerCase() === "content-security-policy")).toBe(false);
    // The floor still reaches it.
    expect(rules[0]).toEqual({ source: "/:path*", headers: [...SECURITY_HEADERS] });
  });

  it("leaves the bare base to the middleware's nonce policy: no rule of its own sets a policy there (SIG-CSP-WEB)", async () => {
    const rules = await nextConfig.headers!();
    // A second policy on the home would be enforced next to the nonce policy; the home gets exactly one, from
    // src/middleware.ts, whose matcher lists "/" (src/lib/security/middleware-matcher.test.ts).
    expect(rules.filter((rule) => rule.source === "/")).toEqual([]);
    const pagePolicies = rules.filter((rule) => rule.source === "/:path*").flatMap((rule) => rule.headers);
    expect(pagePolicies.some((h) => h.key.toLowerCase() === "content-security-policy")).toBe(false);
  });

  it("leaves the headers to next.config: vercel.json sets none of its own", () => {
    const vercel = JSON.parse(readFileSync(join(import.meta.dirname, "../vercel.json"), "utf8")) as Record<string, unknown>;
    expect(vercel["framework"]).toBe("nextjs");
    expect(vercel["headers"]).toBeUndefined();
    expect(vercel["routes"]).toBeUndefined();
  });

  it("matches the policy the frame e2e simulates", () => {
    const spec = readFileSync(join(import.meta.dirname, "../e2e/code-run-frame.spec.ts"), "utf8");
    expect(spec).toContain(`const FRAME_CSP = "${CODE_RUN_FRAME_CSP}"`);
  });
});
