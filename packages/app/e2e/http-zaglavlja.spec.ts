// ZAGLAVLJA-OTVRDNI: the hardening headers as `next start` really sends them (next.config.ts), on a page, an unknown path,
// the build's own files and the code-run frame, which keeps exactly its own policy. Invented data only.
import { expect, test } from "./fixtures/test";

import { CODE_RUN_FRAME_CSP, FLOOR_CSP, SECURITY_HEADERS } from "../next.config";
import { ISSUER } from "./fixtures/issuer";

function expectFloor(headers: Record<string, string>, frame = false) {
  for (const { key, value } of SECURITY_HEADERS) {
    if (frame && key === "X-Frame-Options") continue;
    expect(headers[key.toLowerCase()], key).toBe(value);
  }
}

test("a page carries the hardening floor and still runs its scripts", async ({ page }) => {
  const refused: string[] = [];
  page.on("console", (message) => { if (/Content Security Policy|Permissions policy/i.test(message.text())) refused.push(message.text()); });
  await page.route("**/api/v1/me", (route) => route.fulfill({ status: 401, json: {} }));
  const response = await page.goto("/aplikacija/nema-ovlasti?kind=denied");
  const headers = response!.headers();
  expectFloor(headers);
  // The page's own nonce policy (middleware) replaces the floor's: exactly one policy, and it refuses framing.
  const policies = (await response!.headersArray()).filter((h) => h.name.toLowerCase() === "content-security-policy");
  expect(policies).toHaveLength(1);
  expect(policies[0]!.value).toMatch(/script-src [^;]*'nonce-[^']+'/);
  expect(policies[0]!.value).toContain("frame-ancestors 'none'");
  expect(headers["x-powered-by"]).toBeUndefined();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nemate ovlasti za ovaj prikaz");
  // Hydrated: React has attached to the server markup, so no policy stopped Next's scripts.
  await expect.poll(() => page.evaluate(() => Object.keys(document.querySelector("h1")!).some((k) => k.startsWith("__react")))).toBe(true);
  expect(refused).toEqual([]);
});

test("the page policy of the built host carries the configured issuer's origin in form-action", async ({ page }) => {
  for (const path of ["/aplikacija/nema-ovlasti?kind=denied", "/aplikacija/prijava"]) {
    const response = await page.request.get(path, { maxRedirects: 0 });
    const policies = response.headersArray().filter((h) => h.name.toLowerCase() === "content-security-policy");
    expect(policies, path).toHaveLength(1);
    const formAction = policies[0]!.value.split("; ").find((part) => part.startsWith("form-action "));
    // OIDC_ISSUER reaches the middleware of the build at start: the origin only, never the path, and nothing wider.
    expect(formAction, path).toBe(`form-action 'self' ${new URL(ISSUER).origin}`);
  }
});

test("the bare home carries the floor and the page's nonce policy, and still runs its scripts", async ({ page }) => {
  const refused: string[] = [];
  page.on("console", (message) => { if (/Content Security Policy|Permissions policy/i.test(message.text())) refused.push(message.text()); });
  await page.route("**/api/v1/me", (route) => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/v1/auth/login**", (route) => route.fulfill({ status: 200, contentType: "text/plain", body: "izmišljena prijava" }));
  const response = await page.goto("/aplikacija");
  expectFloor(response!.headers());
  // SIG-CSP-WEB: the middleware reaches the bare base too, so the home has exactly the nonce policy of every page.
  const policies = (await response!.headersArray()).filter((h) => h.name.toLowerCase() === "content-security-policy");
  expect(policies).toHaveLength(1);
  expect(policies[0]!.value).toMatch(/script-src [^;]*'nonce-[^']+'/);
  for (const part of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'"]) expect(policies[0]!.value).toContain(part);
  // Reporting and Trusted Types stay off unless configured: nothing report-only by default.
  expect(response!.headers()["content-security-policy-report-only"]).toBeUndefined();
  // Without a session the home's script leads on to sign-in: it ran, so the policy did not stop it.
  await expect(page).toHaveURL(/\/api\/v1\/auth\/login/);
  expect(refused).toEqual([]);
});

test("an unknown path and the build's own files carry the floor too", async ({ request, page }) => {
  const missing = await request.get("/aplikacija/ovo-ne-postoji-zaglavlja");
  expect(missing.ok() || missing.status() === 404).toBe(true);
  expectFloor(missing.headers());

  await page.route("**/api/v1/me", (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto("/aplikacija/nema-ovlasti?kind=denied");
  const script = await page.evaluate(() => document.querySelector<HTMLScriptElement>("script[src*='/_next/static/']")!.src);
  const asset = await request.get(script);
  expect(asset.status()).toBe(200);
  expectFloor(asset.headers());
  // The middleware skips the build's files; the floor's policy is theirs.
  expect(asset.headers()["content-security-policy"]).toBe(FLOOR_CSP);
});

test("the code-run frame keeps exactly its own policy and may be framed by this origin only", async ({ request }) => {
  const frame = await request.get("/aplikacija/code-run/frame.html");
  expect(frame.status()).toBe(200);
  const headers = frame.headers();
  expect(headers["content-security-policy"]).toBe(CODE_RUN_FRAME_CSP);
  expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
  expectFloor(headers, true);
});

test("the app can still embed the code-run frame and talk to it", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto("/aplikacija/nema-ovlasti?kind=denied");
  const ready = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const f = document.createElement("iframe");
        f.setAttribute("sandbox", "allow-scripts");
        f.src = "/aplikacija/code-run/frame.html";
        window.addEventListener("message", (e) => { if (e.source === f.contentWindow) resolve((e.data as { type: string }).type); });
        setTimeout(() => resolve("timeout"), 10_000);
        document.body.append(f);
      }),
  );
  expect(ready).toBe("ready");
});

test("the API and the root are not this app's: no floor is added outside /aplikacija", async ({ request }) => {
  // Nothing listens behind /api/v1 here (port 9), so the answer is the rewrite's failure, not the server's.
  const api = await request.get("/api/v1/health", { failOnStatusCode: false });
  expect(api.headers()["permissions-policy"]).toBeUndefined();
  expect(api.headers()["content-security-policy"]).not.toBe(FLOOR_CSP);
});
