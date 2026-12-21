// NF-O-KOPIJE-WEB: the "Sigurnosne kopije" card on the operator's system state, over a fake institution server
// (page.route). Main flow: last copy and restore test shown, a stale copy warned about, a refusal shown as such. Invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const PAGE = "/aplikacija/operater/stanje-sustava";
const ME = me({ roles: ["network_engineer"], displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const HEALTH = { status: "ok", state: "ok", apiVersion: "1.154.0", serverVersion: "1.154.0", minClientVersion: "0.1.0" };
const READY = { status: "ready", capabilities: { database: "ok", storage: "ok", signing: "ok", queue: "ok" } };
const copy = (at: string) => ({
  lastSuccess: { at, bytes: 3_145_728, durationMs: 8000, databases: 2 },
  offsite: { state: "verified", at },
  lastFailure: null,
  lastRestore: { at, ok: true, durationMs: 21_000 },
});

async function fakeServer(page: Page, backups: { status: number; body: unknown }) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/health", (route) => route.fulfill({ json: HEALTH }));
  await page.route("**/api/v1/ready", (route) => route.fulfill({ json: READY }));
  await page.route("**/api/v1/ops/backups", (route) => route.fulfill({ status: backups.status, json: backups.body }));
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

test("a fresh copy: the last copy and the restore test are shown, no warning; axe has no findings", async ({ page }) => {
  await fakeServer(page, { status: 200, body: copy(new Date(Date.now() - 3_600_000).toISOString()) });
  await page.goto(PAGE);
  await expect(page.getByRole("heading", { level: 2, name: "Sigurnosne kopije" })).toBeVisible();
  const table = page.getByRole("table", { name: "Stanje sigurnosnih kopija" });
  await expect(table.getByRole("row", { name: /Zadnja kopija/ })).toContainText("2 baza");
  await expect(table.getByRole("row", { name: /Zadnja proba povrata/ })).toContainText("Uspjela");
  await expect(page.getByText("starija je od", { exact: false })).toHaveCount(0);
  expect(await serious(page)).toEqual([]);
});

test("a stale copy is warned about in words", async ({ page }) => {
  await fakeServer(page, { status: 200, body: copy("2026-01-01T00:00:00.000Z") });
  await page.goto(PAGE);
  await expect(page.getByText("Zadnja kopija starija je od", { exact: false })).toBeVisible();
});

test("a refusal is shown as a refusal, not as an empty table", async ({ page }) => {
  await fakeServer(page, { status: 403, body: { error: { code: "forbidden" } } });
  await page.goto(PAGE);
  await expect(page.getByText("Ovaj račun ne smije vidjeti stanje sigurnosnih kopija.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Stanje sigurnosnih kopija" })).toHaveCount(0);
});
