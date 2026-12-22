// ARH-S6: the security headers of the real `next start` answer on the main page of every role, sign-in, the home and
// an unknown path, read straight off the response (no browser). It fails if the floor (next.config.ts headers) or the
// page's nonce policy (the middleware) stops reaching any of them. Invented data only; no session is needed for the
// server markup, the pages ask the API only in the browser.
import { expect, test } from "./fixtures/test";

import { SECURITY_HEADERS } from "../next.config";

const PAGES = [
  "/aplikacija",
  "/aplikacija/prijava",
  "/aplikacija/student/moji-zadaci",
  "/aplikacija/student/moji-radovi",
  "/aplikacija/nastavnik/moji-kolegiji",
  "/aplikacija/ustanova/pregled",
  "/aplikacija/ovo-ne-postoji-arh-s6",
] as const;

// What every page policy must hold; script-src is checked apart for its nonce.
const PAGE_POLICY_PARTS = ["default-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'"] as const;

function pagePolicy(headers: { name: string; value: string }[], path: string): string {
  const policies = headers.filter((h) => h.name.toLowerCase() === "content-security-policy");
  expect(policies, `${path}: exactly one Content-Security-Policy`).toHaveLength(1);
  return policies[0]!.value;
}

function nonceOf(policy: string, path: string): string {
  const scriptSrc = policy.split("; ").find((part) => part.startsWith("script-src "));
  expect(scriptSrc, `${path}: script-src`).toBeDefined();
  expect(scriptSrc, `${path}: no inline or string code allowed`).not.toMatch(/'unsafe-inline'|'unsafe-eval'/);
  const nonce = /'nonce-([^']+)'/.exec(scriptSrc!)?.[1];
  expect(nonce, `${path}: script-src carries a nonce`).toBeDefined();
  return nonce!;
}

for (const path of PAGES) {
  test(`the built page ${path} answers with the floor and its own nonce policy`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    expect([200, 404], `${path}: status`).toContain(response.status());
    const headers = response.headers();
    for (const { key, value } of SECURITY_HEADERS) expect(headers[key.toLowerCase()], `${path}: ${key}`).toBe(value);
    expect(headers["x-powered-by"], `${path}: X-Powered-By`).toBeUndefined();

    const policy = pagePolicy(response.headersArray(), path);
    for (const part of PAGE_POLICY_PARTS) expect(policy, `${path}: ${part}`).toContain(part);
    const nonce = nonceOf(policy, path);
    // Next puts the request's nonce on its own scripts: the markup carries exactly the nonce the header allows.
    const html = await response.text();
    const scriptNonces = new Set([...html.matchAll(/<script[^>]* nonce="([^"]+)"/g)].map((m) => m[1]));
    expect(scriptNonces, `${path}: the scripts carry the header's nonce`).toEqual(new Set([nonce]));
  });
}

test("every answer gets a new nonce", async ({ request }) => {
  const path = "/aplikacija/prijava";
  const nonces = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const response = await request.get(path, { maxRedirects: 0 });
    nonces.add(nonceOf(pagePolicy(response.headersArray(), path), path));
  }
  expect(nonces.size).toBe(3);
});
