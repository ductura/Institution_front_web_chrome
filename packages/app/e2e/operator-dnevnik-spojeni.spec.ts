// ARH-E8: the two operator pages over ops.action-log.get are one page now; invented data only.
// The console log's old address leads to "Dnevnik radnji operatera", which carries the console's person and subject filters.
// The navigation offers a single log; axe finds nothing serious.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = me({ roles: ["network_engineer"], displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const SHELL = ["/api/v1/notifications", "/api/v1/notifications/questionnaires", "/api/v1/notifications/mentorship-opened", "/api/v1/notifications/muted-kinds", "/api/v1/profile/interface-locale"];
const OLD = "/aplikacija/operater/dnevnik-konzole";
const PAGE = "/aplikacija/operater/dnevnik-operatera";
const entry = (seq: number, over: Record<string, unknown> = {}) => ({
  seq, at: "2026-12-10T10:00:00.000Z", actorKind: "account", actorId: null, actorRole: "operator", actorName: { givenName: "Ana", familyName: "Testić" },
  systemJob: null, action: "log_read", subjectKind: "none", subjectId: null, requestId: null, sessionId: null, deviceLabel: null, ...over,
});
const LOG = {
  entries: [
    entry(1, { action: "job_failed", actorKind: "system", actorRole: null, actorName: null, systemJob: "backup" }),
    entry(3, { action: "deadline_changed", subjectKind: "course" }),
    entry(2, { action: "grade_given", subjectKind: "work", actorName: { givenName: "Đuro", familyName: "Horvatić" } }),
  ],
  next: null,
};

async function fakeServer(page: Page, answer: () => { status: number; json: unknown }) {
  const queries: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: ME });
    if (SHELL.some((path) => url.pathname.endsWith(path))) return route.fulfill({ status: 404, json: { error: "not_found" } });
    if (url.pathname.endsWith("/api/v1/ops/action-log")) { queries.push(url.search); return route.fulfill(answer()); }
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return queries;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

test("ARH-E8: the console log's old address opens the single operator log with the person and subject filters", async ({ page }) => {
  const queries = await fakeServer(page, () => ({ status: 200, json: LOG }));
  await page.goto(OLD);
  await expect(page).toHaveURL(PAGE);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dnevnik radnji operatera");
  const table = page.getByRole("table", { name: "Zapisi radnji" });
  await expect(table.getByRole("row")).toHaveCount(4);
  await expect(table.getByRole("row").nth(1)).toContainText("Rok promijenjen");
  expect(await serious(page)).toEqual([]);

  await page.getByLabel("Osoba", { exact: true }).fill("duro horv");
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("row").nth(1)).toContainText("Ocjena upisana");
  await page.getByRole("button", { name: "Poništi filtre" }).click();
  await page.getByRole("search", { name: "Filtri dnevnika" }).getByLabel("Na što se odnosi", { exact: true }).selectOption("course");
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table.getByRole("row").nth(1)).toContainText("Rok promijenjen");
  expect(queries).toHaveLength(1);
  expect(await serious(page)).toEqual([]);
});
