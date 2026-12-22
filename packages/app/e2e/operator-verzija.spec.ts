// NF-O-VERZIJA-WEB: "Stanje sustava" shows the server and web versions and warns when the pair is unexpected.
// Fake institution server (page.route); invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { healthMessages as t } from "../src/host/operator/health/messages.hr";
import { me } from "./fixtures/me";

const ME = me({ roles: [], operator: true, displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const READY = { status: "ready", capabilities: { database: "ok", storage: "ok", signing: "ok", queue: "ok" } };

const STATUS = {
  apiVersion: "1.154.0", serverVersion: "1.154.0", minClientVersion: "0.1.0",
  release: { tag: "v1.154.0", commit: "3114d6703c71aabbccdd", builtAt: "2026-12-18T10:30:00.000Z" },
};

async function fakeServer(page: Page, health: Record<string, unknown>) {
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/api/v1/me")) return route.fulfill({ json: ME });
    if (path.endsWith("/health")) return route.fulfill({ json: health });
    if (path.endsWith("/ops/status")) return route.fulfill({ json: STATUS });
    if (path.endsWith("/ready")) return route.fulfill({ json: READY });
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

test("očekivani par: inačice u tablici, bez upozorenja, axe bez nalaza", async ({ page }) => {
  await fakeServer(page, { status: "ok", state: "ok", apiVersion: "1.154.0", serverVersion: "1.154.0", minClientVersion: "0.1.0" });
  await page.goto("/aplikacija/operater/stanje-sustava");
  await page.getByText(t.board.data, { exact: true }).click();
  await expect(page.getByText(t.webVersion, { exact: true })).toBeVisible();
  await expect(page.getByText("1.154.0", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(t.versionWarnings.clientTooOld)).toHaveCount(0);
  // OPR-VER-1: "Što je novo" names the release the server runs.
  await expect(page.getByRole("heading", { name: t.release.title })).toBeVisible();
  await expect(page.getByText("v1.154.0", { exact: true })).toBeVisible();
  await expect(page.getByText("3114d67", { exact: true })).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test("neočekivani par: upozorenje riječju", async ({ page }) => {
  await fakeServer(page, { status: "ok", state: "ok", apiVersion: "2.0.0", serverVersion: "2.0.0", minClientVersion: "9.0.0" });
  await page.goto("/aplikacija/operater/stanje-sustava");
  await expect(page.getByText(t.versionWarnings.clientTooOld)).toBeVisible();
  await expect(page.getByText(t.versionWarnings.apiMajorDiffers)).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
