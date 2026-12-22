// NF-O-PRIJAVE-WEB: /ustanova/prijave-problema over a fake institution server (page.route).
// The inbox of problem reports: filters by kind and state, change of state, escalation into an incident. Invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { problemReportsMessages as t } from "../src/host/operator/problem-reports/messages.hr";
import { me } from "./fixtures/me";

const ME = me({ roles: ["institution_admin"], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const report = (n: number, category: string, routedTo: string, status = "received") => ({
  reference: `PR-00000000A${n}`, category, routedTo, courseId: null, description: `Ogledni opis ${n}`, route: null, appVersion: "1.2.3",
  browser: { family: "chromium", major: 130 }, syncState: null, createdAt: `2026-12-0${n}T09:00:00.000Z`, status, statusChangedAt: null, statusChangedByRole: null, statusChangedByMe: false,
});
const REPORTS = [report(1, "technical", "network_engineer"), report(2, "account", "institution_admin"), report(3, "technical", "network_engineer", "resolved")];
const INCIDENT = { incidentId: "0b0d7a52-1111-4222-8333-444455556666", institutionId: null, alarmId: null, state: "investigating", publicMessage: null, openedAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:00:00.000Z", resolvedAt: null };

async function fakeServer(page: Page, posts: { path: string; body: unknown }[]) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/problem-reports", (route) => route.fulfill({ json: { reports: REPORTS, truncated: false } }));
  await page.route("**/api/v1/problem-reports/*/status", (route) => {
    posts.push({ path: new URL(route.request().url()).pathname, body: JSON.parse(route.request().postData() ?? "null") });
    return route.fulfill({ json: { reference: "PR-00000000A2", status: "resolved", statusChangedAt: "2026-12-05T08:00:00.000Z" } });
  });
  await page.route("**/api/v1/ops/incidents", (route) => {
    posts.push({ path: new URL(route.request().url()).pathname, body: JSON.parse(route.request().postData() ?? "null") });
    return route.fulfill({ json: INCIDENT });
  });
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");

test("filteri, promjena stanja i eskalacija u incident; axe bez nalaza", async ({ page }) => {
  const posts: { path: string; body: unknown }[] = [];
  await fakeServer(page, posts);
  await page.goto("/aplikacija/ustanova/prijave-problema");
  const grouping = page.getByRole("button", { name: /^Grupiranje:/ });
  await expect(grouping).toBeVisible();
  await expect(page.locator('button[value="primary"][aria-pressed="true"]')).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Proširi sve" })).toBeVisible();
  await grouping.click();
  await page.getByRole("button", { name: "Bez grupiranja", exact: true }).click();
  const table = page.getByRole("table", { name: t.table });
  await expect(table.getByRole("row")).toHaveCount(4);
  await page.getByLabel(t.filterCategory).selectOption("technical");
  await expect(table.getByRole("row")).toHaveCount(3);
  await page.getByLabel(t.filterState).selectOption("received");
  await expect(table.getByRole("row")).toHaveCount(2);
  await page.getByLabel(t.filterCategory).selectOption("course");
  await expect(page.getByText(t.filteredEmptyTitle)).toBeVisible();
  await page.getByLabel(t.filterCategory).selectOption("all");
  await page.getByLabel(t.filterState).selectOption("all");
  await page.getByRole("button", { name: new RegExp(`^${t.markResolved}`) }).first().click();
  await expect(page.getByText(/je promijenjeno/)).toBeVisible();
  await page.getByRole("button", { name: new RegExp(`^${t.escalate}`) }).first().click();
  // An incident is seen by others, so nothing is sent before the confirmation.
  const dialog = page.getByRole("dialog", { name: t.confirmTitle });
  await expect(dialog).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(await serious(page)).toEqual([]);
  await dialog.getByRole("button", { name: t.confirmConfirm }).click();
  await expect(page.getByText(/je eskalirana u incident/)).toBeVisible();
  expect(posts.map((p) => p.path)).toEqual([expect.stringMatching(/\/problem-reports\/.*\/status$/), "/api/v1/ops/incidents"]);
  expect(JSON.stringify(posts[1]!.body)).not.toContain("Ogledni opis");
  expect(await serious(page)).toEqual([]);
});
